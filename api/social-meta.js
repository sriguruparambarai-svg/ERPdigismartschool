// DigiSmart ERP — Facebook & Instagram connection for Social Media Posts (Step B)
//
// Vercel environment variables (set by the DigiSmart owner):
//   META_APP_ID, META_APP_SECRET   — from the Meta app "DigiSmart Social Posts"
//   META_CONFIG_ID (optional)      — Facebook Login for Business configuration id (posting + results only)
//   META_CONFIG_ID_INBOX (optional) — a second configuration that also has the Inbox permissions (Dec 2026)
//   META_GRAPH_VERSION (optional)  — defaults to v25.0
//
// The page tokens are kept ONLY in social_settings (RLS on, no public access)
// and never sent to a browser.
//
// GET  /api/social-meta?code=…&state=…    ← Facebook sends the principal back here after login
// POST { token, action: 'start' }        → { ok, url }   (open this to log in with Facebook)
// POST { token, action: 'status' }       → { ok, connected, page_name, ig_username, pending:[{id,name,ig}] }
// POST { token, action: 'choose', page_id }  → save the chosen page (when you manage several)
// POST { token, action: 'disconnect' }
// POST { token, action: 'publish', id, to_fb, to_ig, fb_photos[], ig_photos[], video_url? }  → posts an approved post
//      video_url: a Reel the browser made → Facebook video + Instagram Reel (finished by reel_check)
// POST { token, action: 'reel_check', id, fb_wanted }  → { pending } until Instagram has the Reel ready, then publishes it
//      fb_photos / ig_photos: copies the browser made (school logo added, Instagram shape) — optional
// POST { token, action: 'schedule', id, at, to_fb, to_ig, fb_photos[], ig_photos[], video_url? }
//      → the same files as 'publish', saved now and posted by the 15-minute job at the time 'at' (Nov 2026)
// POST { token, action: 'reschedule', id, at }  → change only the time
// POST { token, action: 'unschedule', id }      → cancel (the post stays in "Ready to Post")
// GET  /api/social-meta?job=schedule  (Vercel cron, every 15 minutes, CRON_SECRET)
//      → posts every scheduled post that is due; finishes Instagram Reels started in an earlier run;
//        if a post cannot go out, it goes back to "Ready to Post" with the reason and the owner is told
// Stories (Nov 2026): 'publish' / 'schedule' also take { to_story: true, story_url } — a tall (9:16) copy made in the
//      browser. It goes to the Page's Facebook Story (photo uploaded unpublished → /photo_stories) and the Instagram
//      Story (media_type STORIES). Photos and posters only for now. A Story that fails never stops the post itself;
//      the result is kept in stats.story { fb, ig, error, at }.
// Results (Nov 2026, step 3):
// POST { token, action: 'results', month: 'YYYY-MM' } → { ok, month, posts[], enquiries{}, prev{} }
// POST { token, action: 'stats_refresh', month }      → fresh numbers from Facebook / Instagram for that month's posts
//      The 15-minute job also refreshes numbers (each post at most every 12 hours, for 35 days after posting),
//      and on the 1st of every month after 9 AM it sends the owner last month's summary (Owner App inbox + phone).

const crypto = require('crypto');

const SUPABASE_URL = 'https://nkfxrbumhjztmdyepygt.supabase.co';
const GRAPH_VER = process.env.META_GRAPH_VERSION || 'v25.0';
const GRAPH = 'https://graph.facebook.com/' + GRAPH_VER;
const BUCKET = 'social-posts';
// Dec 2026 (Meta App Review): "Connect" asks only for posting + results (round 1). The Inbox permissions are
// asked only when the school connects from the 💬 Inbox tab (round 2). Facebook keeps earlier grants, so
// a school that already allowed the Inbox keeps it after an ordinary "Connect again".
const SCOPES = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts',
                'instagram_basic', 'instagram_content_publish', 'business_management',
                'read_insights', 'instagram_manage_insights'];    // Nov 2026: reach numbers for the Results tab
const INBOX_SCOPES = ['pages_read_user_content', 'pages_manage_engagement', 'pages_messaging',
                'instagram_manage_comments', 'instagram_manage_messages'];   // Nov 2026: 💬 Inbox (read + reply)

function getServiceKey() { return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function appId() { return process.env.META_APP_ID || ''; }
function appSecret() { return process.env.META_APP_SECRET || ''; }

function verifySessionToken(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 2) return null;
    const payload = Buffer.from(parts[0], 'base64').toString('utf8');
    const sig = crypto.createHmac('sha256', getServiceKey()).update(payload).digest('hex');
    if (sig !== parts[1]) return null;
    const d = JSON.parse(payload);
    if (Date.now() > d.exp) return null;
    return d;
  } catch (e) { return null; }
}
// Only the owner / principal (social full access) may connect accounts or post
function isFull(session) {
  if (!session || session.role === 'parent') return false;
  if (session.role !== 'staff') return true;
  return (Array.isArray(session.mods) ? session.mods : []).some(m => {
    const p = String(m).split(':'); return p[0] === 'social' && p[1] !== 'upload';
  });
}

// A short-lived signed note that says which school started the Facebook login
function makeState(sid, app) {
  const p = Buffer.from(JSON.stringify({ sid, app: app === 'grow' ? 'grow' : undefined, exp: Date.now() + 15 * 60000, n: crypto.randomBytes(6).toString('hex') })).toString('base64url');
  return p + '.' + crypto.createHmac('sha256', getServiceKey()).update('meta-state:' + p).digest('hex');
}
function readState(s) {
  try {
    const [p, sig] = String(s || '').split('.');
    if (!p || crypto.createHmac('sha256', getServiceKey()).update('meta-state:' + p).digest('hex') !== sig) return null;
    const d = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    return Date.now() > d.exp ? null : d;
  } catch (e) { return null; }
}

