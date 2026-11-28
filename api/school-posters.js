// DigiSmart ERP — School Posters API (part of Social Media Posts, Nov 2026)
// Ready-made posters for the school page, drawn in the browser (js/school-posters.js) with the
// school logo and name, then saved into "Ready to Post" and put on the schedule.
//
// Step A — Birthdays
//   birthdays { days? }  → { ok, today, days: [{ date, students: [...], posts: [...] }] }
//        the next `days` days (default 7, at most 31), India date. Each student: id, name, class,
//        section, photo (I-card photo address, may not exist), no_photo (on the "No photos" list).
//        posts = this day's birthday posters already saved ({ id, part, status, scheduled_at, posted_at }).
//        A 29 February birthday is wished on 28 February in other years.
//   post { kind: 'birthday', date, part, data_url, title, caption_en, caption_ta, hashtags }
//        → { ok, row }  finished poster into "Ready to Post" (approved). A poster already saved for the
//        same day and part is returned instead of making a second one.
//
// Step B — Toppers (results published to parents only)
//   exams {}            → { ok, exams: [{ id, name, end_date, classes }] }  the last 15 published exams
//   toppers { exam_id } → { ok, exam, classes: [{ class, toppers: [...], posts: [...] }] }
//        Rank = the report card rule: by total marks in the whole class (all sections); only students
//        present and passed in every subject are ranked; equal totals share a rank. Ranks 1–3 are listed
//        (more than 3 names when there are ties). Each topper: id, name, section, rank, pct, photo, no_photo.
//   post { kind: 'toppers', exam_id, class, ... } → saved like a birthday poster (one per exam and class)
//
// Same rules as Social Media Posts: has_social on, only the owner / full-access staff.
// Env: SUPABASE_SERVICE_KEY (already set)

const crypto = require('crypto');

