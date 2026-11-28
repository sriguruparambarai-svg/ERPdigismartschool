// DigiSmart ERP — Social inbox helpers (Nov 2026). Not a page of its own (the leading "_" keeps Vercel from serving it).
// Used by api/social-inbox.js (the 💬 Inbox tab) and api/social-meta.js (the 15-minute job sends alerts for new items).
//
// What is read (each needs its Meta permission; a missing one is reported, never breaks the rest):
//   Facebook comments on the Page's last posts ......... pages_read_user_content   (reply: pages_manage_engagement)
//   Instagram comments on the last posts ............... instagram_manage_comments (reply: same)
//   Facebook Page messages (Messenger) ................. pages_messaging           (reply within 24 hours)
//   Instagram direct messages .......................... instagram_manage_messages (reply within 24 hours)
// Nothing is copied into the database: items are read live; the school's own marks (done / replied / in enquiries /
// already alerted) are a small file: social-posts/<school>/inbox/state.json

const SUPABASE_URL = 'https://nkfxrbumhjztmdyepygt.supabase.co';
const GRAPH = 'https://graph.facebook.com/' + (process.env.META_GRAPH_VERSION || 'v25.0');
const BUCKET = 'social-posts';

function key() { return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
async function graph(method, path, params) {
  const qs = new URLSearchParams(params || {}).toString();
  const r = method === 'GET' ? await fetch(GRAPH + path + (qs ? '?' + qs : ''))
    : await fetch(GRAPH + path, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: qs });
  const text = await r.text(); let d = null; try { d = JSON.parse(text); } catch (e) {}
  if (!r.ok || (d && d.error)) { const e = (d && d.error) || {}; const err = new Error((e.error_user_msg || e.message || ('Facebook error ' + r.status)).slice(0, 300)); err.code = e.code; throw err; }
  return d;
}
function isPerm(e) { return [10, 200, 190, 3, 230, 294].indexOf(Number(e && e.code)) !== -1 || /permission|not authorized|requires|scope/i.test(String(e && e.message)); }
function str(v, n) { return String(v == null ? '' : v).trim().slice(0, n); }
const DAY = 86400000;

async function readState(sid) {
  try { const r = await fetch(SUPABASE_URL + '/storage/v1/object/public/' + BUCKET + '/' + sid + '/inbox/state.json?t=' + Date.now()); if (r.ok) return Object.assign({ done: {}, enq: {}, replied: {}, seen: [] }, await r.json()); } catch (e) {}
  return { done: {}, enq: {}, replied: {}, seen: [], fresh: true };
}
async function writeState(sid, st) {
  delete st.fresh;
  st.seen = (st.seen || []).slice(-800);
  const k = key();
  await fetch(SUPABASE_URL + '/storage/v1/object/' + BUCKET + '/' + sid + '/inbox/state.json', {
    method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json', 'x-upsert': 'true', 'Cache-Control': 'no-cache' },
    body: JSON.stringify(st)
  });
}