async function sb(method, path, bodyObj, extra) {
  const key = getServiceKey();
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
    method,
    headers: Object.assign({ apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'return=representation' }, extra || {}),
    body: bodyObj ? JSON.stringify(bodyObj) : undefined
  });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) {
    const msg = (data && data.message) || ('Database error ' + r.status);
    if (/meta_|fb_post_id|ig_media_id|ig_container|video_url|extra_files/.test(msg) && /does not exist|schema cache|not find/i.test(msg)) {
      throw new Error('The Facebook connection is not set up yet. Please run the Step B SQL in Supabase once.');
    }
    throw new Error(msg);
  }
  return data;
}

// Graph API call: GET with query, or POST with form fields
async function graph(method, path, params) {
  const qs = new URLSearchParams(params || {}).toString();
  const r = method === 'GET'
    ? await fetch(GRAPH + path + (qs ? '?' + qs : ''))
    : await fetch(GRAPH + path, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: qs });
  const text = await r.text();
  let data = null; try { data = JSON.parse(text); } catch (e) {}
  if (!r.ok || (data && data.error)) {
    const e = (data && data.error) || {};
    throw new Error((e.error_user_msg || e.message || ('Facebook error ' + r.status)).slice(0, 300));
  }
  return data;
}

// Dec 2026: DigiSmart Grow runs at grow.digismartschool.com, but the Facebook login always comes back to the
// ERP address that is registered in the Meta app; from there it sends the principal back to Grow.
function reqHost(req) { return String(req.headers['x-forwarded-host'] || req.headers.host || ''); }
function redirectUri(req) {
  const h = /^grow\./.test(reqHost(req)) ? 'erp.digismartschool.com' : reqHost(req);
  return process.env.META_REDIRECT_URI || ('https://' + h + '/api/social-meta');
}
function back(res, req, hash, app) {
  res.statusCode = 302;
  res.setHeader('Location', (app === 'grow' ? 'https://grow.digismartschool.com' : 'https://' + reqHost(req)) + '/pages/social-posts.html#' + hash);
  res.end();
}
function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function isId(v) { return /^[a-zA-Z0-9-]{1,64}$/.test(String(v || '')); }
function isPhotoUrl(u, sid) {
  const marker = SUPABASE_URL + '/storage/v1/object/public/' + BUCKET + '/' + sid + '/';
  return typeof u === 'string' && u.startsWith(marker) && !/\s|\.\./.test(u);
}

async function settingsRow(sid) {
  return ((await sb('GET', 'social_settings?school_id=eq.' + encodeURIComponent(sid) + '&select=*&limit=1')) || [])[0] || null;
}
async function saveSettings(sid, patch) {
  await sb('POST', 'social_settings?on_conflict=school_id', Object.assign({ school_id: sid, updated_at: new Date().toISOString() }, patch),
    { Prefer: 'resolution=merge-duplicates,return=representation' });
}

// The same post text the principal sees in "Ready to Post"
function postText(p, s) {
  const parts = [];
  if (p.caption_en) parts.push(p.caption_en);
  if (p.caption_ta) parts.push(p.caption_ta);
  const footer = s && s.footer_line != null ? s.footer_line : '📢 Admissions open! Tap the link in our bio to enquire.';
  if (footer) parts.push(footer);
  const tags = [p.hashtags, s && s.hashtags].filter(Boolean).join(' ').trim();
  if (tags) parts.push(Array.from(new Set(tags.split(/\s+/))).slice(0, 30).join(' '));
  return parts.join('\n\n').slice(0, 2200);   // Instagram's caption limit
}

