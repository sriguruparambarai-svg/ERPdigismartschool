// DigiSmart Grow — 📣 Paid ads, Stage 1 (Dec 2026)
// Helps a school boost its best posts on Facebook / Instagram from Meta's own screen (the school pays Meta directly —
// DigiSmart never handles ad money), and shows what the money brought: enquiries, visits, admissions, cost per admission.
// Stage 2 (ads run from inside DigiSmart) needs Meta's ads_management approval — see claude/meta-app-review.md, round 3.
//
//   POST { token, action: 'get' }                                 → { ok, school, link, settings, picks[], boosts[], totals }
//   POST { token, action: 'save_settings', settings }             → { ok, settings }
//   POST { token, action: 'add_boost', boost:{ post_id, title, start, days, spent, note } } → { ok }
//   POST { token, action: 'edit_boost', id, boost:{ spent?, days?, note? } }               → { ok }
//   POST { token, action: 'del_boost', id }                       → { ok }
//
// Ad enquiries = Admission Enquiries with source "meta_ad" (the enquiry link below carries src=meta_ad; lead-form
// downloads are imported in Admission Enquiries → 📥 Upload Excel with the same source).
// Boosts and settings are kept in Storage under a name only the server can work out (HMAC of the school id),
// so no new table is needed. Owner / principal, or staff with full Social Media access.

const crypto = require('crypto');
const SUPABASE_URL = 'https://nkfxrbumhjztmdyepygt.supabase.co';
const BUCKET = 'social-posts';
const ERP = 'https://erp.digismartschool.com';
const DAY = 86400000;
const MAX_BOOSTS = 200;
const DEFAULTS = { daily: 300, days: 7, radius_km: 8, age_from: 25, age_to: 45 };

function getServiceKey() { return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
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
function isFull(s) {
  if (!s || s.role === 'parent') return false;
  if (s.role !== 'staff') return true;
  const m = (Array.isArray(s.mods) ? s.mods : []).map(String).find(x => x.split(':')[0] === 'social');
  return !!m && m.split(':')[1] !== 'upload';
}
async function sb(method, path, body) {
  const key = getServiceKey();
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
    method, headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) throw new Error((data && data.message) || ('Database error ' + r.status));
  return data;
}
function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function int(v, lo, hi, d) { const n = Math.round(Number(v)); return isFinite(n) && n >= lo && n <= hi ? n : d; }
function isDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !isNaN(Date.parse(v + 'T00:00:00Z')); }
function istDate(add) { return new Date(Date.now() + 330 * 60000 + (add || 0) * DAY).toISOString().slice(0, 10); }
function istStartUTC(d) { return new Date(Date.parse(d + 'T00:00:00Z') - 330 * 60000).toISOString(); }

// The school's private file (the name cannot be guessed from outside)
function filePath(sid) { return sid + '/ads/' + crypto.createHmac('sha256', getServiceKey()).update('grow-ads:' + sid).digest('hex').slice(0, 32) + '.json'; }
async function readData(sid) {
  const key = getServiceKey();
  const r = await fetch(SUPABASE_URL + '/storage/v1/object/authenticated/' + BUCKET + '/' + filePath(sid), { headers: { apikey: key, Authorization: 'Bearer ' + key } });
  if (!r.ok) return { settings: Object.assign({}, DEFAULTS), boosts: [] };
  let d = null; try { d = await r.json(); } catch (e) { d = null; }
  d = d && typeof d === 'object' ? d : {};
  return { settings: cleanSettings(d.settings), boosts: Array.isArray(d.boosts) ? d.boosts.slice(0, MAX_BOOSTS) : [] };
}
async function writeData(sid, data) {
  const key = getServiceKey();
  const r = await fetch(SUPABASE_URL + '/storage/v1/object/' + BUCKET + '/' + filePath(sid), {
    method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'x-upsert': 'true' },
    body: JSON.stringify(data)
  });
  if (!r.ok) throw new Error('Could not save: ' + (await r.text()).slice(0, 160));
}
function cleanSettings(s) {
  s = s && typeof s === 'object' ? s : {};
  const o = {
    daily: int(s.daily, 50, 100000, DEFAULTS.daily), days: int(s.days, 1, 60, DEFAULTS.days),
    radius_km: int(s.radius_km, 1, 80, DEFAULTS.radius_km),
    age_from: int(s.age_from, 18, 65, DEFAULTS.age_from), age_to: int(s.age_to, 18, 65, DEFAULTS.age_to)
  };
  if (o.age_to < o.age_from) { const t = o.age_to; o.age_to = o.age_from; o.age_from = t; }
  return o;
}
function cleanBoost(b, old) {
  b = b && typeof b === 'object' ? b : {};
  const o = Object.assign({}, old || {});
  if (!old || b.start !== undefined) { if (!isDate(b.start)) throw new Error('Please choose the date the boost started.'); o.start = b.start; }
  if (!old || b.days !== undefined) { o.days = int(b.days, 1, 60, 0); if (!o.days) throw new Error('Days must be 1 to 60.'); }
  if (!old || b.spent !== undefined) { const n = Math.round(Number(b.spent)); if (!isFinite(n) || n < 0 || n > 10000000) throw new Error('Please type the money spent in rupees.'); o.spent = n; }
  if (!old || b.title !== undefined) o.title = str(b.title, 80) || 'Boosted post';
  if (!old || b.post_id !== undefined) o.post_id = /^[0-9a-f-]{36}$/i.test(String(b.post_id || '')) ? String(b.post_id) : '';
  if (!old || b.note !== undefined) o.note = str(b.note, 120);
  return o;
}