// Everything waiting, newest first. s = the school's social_settings row (page id, page token, Instagram id)
async function fetchInbox(s) {
  const token = s.meta_page_token, page = s.meta_page_id, ig = s.meta_ig_id, me = String(s.meta_ig_username || '').toLowerCase();
  const items = [], perms = {};
  const run = async (name, fn) => { try { await fn(); perms[name] = 'ok'; } catch (e) { perms[name] = isPerm(e) ? 'permission' : 'error: ' + e.message.slice(0, 100); } };
  await Promise.all([
    run('fb_comments', async () => {
      const d = await graph('GET', '/' + page + '/feed', { fields: 'id,message,permalink_url,created_time,comments.order(reverse_chronological).limit(20){id,message,created_time,from}', limit: '12', access_token: token });
      (d.data || []).forEach(p => ((p.comments || {}).data || []).forEach(c => {
        if (c.from && String(c.from.id) === String(page)) return;          // the school's own replies
        items.push({ key: 'fbc:' + c.id, kind: 'comment', platform: 'facebook', id: c.id, from: str(c.from && c.from.name, 80) || 'Facebook user',
          text: str(c.message, 1000), time: c.created_time, post: str(p.message, 80), link: p.permalink_url || '' });
      }));
    }),
    ig ? run('ig_comments', async () => {
      const d = await graph('GET', '/' + ig + '/media', { fields: 'id,caption,permalink,timestamp,comments.limit(20){id,text,username,timestamp}', limit: '12', access_token: token });
      (d.data || []).forEach(m => ((m.comments || {}).data || []).forEach(c => {
        if (String(c.username || '').toLowerCase() === me) return;
        items.push({ key: 'igc:' + c.id, kind: 'comment', platform: 'instagram', id: c.id, from: '@' + str(c.username, 60),
          text: str(c.text, 1000), time: c.timestamp, post: str(m.caption, 80), link: m.permalink || '' });
      }));
    }) : null,
    run('fb_messages', async () => {
      const d = await graph('GET', '/' + page + '/conversations', { fields: 'id,link,messages.limit(5){id,message,from,created_time}', limit: '15', access_token: token });
      (d.data || []).forEach(cv => {
        const msgs = (cv.messages || {}).data || [], theirs = msgs.find(m => m.from && String(m.from.id) !== String(page));
        if (!theirs) return;
        items.push({ key: 'fbm:' + theirs.id, kind: 'message', platform: 'facebook', id: theirs.id, to: theirs.from.id, from: str(theirs.from.name, 80) || 'Facebook user',
          text: str(theirs.message, 1000), time: theirs.created_time, link: cv.link ? 'https://www.facebook.com' + cv.link : '',
          answered: msgs[0] && msgs[0].from && String(msgs[0].from.id) === String(page) });
      });
    }),
    ig ? run('ig_messages', async () => {
      const d = await graph('GET', '/' + page + '/conversations', { platform: 'instagram', fields: 'id,messages.limit(5){id,message,from,created_time}', limit: '15', access_token: token });
      (d.data || []).forEach(cv => {
        const msgs = (cv.messages || {}).data || [];
        const theirs = msgs.find(m => m.from && String(m.from.id) !== String(ig) && String(m.from.username || '').toLowerCase() !== me);
        if (!theirs) return;
        items.push({ key: 'igm:' + theirs.id, kind: 'message', platform: 'instagram', id: theirs.id, to: theirs.from.id, from: '@' + (str(theirs.from.username, 60) || 'instagram user'),
          text: str(theirs.message, 1000), time: theirs.created_time, link: 'https://www.instagram.com/direct/inbox/',
          answered: msgs[0] && msgs[0].from && String(msgs[0].from.id) === String(ig) });
      });
    }) : null
  ].filter(Boolean));
  items.forEach(it => { it.can_reply = it.kind === 'comment' || (Date.now() - Date.parse(it.time || 0) < DAY); });
  items.sort((a, b) => Date.parse(b.time || 0) - Date.parse(a.time || 0));
  return { items, perms };
}

// Reply as the school
async function reply(s, it, text) {
  const token = s.meta_page_token;
  if (it.kind === 'comment' && it.platform === 'facebook') return graph('POST', '/' + it.id + '/comments', { message: text, access_token: token });
  if (it.kind === 'comment' && it.platform === 'instagram') return graph('POST', '/' + it.id + '/replies', { message: text, access_token: token });
  if (Date.now() - Date.parse(it.time || 0) > DAY) throw new Error('Messages can only be answered within 24 hours of the parent\'s last message (Meta\'s rule). Please reply in the Facebook / Instagram app.');
  return graph('POST', '/' + s.meta_page_id + '/messages', { recipient: JSON.stringify({ id: it.to }), messaging_type: 'RESPONSE', message: JSON.stringify({ text }), access_token: token });
}

module.exports = { fetchInbox, reply, readState, writeState, isPerm };