async function waitReady(containerId, pageToken) {
  for (let i = 0; i < 10; i++) {
    const s = await graph('GET', '/' + containerId, { fields: 'status_code', access_token: pageToken });
    if (!s.status_code || s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('Instagram could not prepare a photo.');
    await new Promise(r => setTimeout(r, 1500));
  }
}

// ════════ Posting one post (used by "Post now" and by the schedule job) ════════
// opts: { to_fb, to_ig, fb_photos[], ig_photos[], video_url, scheduled }
// Returns the reply the browser expects: { ok, row, fb, ig, ig_pending, fb_error, ig_error, error? }
async function publishOne(s, sid, post, opts) {
  const one = 'social_posts?id=eq.' + encodeURIComponent(post.id) + '&school_id=eq.' + encodeURIComponent(sid);
  const token = s.meta_page_token;
  const now = () => new Date().toISOString();
  const photos = (post.photos || []).filter(u => isPhotoUrl(u, sid));
  if (!photos.length) return { ok: false, error: 'This post has no photos.', bad: true };

  const toFb = opts.to_fb !== false && !post.fb_post_id;
  const toIg = opts.to_ig !== false && !!s.meta_ig_id && !post.ig_media_id;
  const video = isPhotoUrl(opts.video_url, sid) && /\.mp4$/.test(opts.video_url) ? opts.video_url : '';
  const igPhotos = (Array.isArray(opts.ig_photos) ? opts.ig_photos : []).filter(u => isPhotoUrl(u, sid)).slice(0, 10);
  const fbCopies = (Array.isArray(opts.fb_photos) ? opts.fb_photos : []).filter(u => isPhotoUrl(u, sid)).slice(0, 10);
  // Designed copies (logo, frame, collage) may differ in number from the originals (a collage is one picture)
  const fbPhotos = fbCopies.length ? fbCopies : photos;
  const text = postText(post, s);
  const out = { fb: null, ig: null, ig_pending: false, fb_error: '', ig_error: '' };

  if (toFb) {
    try {
      if (video) {
        const r = await graph('POST', '/' + s.meta_page_id + '/videos', { file_url: video, description: text, access_token: token });
        out.fb = r.id;
      } else if (fbPhotos.length === 1) {
        const r = await graph('POST', '/' + s.meta_page_id + '/photos', { url: fbPhotos[0], caption: text, access_token: token });
        out.fb = r.post_id || r.id;
      } else {
        const ids = [];
        for (const u of fbPhotos) {
          const r = await graph('POST', '/' + s.meta_page_id + '/photos', { url: u, published: 'false', access_token: token });
          ids.push(r.id);
        }
        const p = { message: text, access_token: token };
        ids.forEach((id, i) => { p['attached_media[' + i + ']'] = JSON.stringify({ media_fbid: id }); });
        const r = await graph('POST', '/' + s.meta_page_id + '/feed', p);
        out.fb = r.id;
      }
    } catch (e) { out.fb_error = e.message; }
  }

  let container = null;
  if (toIg) {
    try {
      if (video) {
        container = (await graph('POST', '/' + s.meta_ig_id + '/media', {
          media_type: 'REELS', video_url: video, caption: text, share_to_feed: 'true', access_token: token })).id;
        out.ig_pending = true;                      // finished by 'reel_check' (or by the next schedule run)
      } else {
        const list = igPhotos.length ? igPhotos : photos;   // the browser sends Instagram-shaped copies
        let creation;
        if (list.length === 1) {
          creation = (await graph('POST', '/' + s.meta_ig_id + '/media', { image_url: list[0], caption: text, access_token: token })).id;
        } else {
          const kids = [];
          for (const u of list) {
            const k = (await graph('POST', '/' + s.meta_ig_id + '/media', { image_url: u, is_carousel_item: 'true', access_token: token })).id;
            await waitReady(k, token);
            kids.push(k);
          }
          creation = (await graph('POST', '/' + s.meta_ig_id + '/media', { media_type: 'CAROUSEL', children: kids.join(','), caption: text, access_token: token })).id;
        }
        await waitReady(creation, token);
        out.ig = (await graph('POST', '/' + s.meta_ig_id + '/media_publish', { creation_id: creation, access_token: token })).id;
      }
    } catch (e) { out.ig_error = e.message; }
  }

  // ── Stories (photos / posters only) ──
  const storyUrl = !video && opts.to_story === true && isPhotoUrl(opts.story_url, sid) ? opts.story_url : '';
  let story = null;
  if (storyUrl && (toFb || toIg) && (out.fb || out.ig)) {
    story = { at: now() };
    if (toFb && out.fb) {
      try {
        const ph = await graph('POST', '/' + s.meta_page_id + '/photos', { url: storyUrl, published: 'false', access_token: token });
        const r = await graph('POST', '/' + s.meta_page_id + '/photo_stories', { photo_id: ph.id, access_token: token });
        story.fb = r.post_id || ph.id;
      } catch (e) { story.error = 'Facebook Story: ' + e.message.slice(0, 120); }
    }
    if (toIg && out.ig) {
      try {
        const k = (await graph('POST', '/' + s.meta_ig_id + '/media', { media_type: 'STORIES', image_url: storyUrl, access_token: token })).id;
        await waitReady(k, token);
        story.ig = (await graph('POST', '/' + s.meta_ig_id + '/media_publish', { creation_id: k, access_token: token })).id;
      } catch (e) { story.error = (story.error ? story.error + ' | ' : '') + 'Instagram Story: ' + e.message.slice(0, 120); }
    }
    out.story = story;
  }

  // Remember the copies made for posting, so deleting the post later removes them too
  const extra = Array.from(new Set((post.extra_files || []).concat(fbCopies, igPhotos, video ? [video] : [], storyUrl ? [storyUrl] : [])))
    .filter(u => photos.indexOf(u) === -1).slice(-60);
  const patch = { updated_at: now(), extra_files: extra,
    publish_error: [out.fb_error && ('Facebook: ' + out.fb_error), out.ig_error && ('Instagram: ' + out.ig_error)].filter(Boolean).join(' | ') || null };
  if (video) patch.video_url = video;
  if (container) patch.ig_container = container;
  if (out.fb) patch.fb_post_id = out.fb;
  if (out.ig) patch.ig_media_id = out.ig;
  const fbDone = !!(out.fb || post.fb_post_id || opts.to_fb === false);
  const igDone = !!(out.ig || post.ig_media_id || opts.to_ig === false || !s.meta_ig_id);
  if ((out.fb || out.ig) && fbDone && igDone) { patch.status = 'posted'; patch.posted_at = now(); }
  if (story && 'stats' in post) patch.stats = Object.assign({}, post.stats || {}, { story });
  // Posting (now or by the schedule) ends any schedule. A Reel still being prepared by Instagram
  // keeps its plan, so the next schedule run can finish it.
  if ('scheduled_at' in post) {
    patch.scheduled_at = null;
    patch.sched_plan = (container && opts.scheduled)
      ? Object.assign({}, post.sched_plan || {}, { to_fb: opts.to_fb !== false, reel_started: now() }) : null;
  }
  const saved = ((await sb('PATCH', one, patch)) || [])[0];
  return { ok: !!(out.fb || out.ig || out.ig_pending), row: saved, ...out,
    error: (!out.fb && !out.ig && !out.ig_pending) ? (patch.publish_error || 'Nothing was posted.') : undefined };
}

// Instagram takes a while to prepare a Reel; this finishes it once it is ready
async function finishReel(s, sid, post, fbWanted) {
  const one = 'social_posts?id=eq.' + encodeURIComponent(post.id) + '&school_id=eq.' + encodeURIComponent(sid);
  const token = s.meta_page_token;
  const now = () => new Date().toISOString();
  const endPlan = p => { if ('sched_plan' in post) p.sched_plan = null; return p; };
  if (!post.ig_container) return { ok: true, done: true, row: post };
  const st = await graph('GET', '/' + post.ig_container, { fields: 'status_code,status', access_token: token });
  if (st.status_code === 'IN_PROGRESS' || !st.status_code) return { ok: true, pending: true };
  if (st.status_code !== 'FINISHED') {
    const msg = 'Instagram could not prepare the Reel (' + (st.status || st.status_code) + ').';
    const saved = ((await sb('PATCH', one, endPlan({ ig_container: null, publish_error: 'Instagram: ' + msg, updated_at: now() }))) || [])[0];
    return { ok: false, error: msg, row: saved };
  }
  const ig = (await graph('POST', '/' + s.meta_ig_id + '/media_publish', { creation_id: post.ig_container, access_token: token })).id;
  const patch = endPlan({ ig_media_id: ig, ig_container: null, updated_at: now() });
  if (post.fb_post_id || fbWanted === false) { patch.status = 'posted'; patch.posted_at = now(); patch.publish_error = null; }
  const saved = ((await sb('PATCH', one, patch)) || [])[0];
  return { ok: true, done: true, ig, row: saved };
}

// The owner is told (Owner App inbox + phone) when a scheduled post could not go out
async function tellOwner(sid, title, body) {
  try {
    const P = require('./_push');
    const day = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);   // India date
    const ins = await sb('POST', 'owner_alerts?on_conflict=school_id,kind,alert_date', [{
      school_id: sid, kind: 'social_failed', alert_date: day, title, body, data: {}
    }], { Prefer: 'return=representation,resolution=ignore-duplicates' }).catch(() => []);
    if (!Array.isArray(ins) || !ins.length || !P.pushReady()) return;       // one alert a day is enough
    const subs = await P.ownerSubs(sid, 'owner') || [];
    if (subs.length) await P.sendToSubs(subs, () => ({ title, body, tag: 'owner-social-' + day,
      url: 'https://erp.digismartschool.com/owner/index.html' }), false);
  } catch (e) {}
}