// Which posts are worth putting money on: the school's own posts of the last 90 days, by the people they reached
// and how many reacted (a Reel / video gets a little extra — Meta shows videos to more people for the same money)
function postScore(p) {
  const st = p.stats || {}, fb = st.fb || {}, ig = st.ig || {};
  const reach = (fb.reach || 0) + (ig.reach || 0), acts = (fb.likes || 0) + (ig.likes || 0) + (fb.comments || 0) + (ig.comments || 0) + (fb.shares || 0);
  return { reach, acts, score: (reach + acts * 10) * (p.own_video ? 1.3 : 1) };
}

module.exports = async (req, res) => {
  if (!getServiceKey()) return res.status(500).json({ ok: false, error: 'Server key not configured.' });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); }
  catch (e) { return res.status(400).json({ ok: false, error: 'Invalid request.' }); }
  const session = verifySessionToken(body.token);
  if (!session) return res.status(401).json({ ok: false, error: 'Session expired. Please log in again.' });
  if (!isFull(session)) return res.status(403).json({ ok: false, error: 'Only the principal / admin can manage paid ads.' });
  const sid = String(session.sid || '');
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(sid)) return res.status(401).json({ ok: false, error: 'Invalid session.' });
  const enc = encodeURIComponent, action = String(body.action || '');

  try {
    const sch = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=school_id,name,city,has_social&limit=1')) || [])[0];
    if (!sch || sch.has_social !== true) return res.status(403).json({ ok: false, error: 'DigiSmart Grow is not switched on for this school.' });
    const data = await readData(sid);

    if (action === 'save_settings') {
      data.settings = cleanSettings(body.settings);
      await writeData(sid, data);
      return res.status(200).json({ ok: true, settings: data.settings });
    }
    if (action === 'add_boost') {
      if (data.boosts.length >= MAX_BOOSTS) return res.status(400).json({ ok: false, error: 'Too many boosts saved. Please delete old ones.' });
      let b;
      try { b = cleanBoost(body.boost, null); } catch (e) { return res.status(400).json({ ok: false, error: e.message }); }
      b.id = crypto.randomBytes(6).toString('hex'); b.created_at = new Date().toISOString();
      data.boosts.unshift(b);
      await writeData(sid, data);
      return res.status(200).json({ ok: true, id: b.id });
    }
    if (action === 'edit_boost' || action === 'del_boost') {
      const i = data.boosts.findIndex(b => b.id === String(body.id || ''));
      if (i === -1) return res.status(404).json({ ok: false, error: 'That boost is not in the list. Please refresh.' });
      if (action === 'del_boost') data.boosts.splice(i, 1);
      else { try { data.boosts[i] = cleanBoost(body.boost, data.boosts[i]); } catch (e) { return res.status(400).json({ ok: false, error: e.message }); } }
      await writeData(sid, data);
      return res.status(200).json({ ok: true });
    }
    if (action !== 'get') return res.status(400).json({ ok: false, error: 'Unknown action.' });

    // ── The best posts to boost ──
    const since = new Date(Date.now() - 90 * DAY).toISOString();
    const posts = (await sb('GET', 'social_posts?school_id=eq.' + enc(sid) + '&status=eq.posted&fb_post_id=not.is.null&posted_at=gte.' + enc(since)
      + '&select=id,title,class_name,photos,own_video,video_removed,posted_at,fb_post_id,stats&order=posted_at.desc&limit=200')) || [];
    const boosted = new Set(data.boosts.map(b => b.post_id).filter(Boolean));
    const picks = posts.map(p => Object.assign({ p }, postScore(p))).sort((a, b) => b.score - a.score).slice(0, 6).map(x => ({
      id: x.p.id, title: str(x.p.title || x.p.class_name, 80) || 'Post', cover: (x.p.photos || [])[0] || '',
      video: !!x.p.own_video, posted: String(x.p.posted_at || '').slice(0, 10), reach: x.reach, acts: x.acts, boosted: boosted.has(x.p.id),
      fb_url: 'https://www.facebook.com/' + String(x.p.fb_post_id).replace(/[^0-9_]/g, '')
    }));

    // ── What the ads brought: Admission Enquiries marked "Facebook / Instagram ad" ──
    let enq = [];
    if (data.boosts.length) {
      const first = data.boosts.reduce((m, b) => b.start < m ? b.start : m, data.boosts[0].start);
      enq = (await sb('GET', 'admission_enquiries?school_id=eq.' + enc(sid) + '&source=eq.meta_ad&created_at=gte.' + enc(istStartUTC(first))
        + '&select=created_at,stage&limit=5000').catch(() => [])) || [];
    }
    const VISITED = ['visited', 'applied', 'admitted'];
    const tally = list => ({ enquiries: list.length, visited: list.filter(e => VISITED.indexOf(e.stage) !== -1).length, admitted: list.filter(e => e.stage === 'admitted').length });
    const boosts = data.boosts.map(b => {
      // enquiries from the day the boost started to a week after it ended (parents often fill the form later)
      const from = Date.parse(istStartUTC(b.start)), to = from + (b.days + 7) * DAY;
      const end = new Date(Date.parse(b.start + 'T00:00:00Z') + (b.days - 1) * DAY).toISOString().slice(0, 10);
      return Object.assign({}, b, { end, running: end >= istDate(0), result: tally(enq.filter(e => { const t = Date.parse(e.created_at); return t >= from && t < to; })) });
    });
    const totals = Object.assign({ spent: data.boosts.reduce((a, b) => a + (b.spent || 0), 0), boosts: data.boosts.length }, tally(enq));

    return res.status(200).json({ ok: true, school: { name: str(sch.name, 80), city: str(sch.city, 60) },
      link: ERP + '/enquiry.html?s=' + enc(sid) + '&src=meta_ad', settings: data.settings, picks, boosts, totals, today: istDate(0) });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Server error.' });
  }
};