const SUPABASE_URL = 'https://nkfxrbumhjztmdyepygt.supabase.co';
const BUCKET = 'social-posts';
const MAX_POSTER_BYTES = 900 * 1024;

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
// Same as Social Media Posts: 'full' = owner / principal / admin
function accessLevel(session) {
  if (!session || session.role === 'parent') return null;
  if (session.role !== 'staff') return 'full';
  const mods = Array.isArray(session.mods) ? session.mods : [];
  for (const m of mods) {
    const p = String(m).split(':');
    if (p[0] === 'social') return p[1] === 'upload' ? 'upload' : 'full';
  }
  return null;
}
async function sb(method, path, body) {
  const key = getServiceKey();
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
    method,
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) throw new Error((data && data.message) || ('Database error ' + r.status));
  return data;
}
async function storeFile(buf, path, type) {
  const key = getServiceKey();
  const r = await fetch(SUPABASE_URL + '/storage/v1/object/' + BUCKET + '/' + path, {
    method: 'POST',
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': type, 'x-upsert': 'true' },
    body: buf
  });
  if (!r.ok) throw new Error('Could not save the poster: ' + (await r.text()).slice(0, 200));
}
function publicUrl(path) { return SUPABASE_URL + '/storage/v1/object/public/' + BUCKET + '/' + path; }
function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function isSchool(v) { return /^[a-zA-Z0-9_-]{2,64}$/.test(String(v || '')); }
function isDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')); }
function istDate(addDays) { return new Date(Date.now() + 330 * 60000 + (addDays || 0) * 86400000).toISOString().slice(0, 10); }
function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  if (!getServiceKey()) return res.status(500).json({ ok: false, error: 'Server key not configured.' });
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); }
  catch (e) { return res.status(400).json({ ok: false, error: 'Invalid request.' }); }
  const action = String(body.action || '');
  const enc = encodeURIComponent;

  try {
    const session = verifySessionToken(body.token);
    if (!session) return res.status(401).json({ ok: false, error: 'Session expired. Please log in again.' });
    if (accessLevel(session) !== 'full') return res.status(403).json({ ok: false, error: 'Only the principal / admin can make school posters.' });
    const sid = String(session.sid || '');
    if (!isSchool(sid)) return res.status(401).json({ ok: false, error: 'Invalid session. Please log in again.' });
    const sch = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=school_id,has_social&limit=1')) || [])[0];
    if (!sch || sch.has_social !== true) return res.status(403).json({ ok: false, error: 'Social Media Posts is not switched on for this school. Please contact DigiSmart.' });

    // ── Step A: birthdays in the coming days ──
    if (action === 'birthdays') {
      const n = Math.min(31, Math.max(1, parseInt(body.days, 10) || 7));
      const dates = []; for (let i = 0; i < n; i++) dates.push(istDate(i));
      const byMd = {};          // 'MM-DD' → date in the window
      dates.forEach(d => { byMd[d.slice(5)] = d; });
      const students = (await sb('GET', 'students?school_id=eq.' + enc(sid) + '&status=eq.active&dob=not.is.null'
        + '&select=id,full_name,class,section,dob&order=class.asc,full_name.asc&limit=5000')) || [];
      const settings = ((await sb('GET', 'social_settings?school_id=eq.' + enc(sid) + '&select=no_photo_ids&limit=1')) || [])[0] || {};
      const noPhoto = new Set(Array.isArray(settings.no_photo_ids) ? settings.no_photo_ids : []);
      const photoBase = SUPABASE_URL + '/storage/v1/object/public/icard-photos/' + sid + '/students/';
      const days = {}; dates.forEach(d => { days[d] = []; });
      for (const s of students) {
        let md = String(s.dob).slice(5, 10);
        if (!/^\d{2}-\d{2}$/.test(md)) continue;
        let day = byMd[md];
        if (!day && md === '02-29') { const d = byMd['02-28']; if (d && !isLeap(Number(d.slice(0, 4)))) day = d; }
        if (!day) continue;
        days[day].push({ id: s.id, name: str(s.full_name, 60), class: str(s.class, 30), section: str(s.section, 10),
          photo: photoBase + s.id + '.jpg', no_photo: noPhoto.has(s.id) });
      }
      const since = new Date(Date.now() - 40 * 86400000).toISOString();
      const saved = (await sb('GET', 'social_posts?school_id=eq.' + enc(sid) + '&class_name=eq.' + enc('Birthday Wishes')
        + '&status=neq.rejected&created_at=gte.' + enc(since) + '&select=id,note,status,scheduled_at,posted_at&limit=300&note=like.' + enc('birthday:*'))) || [];
      const out = dates.map(d => ({
        date: d, students: days[d],
        posts: saved.filter(p => String(p.note || '').split('#')[0] === 'birthday:' + d)
          .map(p => ({ id: p.id, part: Number(String(p.note).split('#')[1] || 1), status: p.status, scheduled_at: p.scheduled_at, posted_at: p.posted_at }))
      }));
      return res.status(200).json({ ok: true, today: dates[0], days: out });
    }

    // ── Step B: published exams, and each class's toppers ──
    if (action === 'exams') {
      const exams = (await sb('GET', 'exams?school_id=eq.' + enc(sid) + '&published_to_parents=is.true'
        + '&select=id,name,end_date,start_date,classes&order=end_date.desc.nullslast&limit=15')) || [];
      return res.status(200).json({ ok: true, exams: exams.map(e => ({ id: e.id, name: str(e.name, 80), end_date: e.end_date || e.start_date || '', classes: Array.isArray(e.classes) ? e.classes : [] })) });
    }
    if (action === 'toppers') {
      const exam = ((await sb('GET', 'exams?id=eq.' + enc(body.exam_id) + '&school_id=eq.' + enc(sid)
        + '&select=id,name,classes,published_to_parents&limit=1')) || [])[0];
      if (!exam) return res.status(404).json({ ok: false, error: 'Exam not found.' });
      if (!exam.published_to_parents) return res.status(400).json({ ok: false, error: 'Publish this exam\'s results to parents first.' });
      const marks = (await sb('GET', 'exam_marks?exam_id=eq.' + enc(exam.id)
        + '&select=student_id,class,marks_obtained,max_marks,is_pass,is_absent&limit=50000')) || [];
      const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
      const byClass = {};
      for (const m of marks) {
        const cl = String(m.class || ''), k = String(m.student_id);
        const C = byClass[cl] = byClass[cl] || {};
        const s = C[k] = C[k] || { total: 0, max: 0, bad: false };
        s.total += m.is_absent ? 0 : num(m.marks_obtained); s.max += num(m.max_marks);
        if (m.is_absent || m.is_pass === false) s.bad = true;
      }
      const tops = {}, ids = [];
      Object.keys(byClass).forEach(cl => {
        const ranked = Object.keys(byClass[cl]).filter(k => !byClass[cl][k].bad).map(k => Object.assign({ id: k }, byClass[cl][k]));
        ranked.forEach(r => { r.rank = ranked.filter(o => o.total > r.total + 1e-9).length + 1; r.pct = r.max > 0 ? Math.round(r.total * 1000 / r.max) / 10 : 0; });
        tops[cl] = ranked.filter(r => r.rank <= 3).sort((a, b) => a.rank - b.rank || b.total - a.total).slice(0, 6);
        tops[cl].forEach(r => ids.push(r.id));
      });
      const studs = ids.length ? ((await sb('GET', 'students?school_id=eq.' + enc(sid) + '&id=in.(' + ids.map(enc).join(',') + ')&select=id,full_name,section&limit=500')) || []) : [];
      const sById = {}; studs.forEach(s => { sById[String(s.id)] = s; });
      const settings = ((await sb('GET', 'social_settings?school_id=eq.' + enc(sid) + '&select=no_photo_ids&limit=1')) || [])[0] || {};
      const noPhoto = new Set(Array.isArray(settings.no_photo_ids) ? settings.no_photo_ids.map(String) : []);
      const photoBase = SUPABASE_URL + '/storage/v1/object/public/icard-photos/' + sid + '/students/';
      const saved = (await sb('GET', 'social_posts?school_id=eq.' + enc(sid) + '&status=neq.rejected&note=like.' + enc('toppers:' + exam.id + ':*')
        + '&select=id,note,status,scheduled_at,posted_at&limit=100')) || [];
      const order = (Array.isArray(exam.classes) && exam.classes.length ? exam.classes : Object.keys(byClass)).filter(cl => tops[cl] && tops[cl].length);
      Object.keys(tops).forEach(cl => { if (order.indexOf(cl) === -1 && tops[cl].length) order.push(cl); });
      const classes = order.map(cl => ({
        class: cl,
        toppers: tops[cl].filter(r => sById[r.id]).map(r => ({ id: r.id, name: str(sById[r.id].full_name, 60), section: str(sById[r.id].section, 10),
          rank: r.rank, pct: r.pct, photo: photoBase + r.id + '.jpg', no_photo: noPhoto.has(String(r.id)) })),
        posts: saved.filter(p => p.note === 'toppers:' + exam.id + ':' + cl).map(p => ({ id: p.id, status: p.status, scheduled_at: p.scheduled_at, posted_at: p.posted_at }))
      }));
      return res.status(200).json({ ok: true, exam: { id: exam.id, name: str(exam.name, 80) }, classes });
    }

    // ── A finished poster → "Ready to Post" ──
    if (action === 'post') {
      const kind = String(body.kind || '');
      if (kind !== 'birthday' && kind !== 'toppers') return res.status(400).json({ ok: false, error: 'Unknown poster type.' });
      let note, className;
      if (kind === 'birthday') {
        if (!isDate(body.date)) return res.status(400).json({ ok: false, error: 'Invalid date.' });
        const part = Math.min(9, Math.max(1, parseInt(body.part, 10) || 1));
        note = 'birthday:' + body.date + (part > 1 ? '#' + part : ''); className = 'Birthday Wishes';
      } else {
        const ex = ((await sb('GET', 'exams?id=eq.' + enc(body.exam_id) + '&school_id=eq.' + enc(sid) + '&select=id&limit=1')) || [])[0];
        if (!ex || !str(body.class, 30)) return res.status(400).json({ ok: false, error: 'Exam or class not found.' });
        note = 'toppers:' + ex.id + ':' + str(body.class, 30); className = 'Toppers';
      }
      const old = ((await sb('GET', 'social_posts?school_id=eq.' + enc(sid) + '&note=eq.' + enc(note) + '&status=neq.rejected&select=*&limit=1')) || [])[0];
      if (old) return res.status(200).json({ ok: true, row: old, existed: true });
      const m = String(body.data_url || '').match(/^data:image\/(jpeg|jpg);base64,(.+)$/);
      if (!m) return res.status(400).json({ ok: false, error: 'The poster picture is missing.' });
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > MAX_POSTER_BYTES) return res.status(400).json({ ok: false, error: 'The poster is too large.' });
      const path = sid + '/' + new Date().toISOString().slice(0, 7) + '/' + crypto.randomUUID() + '.jpg';
      await storeFile(buf, path, 'image/jpeg');
      const by = str(body.by, 60) || 'Office', now = new Date().toISOString();
      const tags = str(body.hashtags, 400).split(/\s+/).filter(Boolean).map(t => t.startsWith('#') ? t : '#' + t).slice(0, 10).join(' ');
      const row = {
        school_id: sid, class_name: className, note, photos: [publicUrl(path)],
        title: str(body.title, 80) || (kind === 'birthday' ? 'Birthday wishes' : 'Our toppers'),
        caption_en: str(body.caption_en, 1500), caption_ta: str(body.caption_ta, 2000), hashtags: tags,
        status: 'approved', created_by: by, checked_by: by, approved_by: by, approved_at: now
      };
      const saved = ((await sb('POST', 'social_posts', row)) || [])[0];
      return res.status(200).json({ ok: true, row: saved });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Server error.' });
  }
};