// ════════ Results: numbers from Facebook / Instagram (Nov 2026) ════════
// Meta changed the names in 2025–26: Facebook post reach is now "post_total_media_view_unique" (the old
// "post_impressions_unique" is kept as a fallback); Instagram keeps "reach" and adds "views".
const SOCIAL_SOURCES = ['facebook', 'instagram', 'meta_ad'];
function num(v) { const n = Number(v); return isFinite(n) && n >= 0 ? Math.round(n) : null; }
async function insightValue(id, metrics, token) {
  for (const m of metrics) {
    try {
      const d = await graph('GET', '/' + id + '/insights', { metric: m, access_token: token });
      const row = (d.data || [])[0];
      const v = row && row.values && row.values[0] ? row.values[0].value : (row && row.total_value ? row.total_value.value : null);
      if (v != null) return { v: num(v) };
    } catch (e) { if (/permission|#10\b|#200\b|not authorized|insufficient/i.test(e.message)) return { perm: true }; }
  }
  return {};
}
async function fetchStats(s, post) {
  const token = s.meta_page_token, st = { at: new Date().toISOString() };
  if (post.fb_post_id) {
    const fb = {};
    try {
      const d = await graph('GET', '/' + post.fb_post_id, { fields: 'reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares', access_token: token });
      fb.likes = num(d.reactions && d.reactions.summary && d.reactions.summary.total_count);
      fb.comments = num(d.comments && d.comments.summary && d.comments.summary.total_count);
      fb.shares = num(d.shares && d.shares.count) || 0;
    } catch (e) {
      try {   // a video id (Reels / class videos) has likes instead of reactions
        const d = await graph('GET', '/' + post.fb_post_id, { fields: 'likes.summary(true).limit(0),comments.summary(true).limit(0)', access_token: token });
        fb.likes = num(d.likes && d.likes.summary && d.likes.summary.total_count);
        fb.comments = num(d.comments && d.comments.summary && d.comments.summary.total_count);
      } catch (e2) { fb.error = e2.message.slice(0, 120); }
    }
    const r = await insightValue(post.fb_post_id, ['post_total_media_view_unique', 'post_impressions_unique', 'total_video_views_unique'], token);
    fb.reach = r.v != null ? r.v : null;
    if (r.perm) st.need_reconnect = true;
    st.fb = fb;
  }
  if (post.ig_media_id) {
    const ig = {};
    try {
      const d = await graph('GET', '/' + post.ig_media_id, { fields: 'like_count,comments_count', access_token: token });
      ig.likes = num(d.like_count); ig.comments = num(d.comments_count);
    } catch (e) { ig.error = e.message.slice(0, 120); }
    const r = await insightValue(post.ig_media_id, ['reach'], token);
    ig.reach = r.v != null ? r.v : null;
    if (r.perm) st.need_reconnect = true;
    const v = await insightValue(post.ig_media_id, ['views'], token);
    ig.views = v.v != null ? v.v : null;
    st.ig = ig;
  }
  return st;
}
async function refreshPostStats(s, post) {
  const stats = await fetchStats(s, post);
  if (post.stats && post.stats.story) stats.story = post.stats.story;      // keep the Story result
  await sb('PATCH', 'social_posts?id=eq.' + encodeURIComponent(post.id), { stats, stats_at: stats.at }).catch(() => null);
  return stats;
}
// Totals for one post: people reached (Facebook + Instagram), likes, comments
function postTotals(p) {
  const st = p.stats || {}, fb = st.fb || {}, ig = st.ig || {};
  const add = (a, b) => (a == null && b == null) ? null : (a || 0) + (b || 0);
  return { reach: add(fb.reach, ig.reach), likes: add(fb.likes, ig.likes), comments: add(fb.comments, ig.comments), shares: fb.shares || 0 };
}
function monthRange(ym) {          // India month → UTC start / end
  const [y, m] = ym.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1) - 330 * 60000), end = new Date(Date.UTC(y, m, 1) - 330 * 60000);
  return { start: start.toISOString(), end: end.toISOString() };
}
function prevMonth(ym) { const [y, m] = ym.split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); }
async function monthResults(sid, ym) {
  const r = monthRange(ym), enc = encodeURIComponent;
  const posts = (await sb('GET', 'social_posts?school_id=eq.' + enc(sid) + '&status=eq.posted&posted_at=gte.' + enc(r.start)
    + '&posted_at=lt.' + enc(r.end) + '&select=id,title,class_name,photos,own_video,posted_at,fb_post_id,ig_media_id,stats,stats_at&order=posted_at.asc&limit=300')) || [];
  let enq = [];
  try {
    enq = (await sb('GET', 'admission_enquiries?school_id=eq.' + enc(sid) + '&created_at=gte.' + enc(r.start) + '&created_at=lt.' + enc(r.end)
      + '&source=in.(' + SOCIAL_SOURCES.join(',') + ')&select=source,stage&limit=2000')) || [];
  } catch (e) {}
  const enquiries = { facebook: 0, instagram: 0, meta_ad: 0, total: enq.length, admitted: enq.filter(e => e.stage === 'admitted').length };
  enq.forEach(e => { enquiries[e.source] = (enquiries[e.source] || 0) + 1; });
  const sum = { posts: posts.length, reach: 0, likes: 0, comments: 0, has_reach: false, need_reconnect: false };
  posts.forEach(p => {
    const t = postTotals(p);
    if (t.reach != null) { sum.reach += t.reach; sum.has_reach = true; }
    sum.likes += t.likes || 0; sum.comments += t.comments || 0;
    if (p.stats && p.stats.need_reconnect) sum.need_reconnect = true;
  });
  return { month: ym, posts, enquiries, sum };
}
function monthName(ym) {
  const [y, m] = ym.split('-').map(Number);
  return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1] + ' ' + y;
}
function fmtN(n) { return Number(n || 0).toLocaleString('en-IN'); }

