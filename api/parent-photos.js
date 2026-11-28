// DigiSmart ERP — Photos from parents (Nov 2026)
// Parents add their child's photo in the parent app (api/parent-data.js: photo_status / photo_upload /
// photo_optout). The photo waits here until the office checks it in the I-Card page.
//
// Staff (owner, or staff with the I-Card module):
//   POST { token, action: 'list' }                 → { ok, rows: [{ id, student_id, name, class, section, url, consent, created_at }] }
//   POST { token, action: 'approve', id }          → the photo becomes the child's I-card photo — ONLY if the child has
//                                                     no I-card photo yet (the school's own photos are never overwritten)
//   POST { token, action: 'reject', id, note? }    → not used; the parent can send another
// Scheduler (morning job, CRON_SECRET):
//   GET /api/parent-photos?job=remind              → parents whose child's birthday is 7 days away and who have no photo
//                                                     yet get one phone reminder (schools with Social Media Posts only)
// Table: parent_photos (step-parent-photos.sql). Bucket: icard-photos (public).

const crypto = require('crypto');
const SUPABASE_URL = 'https://nkfxrbumhjztmdyepygt.supabase.co';
const BUCKET = 'icard-photos';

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
const enc = encodeURIComponent;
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
// Storage accepts the newer "sb_secret_..." keys only in the apikey header (same as api/icard-photo.js)
function storageHeaders(mime, upsert) {
  const key = getServiceKey();
  const h = { apikey: key, 'x-upsert': upsert ? 'true' : 'false' };
  if (mime) h['Content-Type'] = mime;
  if (key.indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + key;
  return h;
}
function publicUrl(path) { return SUPABASE_URL + '/storage/v1/object/public/' + BUCKET + '/' + path; }
async function exists(path) { try { const r = await fetch(publicUrl(path) + '?t=' + Date.now(), { method: 'HEAD' }); return r.ok; } catch (e) { return false; } }
async function removeFile(path) {
  try { await fetch(SUPABASE_URL + '/storage/v1/object/' + BUCKET, { method: 'DELETE', headers: Object.assign(storageHeaders('application/json'), {}), body: JSON.stringify({ prefixes: [path] }) }); } catch (e) {}
}
function istDate(addDays) { return new Date(Date.now() + 330 * 60000 + (addDays || 0) * 86400000).toISOString().slice(0, 10); }

module.exports = async (req, res) => {
  if (!getServiceKey()) return res.status(500).json({ ok: false, error: 'Server key not configured.' });

  // ── Morning reminder: birthday in 7 days, no photo yet ──
  if (req.method === 'GET') {
    const secret = process.env.CRON_SECRET || '';
    const auth = String(req.headers.authorization || '');
    if (!secret || (auth !== 'Bearer ' + secret && String((req.query || {}).key || '') !== secret)) return res.status(401).json({ ok: false, error: 'Not allowed.' });
    const out = { ok: true, ran_at: new Date().toISOString(), reminded: 0, checked: 0 };
    try {
      const P = require('./_push');
      const target = istDate(7), md = target.slice(5);
      const schools = (await sb('GET', 'schools?has_social=is.true&select=school_id&limit=300')) || [];
      for (const sc of schools) {
        const sid = sc.school_id;
        let kids = (await sb('GET', 'students?school_id=eq.' + enc(sid) + '&status=eq.active&dob=not.is.null&select=id,full_name,dob&limit=5000')) || [];
        kids = kids.filter(k => String(k.dob).slice(5, 10) === md);
        if (!kids.length) continue;
        const st = ((await sb('GET', 'social_settings?school_id=eq.' + enc(sid) + '&select=no_photo_ids&limit=1')) || [])[0] || {};
        const off = new Set((st.no_photo_ids || []).map(String));
        const pend = new Set(((await sb('GET', 'parent_photos?school_id=eq.' + enc(sid) + '&status=eq.pending&select=student_id&limit=2000').catch(() => [])) || []).map(r => String(r.student_id)));
        const need = [];
        for (const k of kids) {
          out.checked++;
          if (off.has(String(k.id)) || pend.has(String(k.id))) continue;
          if (await exists(sid + '/students/' + k.id + '.jpg')) continue;
          need.push(k);
        }
        if (!need.length || !P.pushReady()) continue;
        const subs = await P.subsForStudents(need.map(k => k.id));
        const byId = {}; need.forEach(k => { byId[String(k.id)] = k; });
        if (subs.length) {
          await P.sendToSubs(subs, s => {
            const k = byId[String(s.student_id)] || {};
            const first = String(k.full_name || 'your child').trim().split(/\s+/)[0];
            return { title: '📸 Add ' + first + '\'s photo', body: first + '\'s birthday is next week! Add a recent photo in the parent app so it shows on the school\'s birthday poster.',
              tag: 'photo-remind-' + k.id, url: '/parent/dashboard.html' };
          }, false);
          out.reminded += subs.length;
        }
      }
    } catch (e) { out.ok = false; out.error = e.message; }
    return res.status(200).json(out);
  }

  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); }
  catch (e) { return res.status(400).json({ ok: false, error: 'Invalid request.' }); }
  const session = verifySessionToken(body.token);
  if (!session || session.role === 'parent') return res.status(401).json({ ok: false, error: 'Session expired. Please log in again.' });
  const isOwner = session.role === 'owner';
  const hasIcard = Array.isArray(session.mods) && session.mods.some(m => String(m).split(':')[0] === 'icard');
  if (!isOwner && !hasIcard) return res.status(403).json({ ok: false, error: 'You do not have permission for I-Cards.' });
  const sid = String(session.sid || '');
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(sid)) return res.status(401).json({ ok: false, error: 'Invalid session. Please log in again.' });
  const action = String(body.action || '');
  const by = String(body.by || 'Office').slice(0, 60);

  try {
    if (action === 'list') {
      let rows;
      try { rows = (await sb('GET', 'parent_photos?school_id=eq.' + enc(sid) + '&status=eq.pending&select=*&order=created_at.asc&limit=200')) || []; }
      catch (e) { if (/parent_photos/.test(e.message)) return res.status(200).json({ ok: true, rows: [], not_setup: true }); throw e; }
      const ids = rows.map(r => r.student_id);
      const studs = ids.length ? ((await sb('GET', 'students?school_id=eq.' + enc(sid) + '&id=in.(' + ids.map(enc).join(',') + ')&select=id,full_name,class,section&limit=500')) || []) : [];
      const s = {}; studs.forEach(x => { s[String(x.id)] = x; });
      const list = await Promise.all(rows.filter(r => s[String(r.student_id)]).map(async r => ({
        id: r.id, student_id: r.student_id, name: s[String(r.student_id)].full_name, class: s[String(r.student_id)].class, section: s[String(r.student_id)].section || '',
        url: publicUrl(r.path), consent: !!r.consent, created_at: r.created_at,
        has_icard: await exists(sid + '/students/' + r.student_id + '.jpg') })));
      return res.status(200).json({ ok: true, rows: list });
    }

    if (action === 'approve' || action === 'reject') {
      const row = ((await sb('GET', 'parent_photos?id=eq.' + enc(body.id) + '&school_id=eq.' + enc(sid) + '&status=eq.pending&select=*&limit=1')) || [])[0];
      if (!row) return res.status(404).json({ ok: false, error: 'This photo was already checked. Please refresh.' });
      const now = new Date().toISOString();
      if (action === 'reject') {
        await sb('PATCH', 'parent_photos?id=eq.' + enc(row.id), { status: 'rejected', decided_at: now, decided_by: by, note: String(body.note || '').slice(0, 200) || null });
        await removeFile(row.path);
        return res.status(200).json({ ok: true, done: 'rejected' });
      }
      // Copy into the I-card photo place — never over an existing I-card photo (x-upsert: false)
      const dest = sid + '/students/' + row.student_id + '.jpg';
      let kept = false;
      if (await exists(dest)) kept = true;
      else {
        const img = await fetch(publicUrl(row.path) + '?t=' + Date.now());
        if (!img.ok) return res.status(400).json({ ok: false, error: 'The photo could not be read. Ask the parent to send it again.' });
        const buf = Buffer.from(await img.arrayBuffer());
        const up = await fetch(SUPABASE_URL + '/storage/v1/object/' + BUCKET + '/' + dest, { method: 'POST', headers: storageHeaders('image/jpeg', false), body: buf });
        if (!up.ok) { const t = await up.text(); if (/exist|duplicate|409/i.test(t + up.status)) kept = true; else return res.status(500).json({ ok: false, error: 'Could not save the photo: ' + t.slice(0, 150) }); }
      }
      await sb('PATCH', 'parent_photos?id=eq.' + enc(row.id), { status: 'approved', decided_at: now, decided_by: by, note: kept ? 'School I-card photo kept' : null });
      if (!kept) await removeFile(row.path);
      return res.status(200).json({ ok: true, done: kept ? 'kept' : 'approved' });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Server error.' });
  }
};
