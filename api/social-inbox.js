// DigiSmart ERP — 💬 Inbox (Social Media Posts, Nov 2026)
// Comments on the school's Facebook / Instagram posts and messages to the Page / Instagram, in one list.
// Principal / admin only (full access to Social Media Posts).
//   POST { token, action: 'list' }                         → { ok, items, perms, waiting }
//   POST { token, action: 'reply', key, text }             → reply as the school (item looked up live, never trusted from the page)
//   POST { token, action: 'done', key, undo? }             → mark done / bring back
//   POST { token, action: 'enquiry', key, entry }          → into Admission Enquiries (source facebook / instagram);
//                                                            phone optional — without it the note says "ask for phone number"
// Helpers and Meta permissions: api/_inbox.js. Alerts for new items: api/social-meta.js (15-minute job).

const crypto = require('crypto');
const I = require('./_inbox');
const SUPABASE_URL = 'https://nkfxrbumhjztmdyepygt.supabase.co';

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
function isFull(session) {
  if (!session || session.role === 'parent') return false;
  if (session.role !== 'staff') return true;
  return (Array.isArray(session.mods) ? session.mods : []).some(m => { const p = String(m).split(':'); return p[0] === 'social' && p[1] !== 'upload'; });
}
const enc = encodeURIComponent;
async function sb(method, path, body) {
  const k = getServiceKey();
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, { method, headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch (e) {}
  if (!r.ok) throw new Error((d && d.message) || ('Database error ' + r.status));
  return d;
}
function str(v, n) { return String(v == null ? '' : v).trim().slice(0, n); }
function todayIST() { return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10); }

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  if (!getServiceKey()) return res.status(500).json({ ok: false, error: 'Server key not configured.' });
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); }
  catch (e) { return res.status(400).json({ ok: false, error: 'Invalid request.' }); }
  const session = verifySessionToken(body.token);
  if (!session) return res.status(401).json({ ok: false, error: 'Session expired. Please log in again.' });
  if (!isFull(session)) return res.status(403).json({ ok: false, error: 'Only the principal / admin can use the inbox.' });
  const sid = String(session.sid || '');
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(sid)) return res.status(401).json({ ok: false, error: 'Invalid session.' });
  const action = String(body.action || ''), by = str(body.by, 60) || 'Office';

  try {
    const sch = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=has_social&limit=1')) || [])[0];
    if (!sch || sch.has_social !== true) return res.status(403).json({ ok: false, error: 'Social Media Posts is not switched on for this school.' });
    const s = ((await sb('GET', 'social_settings?school_id=eq.' + enc(sid) + '&select=*&limit=1')) || [])[0];
    if (!s || !s.meta_page_token) return res.status(400).json({ ok: false, error: 'Facebook is not connected yet. Connect it in Settings.' });
    const st = await I.readState(sid);

    if (action === 'list') {
      const { items, perms } = await I.fetchInbox(s);
      items.forEach(it => {
        it.done = !!st.done[it.key]; it.enquiry = st.enq[it.key] || null; it.replied = st.replied[it.key] || null;
        it.waiting = !it.done && !it.enquiry && !it.replied && !it.answered;
      });
      // what the page has now seen never alerts again
      const keys = items.map(i => i.key), seen = new Set(st.seen || []);
      if (keys.some(k => !seen.has(k))) { st.seen = (st.seen || []).concat(keys.filter(k => !seen.has(k))); await I.writeState(sid, st); }
      return res.status(200).json({ ok: true, items, perms, waiting: items.filter(i => i.waiting).length });
    }

    // The item is always looked up live — the page only sends its key
    const k = str(body.key, 120);
    if (!/^(fbc|igc|fbm|igm):[\w.-]+$/.test(k)) return res.status(400).json({ ok: false, error: 'Invalid item.' });
    if (action === 'done') {
      if (body.undo === true) delete st.done[k]; else st.done[k] = new Date().toISOString();
      await I.writeState(sid, st);
      return res.status(200).json({ ok: true });
    }
    const { items } = await I.fetchInbox(s);
    const it = items.find(i => i.key === k);
    if (!it) return res.status(404).json({ ok: false, error: 'This comment or message is no longer there (it may have been deleted). Please refresh.' });

    if (action === 'reply') {
      const text = str(body.text, 1000);
      if (text.length < 2) return res.status(400).json({ ok: false, error: 'Please type the reply.' });
      try { await I.reply(s, it, text); }
      catch (e) { return res.status(400).json({ ok: false, error: I.isPerm(e) ? 'Facebook has not given permission to reply yet. Press Connect again in Settings (after adding the inbox permissions).' : e.message }); }
      st.replied[k] = new Date().toISOString(); st.done[k] = st.replied[k];
      await I.writeState(sid, st);
      return res.status(200).json({ ok: true });
    }

    if (action === 'enquiry') {
      if (st.enq[k]) return res.status(200).json({ ok: true, existed: true, id: st.enq[k] });
      const e = body.entry || {};
      const mobile = String(e.mobile || '').replace(/\D/g, '').slice(-10);
      if (mobile && mobile.length !== 10) return res.status(400).json({ ok: false, error: 'Please enter a 10-digit mobile number, or leave it empty.' });
      const parent = str(e.parent_name, 120) || str(it.from.replace(/^@/, ''), 120);
      const note = [(it.platform === 'instagram' ? 'Instagram ' : 'Facebook ') + it.kind + ': "' + str(it.text, 600) + '"', str(e.notes, 300), mobile ? '' : 'No phone yet — ask for the phone number.'].filter(Boolean).join('\n');
      const row = {
        school_id: sid, source: it.platform, stage: 'new', next_call: todayIST(), created_by: by,
        parent_name: parent, mobile: mobile || '', child_name: str(e.child_name, 120), class_wanted: str(e.class_wanted, 30), area: '', notes: note,
        history: [{ at: new Date().toISOString(), by, stage: 'new', note: 'Added from the social inbox' }]
      };
      let saved;
      try { saved = ((await sb('POST', 'admission_enquiries', row)) || [])[0]; }
      catch (er) { return res.status(400).json({ ok: false, error: /mobile/i.test(er.message) ? 'The enquiry list needs a mobile number — please type it.' : er.message }); }
      st.enq[k] = saved ? saved.id : 'added'; st.done[k] = new Date().toISOString();
      await I.writeState(sid, st);
      return res.status(200).json({ ok: true, id: st.enq[k] });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Server error.' });
  }
};