async function tellOwnerOnce(sid, kind, day, title, body, data) {
  const P = require('./_push');
  const ins = await sb('POST', 'owner_alerts?on_conflict=school_id,kind,alert_date', [{ school_id: sid, kind, alert_date: day, title, body, data: data || {} }],
    { Prefer: 'return=representation,resolution=ignore-duplicates' }).catch(() => []);
  if (!Array.isArray(ins) || !ins.length || !P.pushReady()) return;
  try {
    const subs = await P.ownerSubs(sid, 'owner') || [];
    if (subs.length) await P.sendToSubs(subs, () => ({ title, body, tag: 'owner-' + kind + '-' + day, url: 'https://erp.digismartschool.com/owner/index.html' }), false);
  } catch (e) {}
}

// ════════ Every 15 minutes: post what is due ════════
async function runSchedule() {
  const started = Date.now();
  const enc = encodeURIComponent;
  const nowIso = new Date().toISOString();
  const out = { ok: true, ran_at: nowIso, posted: [], reels: [], failed: [] };
  const setCache = {}, onCache = {};
  const settingsOf = async sid => (sid in setCache) ? setCache[sid] : (setCache[sid] = await settingsRow(sid).catch(() => null));
  const isOn = async sid => {
    if (!(sid in onCache)) {
      const r = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=has_social&limit=1').catch(() => [])) || [])[0];
      onCache[sid] = !!(r && r.has_social === true);
    }
    return onCache[sid];
  };
  const fail = async (p, msg) => {
    await sb('PATCH', 'social_posts?id=eq.' + enc(p.id), { sched_plan: null, scheduled_at: null,
      publish_error: 'The scheduled post did not go out: ' + msg, updated_at: new Date().toISOString() }).catch(() => null);
    out.failed.push(p.school_id + ': ' + (p.title || p.id) + ' — ' + msg);
    await tellOwner(p.school_id, '📱 A scheduled post did not go out',
      '"' + String(p.title || p.class_name || 'School post').slice(0, 60) + '" — ' + String(msg).slice(0, 140) + ' It is back in Ready to Post.');
  };

  // 1. Instagram Reels started in an earlier run
  const waiting = (await sb('GET', 'social_posts?sched_plan=not.is.null&ig_container=not.is.null&select=*&limit=30')) || [];
  for (const p of waiting) {
    try {
      const s = await settingsOf(p.school_id);
      if (!s || !s.meta_page_token) { await fail(p, 'Facebook is not connected any more.'); continue; }
      const r = await finishReel(s, p.school_id, p, (p.sched_plan || {}).to_fb !== false);
      if (r.pending) {
        const since = Date.parse((p.sched_plan || {}).reel_started || p.updated_at || nowIso);
        if (Date.now() - since > 3 * 3600000) await fail(p, 'Instagram took too long to prepare the Reel.');
        else out.reels.push(p.school_id + ': ' + (p.title || p.id) + ' still preparing');
      } else if (!r.ok) await fail(p, r.error);
      else out.posted.push(p.school_id + ': ' + (p.title || p.id) + ' (Reel finished)');
    } catch (e) { await fail(p, e.message); }
  }

  // 2. Posts whose time has come
  const due = (await sb('GET', 'social_posts?status=eq.approved&scheduled_at=lte.' + enc(nowIso)
    + '&select=*&order=scheduled_at.asc&limit=25')) || [];
  for (const p of due) {
    if (Date.now() - started > 200000) { out.left = 'more posts left for the next run'; break; }
    // Take the post first, so two runs can never post it twice
    const taken = ((await sb('PATCH', 'social_posts?id=eq.' + enc(p.id) + '&scheduled_at=eq.' + enc(p.scheduled_at),
      { scheduled_at: null, publish_error: 'Being posted by the schedule (' + nowIso + ') — check Facebook before posting again.' }).catch(() => [])) || [])[0];
    if (!taken) continue;
    try {
      if (!(await isOn(p.school_id))) { await fail(taken, 'Social Media Posts is switched off for this school.'); continue; }
      const s = await settingsOf(p.school_id);
      if (!s || !s.meta_page_token) { await fail(taken, 'Facebook is not connected. Connect it again in Settings.'); continue; }
      const plan = taken.sched_plan || {};
      const r = await publishOne(s, p.school_id, taken, Object.assign({}, plan, { scheduled: true }));
      if (r.ig_pending) out.reels.push(p.school_id + ': ' + (p.title || p.id) + ' sent, Instagram preparing the Reel');
      else if (!r.ok) await fail(taken, r.error || 'Nothing was posted.');
      else if (r.fb_error || r.ig_error) {
        out.failed.push(p.school_id + ': ' + (p.title || p.id) + ' — partly posted');
        await tellOwner(p.school_id, '📱 A scheduled post went out only partly',
          '"' + String(p.title || 'School post').slice(0, 60) + '" — ' + String(r.fb_error ? 'Facebook: ' + r.fb_error : 'Instagram: ' + r.ig_error).slice(0, 140));
      } else out.posted.push(p.school_id + ': ' + (p.title || p.id));
    } catch (e) { await fail(taken, e.message); }
  }

  // 3. Fresh numbers for recent posts (each post at most every 12 hours, for 35 days after posting)
  try {
    const since = new Date(Date.now() - 35 * 86400000).toISOString(), stale = new Date(Date.now() - 12 * 3600000).toISOString();
    const list = (await sb('GET', 'social_posts?status=eq.posted&posted_at=gte.' + enc(since)
      + '&or=(stats_at.is.null,stats_at.lt.' + enc(stale) + ')&select=id,school_id,fb_post_id,ig_media_id,stats&order=stats_at.asc.nullsfirst&limit=20')) || [];
    let n = 0;
    for (const p of list) {
      if (Date.now() - started > 230000) break;
      const s = await settingsOf(p.school_id);
      if (!s || !s.meta_page_token || (!p.fb_post_id && !p.ig_media_id)) {
        await sb('PATCH', 'social_posts?id=eq.' + enc(p.id), { stats_at: new Date().toISOString() }).catch(() => null);
        continue;
      }
      await refreshPostStats(s, p); n++;
    }
    out.stats_refreshed = n;
  } catch (e) { out.stats_error = e.message; }

  // 4. On the 1st of the month (after 9 AM India time): last month's summary to each owner
  try {
    const ist = new Date(Date.now() + 330 * 60000);
    if (ist.getUTCDate() === 1 && ist.getUTCHours() >= 9) {
      const today = ist.toISOString().slice(0, 10), ym = prevMonth(today.slice(0, 7));
      const schools = (await sb('GET', 'schools?has_social=is.true&select=school_id&limit=300')) || [];
      const done = new Set(((await sb('GET', 'owner_alerts?kind=eq.social_monthly&alert_date=eq.' + today + '&select=school_id&limit=1000')) || []).map(a => a.school_id));
      out.monthly = [];
      for (const sc of schools) {
        if (done.has(sc.school_id) || Date.now() - started > 260000) continue;
        const r = await monthResults(sc.school_id, ym);
        if (!r.sum.posts && !r.enquiries.total) {           // nothing to tell; mark done quietly
          await sb('POST', 'owner_alerts?on_conflict=school_id,kind,alert_date', [{ school_id: sc.school_id, kind: 'social_monthly', alert_date: today,
            title: '📊 Social media — ' + monthName(ym), body: 'No posts went out last month.', data: { month: ym } }],
            { Prefer: 'return=minimal,resolution=ignore-duplicates' }).catch(() => null);
          continue;
        }
        const top = r.posts.slice().sort((a, b) => ((postTotals(b).reach || 0) - (postTotals(a).reach || 0)) || ((postTotals(b).likes || 0) - (postTotals(a).likes || 0)))[0];
        const body = fmtN(r.sum.posts) + ' posts'
          + (r.sum.has_reach ? ' · ' + fmtN(r.sum.reach) + ' people reached' : '')
          + ' · ' + fmtN(r.sum.likes) + ' likes · ' + fmtN(r.enquiries.total) + ' admission enquiries from Facebook / Instagram'
          + (r.enquiries.admitted ? ' (' + r.enquiries.admitted + ' admitted)' : '') + '.'
          + (top ? ' Best post: "' + String(top.title || top.class_name || 'Post').slice(0, 50) + '".' : '');
        await tellOwnerOnce(sc.school_id, 'social_monthly', today, '📊 Social media — ' + monthName(ym), body, { month: ym });
        out.monthly.push(sc.school_id);
      }
    }
  } catch (e) { out.monthly_error = e.message; }

  // 5. 💬 Inbox: a phone alert to the owner and principal for every new comment or message (Nov 2026)
  try {
    const I = require('./_inbox'), P = require('./_push');
    const list = (await sb('GET', 'social_settings?meta_page_token=not.is.null&select=school_id&limit=300')) || [];
    out.inbox = 0;
    for (const row of list) {
      if (Date.now() - started > 280000) break;
      if (!(await isOn(row.school_id))) continue;
      const s = await settingsOf(row.school_id); if (!s || !s.meta_page_token) continue;
      const st = await I.readState(row.school_id);
      const { items } = await I.fetchInbox(s);
      const seen = new Set(st.seen || []);
      const fresh = items.filter(it => !seen.has(it.key) && !st.done[it.key] && !it.answered);
      st.seen = (st.seen || []).concat(items.map(i => i.key).filter(k => !seen.has(k)));
      if (st.fresh) { await I.writeState(row.school_id, st); continue; }       // first look: remember what is there, no flood of alerts
      if (fresh.length) {
        const day = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
        const label = it => (it.platform === 'instagram' ? 'Instagram' : 'Facebook') + ' ' + (it.kind === 'message' ? 'message' : 'comment');
        const send = fresh.length > 5 ? [{ many: true }] : fresh;
        for (const it of send) {
          const title = it.many ? '💬 ' + fresh.length + ' new comments / messages' : '💬 New ' + label(it);
          const body = it.many ? 'Parents wrote on Facebook / Instagram. Open Social Media Posts → Inbox to reply.' : it.from + ': ' + String(it.text || '').slice(0, 140);
          const kind = 'inbox:' + crypto.createHash('md5').update(it.many ? day + fresh[0].key : it.key).digest('hex').slice(0, 16);
          await sb('POST', 'owner_alerts?on_conflict=school_id,kind,alert_date', [{ school_id: row.school_id, kind, alert_date: day, title, body, data: {} }],
            { Prefer: 'return=minimal,resolution=ignore-duplicates' }).catch(() => null);
          if (P.pushReady()) {
            const subs = ((await P.ownerSubs(row.school_id, 'owner')) || []).concat((await P.ownerSubs(row.school_id, 'principal')) || []);
            if (subs.length) await P.sendToSubs(subs, () => ({ title, body, tag: kind, url: 'https://grow.digismartschool.com/pages/social-posts.html#inbox' }), false).catch(() => null);
          }
          out.inbox++;
        }
      }
      await I.writeState(row.school_id, st);
    }
  } catch (e) { out.inbox_error = e.message; }
  return out;
}

module.exports = async (req, res) => {
  if (!getServiceKey()) return res.status(500).json({ ok: false, error: 'Server key not configured.' });
  const enc = encodeURIComponent;

  // ════════ Facebook sends the principal back here ════════
  if (req.method === 'GET') {
    const q = req.query || {};
    // ── The 15-minute schedule job (Vercel cron) ──
    const secret = process.env.CRON_SECRET || '';
    const auth = String(req.headers.authorization || '');
    if (q.job === 'schedule' || (!q.code && !q.state && !q.error && secret && auth === 'Bearer ' + secret)) {
      if (!secret || (auth !== 'Bearer ' + secret && String(q.key || '') !== secret)) return res.status(401).json({ ok: false, error: 'Not allowed.' });
      try { return res.status(200).json(await runSchedule()); }
      catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
    }
    const app = (readState(q.state) || {}).app;
    if (q.error) return back(res, req, 'meta_error=' + enc(str(q.error_description || q.error, 200)), app);
    const st = readState(q.state);
    if (!st || !q.code) return back(res, req, 'meta_error=' + enc('The Facebook login link expired. Please press Connect again.'), app);
    try {
      const short = await graph('GET', '/oauth/access_token', {
        client_id: appId(), client_secret: appSecret(), redirect_uri: redirectUri(req), code: String(q.code)
      });
      // Long-lived user token → the page tokens made from it do not expire
      const long = await graph('GET', '/oauth/access_token', {
        grant_type: 'fb_exchange_token', client_id: appId(), client_secret: appSecret(), fb_exchange_token: short.access_token
      });
      const pages = await graph('GET', '/me/accounts', {
        fields: 'id,name,access_token,instagram_business_account{id,username}', limit: '50', access_token: long.access_token
      });
      const list = (pages.data || []).map(p => ({
        id: p.id, name: p.name, token: p.access_token,
        ig_id: p.instagram_business_account ? p.instagram_business_account.id : null,
        ig: p.instagram_business_account ? (p.instagram_business_account.username || '') : ''
      }));
      if (!list.length) return back(res, req, 'meta_error=' + enc('No Facebook Pages were shared. Press Connect again and tick your school page.'), app);
      if (list.length === 1) {
        const p = list[0];
        await saveSettings(st.sid, { meta_page_id: p.id, meta_page_name: p.name, meta_page_token: p.token,
          meta_ig_id: p.ig_id, meta_ig_username: p.ig, meta_pending: null, meta_connected_at: new Date().toISOString() });
        return back(res, req, 'meta=connected', app);
      }
      await saveSettings(st.sid, { meta_pending: list });
      return back(res, req, 'meta=choose', app);
    } catch (e) {
      return back(res, req, 'meta_error=' + enc(e.message), app);
    }
  }

  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); }
  catch (e) { return res.status(400).json({ ok: false, error: 'Invalid request.' }); }

  const session = verifySessionToken(body.token);
  if (!session) return res.status(401).json({ ok: false, error: 'Session expired. Please log in again.' });
  if (!isFull(session)) return res.status(403).json({ ok: false, error: 'Only the principal / admin can do this.' });
  const sid = String(session.sid || '');
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(sid)) return res.status(401).json({ ok: false, error: 'Invalid session.' });
  const action = String(body.action || '');

  try {
    const sch = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=*&limit=1')) || [])[0];
    if (!sch || sch.has_social !== true) return res.status(403).json({ ok: false, error: 'Social Media Posts is not switched on for this school.' });

    if (action === 'start') {
      if (!appId() || !appSecret()) return res.status(500).json({ ok: false, error: 'META_APP_ID / META_APP_SECRET are not set in Vercel yet.' });
      const p = { client_id: appId(), redirect_uri: redirectUri(req), state: makeState(sid, /^grow\./.test(reqHost(req)) ? 'grow' : ''), response_type: 'code' };
      const inbox = body.inbox === true;
      const cfg = inbox ? (process.env.META_CONFIG_ID_INBOX || process.env.META_CONFIG_ID || '') : (process.env.META_CONFIG_ID || '');
      if (cfg) p.config_id = cfg;
      else p.scope = (inbox ? SCOPES.concat(INBOX_SCOPES) : SCOPES).join(',');
      return res.status(200).json({ ok: true, url: 'https://www.facebook.com/' + GRAPH_VER + '/dialog/oauth?' + new URLSearchParams(p).toString() });
    }

    const s = await settingsRow(sid);

    if (action === 'status') {
      const pending = Array.isArray(s && s.meta_pending) ? s.meta_pending.map(p => ({ id: p.id, name: p.name, ig: p.ig })) : [];
      return res.status(200).json({ ok: true, ready: !!(appId() && appSecret()),
        connected: !!(s && s.meta_page_token), page_name: (s && s.meta_page_name) || '',
        ig_username: (s && s.meta_ig_username) || '', has_ig: !!(s && s.meta_ig_id), pending });
    }

    if (action === 'choose') {
      const list = Array.isArray(s && s.meta_pending) ? s.meta_pending : [];
      const p = list.find(x => x.id === String(body.page_id || ''));
      if (!p) return res.status(400).json({ ok: false, error: 'Please press Connect again.' });
      await saveSettings(sid, { meta_page_id: p.id, meta_page_name: p.name, meta_page_token: p.token,
        meta_ig_id: p.ig_id, meta_ig_username: p.ig, meta_pending: null, meta_connected_at: new Date().toISOString() });
      return res.status(200).json({ ok: true, page_name: p.name, ig_username: p.ig });
    }

    if (action === 'disconnect') {
      await saveSettings(sid, { meta_page_id: null, meta_page_name: null, meta_page_token: null,
        meta_ig_id: null, meta_ig_username: null, meta_pending: null });
      return res.status(200).json({ ok: true });
    }

    if (action === 'publish' || action === 'reel_check') {
      if (!s || !s.meta_page_token) return res.status(400).json({ ok: false, error: 'Facebook is not connected yet. Connect it in Settings.' });
      if (!isId(body.id)) return res.status(400).json({ ok: false, error: 'Invalid post.' });
      const one = 'social_posts?id=eq.' + enc(body.id) + '&school_id=eq.' + enc(sid);
      const post = ((await sb('GET', one + '&select=*&limit=1')) || [])[0];
      if (!post) return res.status(404).json({ ok: false, error: 'Post not found.' });

      // ── Instagram takes a while to prepare a Reel; the browser asks here every few seconds ──
      if (action === 'reel_check') return res.status(200).json(await finishReel(s, sid, post, body.fb_wanted !== false));

      if (post.status !== 'approved') return res.status(400).json({ ok: false, error: 'Only approved posts can be posted.' });
      const r = await publishOne(s, sid, post, { to_fb: body.to_fb, to_ig: body.to_ig,
        fb_photos: body.fb_photos, ig_photos: body.ig_photos, video_url: body.video_url, to_story: body.to_story === true, story_url: body.story_url });
      if (r.bad) return res.status(400).json({ ok: false, error: r.error });
      return res.status(200).json(r);
    }

    // ── Results tab (Nov 2026) ──
    if (action === 'results' || action === 'stats_refresh') {
      const ym = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(body.month || '')) ? body.month : new Date(Date.now() + 330 * 60000).toISOString().slice(0, 7);
      if (action === 'stats_refresh') {
        if (!s || !s.meta_page_token) return res.status(400).json({ ok: false, error: 'Facebook is not connected. Connect it in Settings.' });
        // Each post is asked at most every 30 minutes — but a fresh "Connect again" (new permissions) checks everything again
        const r = monthRange(ym);
        const recent = new Date(Math.max(Date.now() - 30 * 60000, Date.parse(s.meta_connected_at || 0) || 0)).toISOString();
        const list = (await sb('GET', 'social_posts?school_id=eq.' + enc(sid) + '&status=eq.posted&posted_at=gte.' + enc(r.start) + '&posted_at=lt.' + enc(r.end)
          + '&or=(stats_at.is.null,stats_at.lt.' + enc(recent) + ')&select=id,fb_post_id,ig_media_id,stats&order=posted_at.desc&limit=25')) || [];
        const t0 = Date.now();
        for (const p of list) { if (Date.now() - t0 > 45000) break; if (p.fb_post_id || p.ig_media_id) await refreshPostStats(s, p); }
      }
      const cur = await monthResults(sid, ym), prev = await monthResults(sid, prevMonth(ym));
      return res.status(200).json({ ok: true, month: ym, posts: cur.posts, enquiries: cur.enquiries, sum: cur.sum,
        prev: { month: prev.month, sum: prev.sum, enquiries: prev.enquiries }, connected: !!(s && s.meta_page_token) });
    }

    // ── Schedule an approved post for later (Nov 2026) ──
    if (action === 'schedule' || action === 'reschedule' || action === 'unschedule') {
      if (!isId(body.id)) return res.status(400).json({ ok: false, error: 'Invalid post.' });
      const one = 'social_posts?id=eq.' + enc(body.id) + '&school_id=eq.' + enc(sid);
      const post = ((await sb('GET', one + '&select=*&limit=1')) || [])[0];
      if (!post) return res.status(404).json({ ok: false, error: 'Post not found.' });
      if (!('scheduled_at' in post)) return res.status(400).json({ ok: false, error: 'Scheduling is not set up yet. Please run step-social-schedule.sql in Supabase once.' });
      const save = async patch => {
        patch.updated_at = new Date().toISOString();
        return res.status(200).json({ ok: true, row: ((await sb('PATCH', one, patch)) || [])[0] || null });
      };
      if (action === 'unschedule') return save({ scheduled_at: null, sched_plan: null });

      if (!s || !s.meta_page_token) return res.status(400).json({ ok: false, error: 'Facebook is not connected yet. Connect it in Settings.' });
      if (post.status !== 'approved') return res.status(400).json({ ok: false, error: 'Only approved posts can be scheduled.' });
      const at = new Date(String(body.at || ''));
      if (isNaN(at.getTime())) return res.status(400).json({ ok: false, error: 'Please choose a date and time.' });
      if (at.getTime() < Date.now() - 2 * 60000) return res.status(400).json({ ok: false, error: 'That time has already passed. Choose a later time, or press Post now.' });
      if (at.getTime() > Date.now() + 60 * 86400000) return res.status(400).json({ ok: false, error: 'Posts can be scheduled up to 60 days ahead.' });

      if (action === 'reschedule') {
        if (!post.sched_plan) return res.status(400).json({ ok: false, error: 'Press Schedule first.' });
        return save({ scheduled_at: at.toISOString() });
      }
      const plan = {
        to_fb: body.to_fb !== false && !post.fb_post_id,
        to_ig: body.to_ig !== false && !!s.meta_ig_id && !post.ig_media_id,
        fb_photos: (Array.isArray(body.fb_photos) ? body.fb_photos : []).filter(u => isPhotoUrl(u, sid)).slice(0, 10),
        ig_photos: (Array.isArray(body.ig_photos) ? body.ig_photos : []).filter(u => isPhotoUrl(u, sid)).slice(0, 10),
        video_url: isPhotoUrl(body.video_url, sid) && /\.mp4$/.test(body.video_url) ? body.video_url : '',
        to_story: body.to_story === true && isPhotoUrl(body.story_url, sid), story_url: isPhotoUrl(body.story_url, sid) ? body.story_url : ''
      };
      if (!plan.to_fb && !plan.to_ig) return res.status(400).json({ ok: false, error: 'Tick Facebook and/or Instagram.' });
      const photos = post.photos || [];
      const extra = Array.from(new Set((post.extra_files || []).concat(plan.fb_photos, plan.ig_photos, plan.video_url ? [plan.video_url] : [], plan.story_url ? [plan.story_url] : [])))
        .filter(u => photos.indexOf(u) === -1).slice(-60);
      return save({ scheduled_at: at.toISOString(), sched_plan: plan, publish_error: null, extra_files: extra });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Server error.' });
  }
};
