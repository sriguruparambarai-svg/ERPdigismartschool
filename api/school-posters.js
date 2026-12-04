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
// Step C — Notices (holiday, PTM, sports day, exam, event, other)
//   notice_write { type, date, date_to?, time?, details } → { ok, text }  AI writes the Tamil / English words
//        (only from what the principal typed — dates and times are never made up; the poster prints them itself)
//   notice_art { type, variant } → { ok, url, max }   a picture for that kind of notice, made ONCE and shared
//        by all schools (at most 4 per type), saved in social-posts/notice-art/
//   notices {}  → { ok, rows }  this school's notices of the last 45 days (to show their status)
//   post { kind: 'notice', date, ... } → saved like the other posters (class "Notices")
//
// Step D — Admission campaign (2 posters a week in the admission season)
//   adm_get {}                     → { ok, settings, week, in_season, enquiry_url }
//   adm_save { settings }          → { ok, settings }   season months, year, classes, highlights ticked, own point, on/off
//   adm_prepare { again? }         → { ok, week }       this week's 2 posters: next 2 highlights in turn, AI words + shared picture
//   adm_update { id, text?, status?, row_id?, variant? } → { ok, item }
//   GET (Vercel scheduler, Monday morning) → makes the week's 2 posters for every school that switched the campaign on
//        and is in its season (schools already done this week are skipped)
//   post { kind: 'admission', week, item } → saved like the other posters (class "Admissions")
//   Files: social-posts/<school>/admission/settings.json and week-<Monday>.json · pictures: social-posts/admission-art/
//   The poster's QR code opens the school's enquiry form (src=facebook), so those enquiries count in 📊 Results.
//
// Step E — 🎬 Ready reels (Dec 2026): the week's birthday posters, an exam's toppers posters, and the School Website's
//   facility photos, each made into a short Reel in the browser (SD.highlights) — no AI cost.
//   reels { exam_id? } → { ok, week, saved:{ birthday, toppers, admission }, adm:{ year, classes, in_season }, scenes[], enquiry_url }
//   reel_url {}       → { ok, upload_url, public_url }   the browser sends the finished Reel straight to storage
//   post { kind: 'reel_birthday' | 'reel_toppers' | 'reel_admission', video, video_seconds, data_url (cover), exam_id? }
//     → saved "approved" with the video (one birthday reel and one admission reel a week, one toppers reel an exam)
//
// Same rules as Social Media Posts: has_social on, only the owner / full-access staff.
// Env: SUPABASE_SERVICE_KEY (already set) · ANTHROPIC_API_KEY (notice words) · OPENAI_API_KEY (notice pictures)

const crypto = require('crypto');

const SUPABASE_URL = 'https://nkfxrbumhjztmdyepygt.supabase.co';
const BUCKET = 'social-posts';
const MAX_POSTER_BYTES = 900 * 1024;
const MAX_REEL_BYTES = 60 * 1024 * 1024;   // a 60-second Reel is ~20 MB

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
// ── Step C: notices ──
const NOTICE = {
  holiday: { en: 'Holiday Notice', art: ['A peaceful Indian school building with its gate closed for a holiday, marigold garlands on the gate, bright blue sky and green trees, warm morning sunlight.',
    'A cheerful holiday scene: Indian children flying kites in an open green field near their village homes, bright sunny day, seen from a distance.'] },
  ptm: { en: 'Parent–Teacher Meeting', art: ['A bright, welcoming Indian classroom set up for a parent–teacher meeting: a teacher\'s table with report files, chairs arranged for parents, flowers, soft daylight. No people.',
    'An Indian mother and father sitting with a smiling teacher at a classroom table looking at a child\'s notebook, warm friendly mood, seen from the side.'] },
  sports: { en: 'Sports Day', art: ['An Indian school sports ground on sports day: a running track with lanes, colourful bunting flags, a small victory podium, bright sunny sky. Children seen only far away.',
    'Indian school children in sports uniform running a relay race on a school ground, cheerful and energetic, seen from a distance, bright daylight.'] },
  exam: { en: 'Exam Notice', art: ['A neat student desk prepared for exams: question paper and answer sheet (blank), pencils, a ruler, an eraser and a small clock, soft focused morning light.',
    'A calm, orderly Indian classroom set for an examination: rows of clean desks with blank answer sheets, a wall clock, soft daylight. No people.'] },
  event: { en: 'School Event', art: ['A decorated Indian school stage for an annual day celebration: colourful curtains, marigold garlands, balloons, stage lights and a lamp on the side. No people, no letters.',
    'A festive Indian school courtyard decorated for a celebration: colourful paper decorations, balloons, flower rangoli, bright daylight.'] },
  other: { en: 'Notice', art: ['A clean, bright Indian school building with a notice board near the entrance, green trees, blue sky, warm sunlight.',
    'A neat school office desk with a bell, files, a pen stand and a small plant, soft daylight, welcoming mood.'] }
};
const NOTICE_ART_STYLE = 'A bright, warm, high-quality picture for a school notice poster in Tamil Nadu, India: clean composition, soft natural light, '
  + 'pleasant colours, family-friendly. Leave calm open space at the bottom. No text, no letters, no numbers, no signs with writing, no watermark, no border. Picture: ';
const NOTICE_ART_MAX = 4;
async function drawNoticeArt(prompt) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('AI pictures are not set up (OPENAI_API_KEY missing in Vercel).');
  for (const extra of [{ output_format: 'jpeg', output_compression: 86 }, {}]) {
    const r = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
      body: JSON.stringify(Object.assign({ model: process.env.FESTIVAL_IMAGE_MODEL || 'gpt-image-2', prompt, n: 1, size: '1024x1024', quality: 'medium' }, extra))
    });
    const raw = await r.text(); let d = null; try { d = JSON.parse(raw); } catch (e) {}
    if (r.ok && d && d.data && d.data[0] && d.data[0].b64_json) return { buf: Buffer.from(d.data[0].b64_json, 'base64'), jpeg: !!extra.output_format };
    const msg = (d && d.error && d.error.message) || raw.slice(0, 200);
    if (/output_format|output_compression|unknown parameter/i.test(msg)) continue;
    throw new Error('Picture maker error ' + r.status + ': ' + msg);
  }
  throw new Error('The picture maker is not available right now.');
}
async function publicExists(path) { try { return (await fetch(publicUrl(path) + '?t=' + Date.now(), { method: 'HEAD' })).ok; } catch (e) { return false; } }
const NOTICE_MODELS = Array.from(new Set([process.env.DAILY_EDITOR_MODEL || 'claude-opus-5-5', process.env.DAILY_TEXT_MODEL || 'claude-sonnet-5-5', 'claude-sonnet-4-5']));
async function writeNotice(schoolName, type, facts) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('AI writing is not set up (ANTHROPIC_API_KEY missing in Vercel).');
  const prompt = 'You write short, clear notice posters for parents of "' + schoolName + '", an Indian school in Tamil Nadu. '
    + 'Kind of notice: ' + NOTICE[type].en + '.\n'
    + 'What the principal wants to tell parents: "' + facts.details + '"\n'
    + 'Date(s): ' + facts.when + (facts.time ? ' · Time: ' + facts.time : '') + '\n\n'
    + 'Rules:\n- Use ONLY the facts given. Never invent dates, times, places, fees or names. Do not put the date or time in the title or lines — the poster prints them separately.\n'
    + '- Tamil: clear, correct, polite WRITTEN Tamil (எழுத்துத் தமிழ்) a parent understands at once; correct spelling and புணர்ச்சி; not word-by-word translation; avoid English words unless no common Tamil word exists.\n'
    + '- English: simple, warm and polite.\n- No emojis on the poster lines.\n\n'
    + 'Reply with ONE JSON object only, with: "title_en" (2–6 words), "title_ta" (the same in Tamil, 2–6 words), '
    + '"line_en" (one sentence, at most 16 words, the main message), "line_ta" (the same message in Tamil, at most 16 words), '
    + '"caption_en" (2–3 sentences for Facebook/Instagram, may include the date as given), "caption_ta" (the same in Tamil), "hashtags" (3–5 hashtags).';
  let last = '';
  for (const model of NOTICE_MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: 2500, messages: [{ role: 'user', content: prompt + (attempt ? '\nIMPORTANT: reply with valid JSON only, nothing else.' : '') }] })
      });
      const raw = await r.text();
      if (r.status === 404 || (r.status === 400 && /model/i.test(raw))) break;      // try the next model
      if (!r.ok) { last = 'AI could not write the notice right now (' + r.status + ').'; break; }
      try {
        const reply = (JSON.parse(raw).content || []).filter(b => b.type === 'text').map(b => b.text).join('');
        const t = JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1));
        return { title_en: str(t.title_en, 60), title_ta: str(t.title_ta, 80), line_en: str(t.line_en, 140), line_ta: str(t.line_ta, 180),
          caption_en: str(t.caption_en, 1200), caption_ta: str(t.caption_ta, 1600), hashtags: str(t.hashtags, 200) };
      } catch (e) { last = 'AI wrote something unreadable. Please press Make poster again.'; }
    }
  }
  throw new Error(last || 'AI could not write the notice right now.');
}
// ── Step D: admission campaign ──
const ADM = {
  ai_class:        { en: 'AI Smart Classroom', art: 'A modern, bright Indian classroom with a large smart screen showing a colourful science lesson, children in uniform watching happily, seen from behind.' },
  spoken_english:  { en: 'Spoken English', art: 'Confident Indian school children in uniform speaking on a small stage with a microphone, classmates clapping, bright cheerful classroom.' },
  hindi:           { en: 'Hindi from the early classes', art: 'A cheerful Indian classroom with a teacher pointing at simple colourful alphabet charts on the wall (no readable letters), children raising hands.' },
  activity:        { en: 'Activity-based learning', art: 'Indian kindergarten children in uniform doing a colourful hands-on activity with blocks, clay and pictures on a classroom table, joyful.' },
  teachers:        { en: 'Caring, trained teachers', art: 'A kind Indian woman teacher helping a small child read a picture book in a warm, bright classroom.' },
  parent_app:      { en: 'Parent app — daily updates', art: 'An Indian mother smiling at her phone at home while her child shows a school notebook, warm evening light (phone screen not readable).' },
  safe_van:        { en: 'Safe school van', art: 'A clean yellow school van parked at a neat Indian school gate in the morning, children in uniform walking in safely with a helper.' },
  foundation:      { en: 'Foundation for NEET / JEE', art: 'Indian middle-school students in uniform doing a science experiment with test tubes and a microscope in a bright school lab.' },
  sports:          { en: 'Sports & yoga', art: 'Indian school children in sports uniform doing yoga together on a green school ground in the morning sun.' },
  custom:          { en: 'Our special', art: 'A beautiful, welcoming Indian school building with a garden, children in uniform walking in happily, bright morning.' }
};
const ADM_DEFAULT = { enabled: false, from_month: 1, to_month: 5, year: '', classes: 'PreKG to Class 8', highlights: ['ai_class', 'spoken_english', 'activity', 'teachers'], custom: '', next: 0 };
function admClean(s) {
  s = Object.assign({}, ADM_DEFAULT, s || {});
  const m = v => Math.min(12, Math.max(1, parseInt(v, 10) || 1));
  const hl = (Array.isArray(s.highlights) ? s.highlights : []).filter(k => ADM[k] && k !== 'custom').slice(0, 9);
  return { enabled: s.enabled === true, from_month: m(s.from_month), to_month: m(s.to_month), year: str(s.year, 12), classes: str(s.classes, 60) || ADM_DEFAULT.classes,
    highlights: hl.length ? hl : ADM_DEFAULT.highlights.slice(), custom: str(s.custom, 80), next: Math.max(0, parseInt(s.next, 10) || 0) };
}
function inSeason(s, d) {
  const mo = (d || new Date(Date.now() + 330 * 60000)).getUTCMonth() + 1;
  return s.from_month <= s.to_month ? (mo >= s.from_month && mo <= s.to_month) : (mo >= s.from_month || mo <= s.to_month);
}
function weekKey() {
  const d = new Date(Date.now() + 330 * 60000), day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day); return d.toISOString().slice(0, 10);
}
function defaultYear() { const d = new Date(Date.now() + 330 * 60000), y = d.getUTCFullYear() + (d.getUTCMonth() >= 5 ? 1 : 0); return y + '–' + String(y + 1).slice(2); }
async function readJson(path, fallback) {
  try { const r = await fetch(publicUrl(path) + '?t=' + Date.now()); if (!r.ok) return fallback; return await r.json(); } catch (e) { return fallback; }
}
async function writeAdmission(schoolName, s, key) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('AI writing is not set up (ANTHROPIC_API_KEY missing in Vercel).');
  const point = key === 'custom' ? s.custom : ADM[key].en;
  const prompt = 'You write admission posters for "' + schoolName + '", an Indian school in Tamil Nadu (' + s.classes + '), for the ' + (s.year || defaultYear()) + ' admissions. '
    + 'This poster is about ONE strength of the school: "' + point + '".\n'
    + 'Write for parents choosing a school: warm, confident, honest — no exaggeration, no claims of being "the best" or "number 1", no ranks, results, fees, discounts or dates, never mention other schools.\n'
    + 'Tamil: clear, beautiful, correct WRITTEN Tamil (எழுத்துத் தமிழ்), correct spelling and புணர்ச்சி, not word-by-word translation, avoid English words unless no common Tamil word exists.\n'
    + 'Reply with ONE JSON object only: "hook_ta" (3–6 words, a short line that stops a parent scrolling), "hook_en" (the same in English, 3–7 words), '
    + '"points_ta" (exactly 3 short Tamil lines, 2–6 words each, about this strength), "points_en" (the same 3 in English), '
    + '"caption_en" (2–3 sentences for Facebook/Instagram ending with an invitation to enquire), "caption_ta" (the same in Tamil), "hashtags" (4–6 hashtags).';
  let last = '';
  for (const model of NOTICE_MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: 3000, messages: [{ role: 'user', content: prompt + (attempt ? '\nIMPORTANT: reply with valid JSON only, nothing else.' : '') }] })
      });
      const raw = await r.text();
      if (r.status === 404 || (r.status === 400 && /model/i.test(raw))) break;
      if (!r.ok) { last = 'AI could not write the poster right now (' + r.status + ').'; break; }
      try {
        const reply = (JSON.parse(raw).content || []).filter(b => b.type === 'text').map(b => b.text).join('');
        const t = JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1));
        const arr = (v, m) => (Array.isArray(v) ? v : []).map(x => str(x, m)).filter(Boolean).slice(0, 3);
        return { hook_ta: str(t.hook_ta, 70), hook_en: str(t.hook_en, 70), points_ta: arr(t.points_ta, 60), points_en: arr(t.points_en, 60),
          caption_en: str(t.caption_en, 1200), caption_ta: str(t.caption_ta, 1600), hashtags: str(t.hashtags, 200) };
      } catch (e) { last = 'AI wrote something unreadable. Please press Make again.'; }
    }
  }
  throw new Error(last || 'AI could not write the poster right now.');
}
async function admArt(key, v) {
  v = Math.min(4, Math.max(1, parseInt(v, 10) || 1));
  const path = 'admission-art/' + key + '-v' + v + '.jpg';
  if (await publicExists(path)) return publicUrl(path);
  const out = await drawNoticeArt(NOTICE_ART_STYLE + ADM[key].art + (v > 1 ? ' Use a fresh angle and different colours from other versions.' : ''));
  await storeFile(out.buf, path, 'image/jpeg');
  return publicUrl(path);
}
async function admPrepare(sid, schoolName, s) {
  const order = s.highlights.concat(s.custom ? ['custom'] : []);
  const items = [];
  for (let i = 0; i < 2; i++) {
    const key = order[(s.next + i) % order.length];
    const text = await writeAdmission(schoolName, s, key);
    items.push({ id: crypto.randomBytes(4).toString('hex'), key, name: key === 'custom' ? s.custom : ADM[key].en, text, url: '', variant: 1, status: 'ready', error: '' });
  }
  await Promise.all(items.map(async it => { try { it.url = await admArt(it.key, 1); } catch (e) { it.error = e.message; } }));
  s.next = (s.next + 2) % Math.max(1, order.length);
  await storeFile(Buffer.from(JSON.stringify(s)), sid + '/admission/settings.json', 'application/json');
  const week = { week: weekKey(), made_at: new Date().toISOString(), items };
  await storeFile(Buffer.from(JSON.stringify(week)), sid + '/admission/week-' + week.week + '.json', 'application/json');
  return week;
}
function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

module.exports = async (req, res) => {
  // ── Monday morning (Vercel scheduler): this week's admission posters for schools in their season ──
  if (req.method === 'GET') {
    const secret = process.env.CRON_SECRET || '';
    const auth = String(req.headers.authorization || '');
    if (!secret || (auth !== 'Bearer ' + secret && String((req.query || {}).key || '') !== secret)) return res.status(401).json({ ok: false, error: 'Not allowed.' });
    const out = { ok: true, week: weekKey(), schools: [] }, t0 = Date.now();
    try {
      const schools = (await sb('GET', 'schools?has_social=is.true&select=school_id,name&limit=300')) || [];
      for (const sc of schools) {
        if (Date.now() - t0 > 240000) { out.left = true; break; }
        const s = admClean(await readJson(sc.school_id + '/admission/settings.json', null));
        if (!s.enabled || !inSeason(s)) continue;
        if (await readJson(sc.school_id + '/admission/week-' + weekKey() + '.json', null)) continue;
        try { await admPrepare(sc.school_id, str(sc.name, 80) || 'our school', s); out.schools.push(sc.school_id + ': made'); }
        catch (e) { out.schools.push(sc.school_id + ': ' + e.message); }
      }
    } catch (e) { out.ok = false; out.error = e.message; }
    return res.status(200).json(out);
  }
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

    // ── Step C: notices ──
    if (action === 'notice_write') {
      const type = NOTICE[body.type] ? body.type : 'other';
      if (!isDate(body.date)) return res.status(400).json({ ok: false, error: 'Please choose the date.' });
      const details = str(body.details, 300);
      if (details.length < 3) return res.status(400).json({ ok: false, error: 'Please type what to tell parents.' });
      const fmt = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      const when = fmt(body.date) + (isDate(body.date_to) && body.date_to > body.date ? ' to ' + fmt(body.date_to) : '');
      const name = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=name&limit=1')) || [])[0];
      const text = await writeNotice(str(name && name.name, 80) || 'our school', type, { details, when, time: str(body.time, 20) });
      return res.status(200).json({ ok: true, text });
    }
    if (action === 'notice_art') {
      const type = NOTICE[body.type] ? body.type : 'other';
      const v = Math.min(NOTICE_ART_MAX, Math.max(1, parseInt(body.variant, 10) || 1));
      const path = 'notice-art/' + type + '-v' + v + '.jpg';
      if (await publicExists(path)) return res.status(200).json({ ok: true, url: publicUrl(path), variant: v, max: NOTICE_ART_MAX });
      const subjects = NOTICE[type].art;
      const variation = v > subjects.length ? ' Use a fresh angle and different colours from other versions.' : '';
      const out = await drawNoticeArt(NOTICE_ART_STYLE + subjects[(v - 1) % subjects.length] + variation);
      await storeFile(out.buf, path, 'image/jpeg');
      return res.status(200).json({ ok: true, url: publicUrl(path), variant: v, max: NOTICE_ART_MAX, made: true });
    }
    if (action === 'notices') {
      const since = new Date(Date.now() - 45 * 86400000).toISOString();
      const rows = (await sb('GET', 'social_posts?school_id=eq.' + enc(sid) + '&class_name=eq.Notices&status=neq.rejected&created_at=gte.' + enc(since)
        + '&select=id,title,note,status,scheduled_at,posted_at,created_at&order=created_at.desc&limit=30')) || [];
      return res.status(200).json({ ok: true, rows });
    }

    // ── Step D: admission campaign ──
    if (action === 'adm_get' || action === 'adm_save' || action === 'adm_prepare' || action === 'adm_update') {
      const setPath = sid + '/admission/settings.json', wkPath = sid + '/admission/week-' + weekKey() + '.json';
      let s = admClean(await readJson(setPath, null));
      if (!s.year) s.year = defaultYear();
      if (action === 'adm_save') {
        const n = admClean(Object.assign({}, body.settings || {}, { next: s.next }));
        if (!n.year) n.year = defaultYear();
        await storeFile(Buffer.from(JSON.stringify(n)), setPath, 'application/json');
        return res.status(200).json({ ok: true, settings: n, in_season: inSeason(n) });
      }
      if (action === 'adm_prepare') {
        const old = await readJson(wkPath, null);
        if (old && body.again !== true) return res.status(200).json({ ok: true, week: old });
        const name = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=name&limit=1')) || [])[0];
        return res.status(200).json({ ok: true, week: await admPrepare(sid, str(name && name.name, 80) || 'our school', s) });
      }
      if (action === 'adm_update') {
        const week = await readJson(wkPath, null);
        const it = week && (week.items || []).find(x => x.id === String(body.id || ''));
        if (!it) return res.status(404).json({ ok: false, error: 'That poster is no longer in this week\'s list. Please refresh.' });
        if (body.text && typeof body.text === 'object') {
          const t = body.text, arr = (v, m) => (Array.isArray(v) ? v : []).map(x => str(x, m)).filter(Boolean).slice(0, 3);
          it.text = Object.assign({}, it.text, { hook_ta: str(t.hook_ta, 70), hook_en: str(t.hook_en, 70), points_ta: arr(t.points_ta, 60), points_en: arr(t.points_en, 60) });
        }
        if (body.variant !== undefined) { const v = Math.min(4, Math.max(1, parseInt(body.variant, 10) || 1)); it.url = await admArt(it.key, v); it.variant = v; it.error = ''; }
        if (['ready', 'added', 'skipped'].indexOf(body.status) !== -1) it.status = body.status;
        if (/^[0-9a-f-]{36}$/i.test(String(body.row_id || ''))) it.row_id = String(body.row_id);
        await storeFile(Buffer.from(JSON.stringify(week)), wkPath, 'application/json');
        return res.status(200).json({ ok: true, item: it });
      }
      return res.status(200).json({ ok: true, settings: s, in_season: inSeason(s), week: await readJson(wkPath, null), this_week: weekKey(),
        options: Object.keys(ADM).filter(k => k !== 'custom').map(k => ({ key: k, name: ADM[k].en })),
        enquiry_url: 'https://erp.digismartschool.com/enquiry.html?s=' + enc(sid) + '&src=facebook' });
    }

    // ── Step E: 🎬 Ready reels ──
    if (action === 'reels') {
      const wk = weekKey();
      const notes = { birthday: 'reel:birthday:' + wk, admission: 'reel:admission:' + wk };
      let exam = null;
      if (body.exam_id) exam = ((await sb('GET', 'exams?id=eq.' + enc(body.exam_id) + '&school_id=eq.' + enc(sid) + '&select=id&limit=1')) || [])[0] || null;
      if (exam) notes.toppers = 'reel:toppers:' + exam.id;
      const list = Object.values(notes);
      const rows = (await sb('GET', 'social_posts?school_id=eq.' + enc(sid) + '&note=in.(' + list.map(n => '"' + n + '"').join(',') + ')'
        + '&status=neq.rejected&select=id,note,status,scheduled_at,posted_at,own_video,photos')) || [];
      const saved = {};
      Object.keys(notes).forEach(k => { saved[k] = rows.find(r => r.note === notes[k]) || null; });
      const as = admClean(await readJson(sid + '/admission/settings.json', null));
      if (!as.year) as.year = defaultYear();
      // Facility photos (with their names) and the other website photos, for the admission reel
      const site = ((await sb('GET', 'school_sites?school_id=eq.' + enc(sid) + '&select=photos,facilities&limit=1').catch(() => [])) || [])[0] || {};
      const base = SUPABASE_URL + '/storage/v1/object/public/' + BUCKET + '/' + sid + '/';
      const okU = u => typeof u === 'string' && u.startsWith(base) && !/\s|\.\.|["'<>]/.test(u);
      const scenes = [], seen = new Set();
      (Array.isArray(site.facilities) ? site.facilities : []).forEach(f => {
        if (f && okU(f.photo) && !seen.has(f.photo) && scenes.length < 10) { seen.add(f.photo); scenes.push({ url: f.photo, line: str(f.title, 40) }); }
      });
      (Array.isArray(site.photos) ? site.photos : []).forEach(u => {
        if (okU(u) && !seen.has(u) && scenes.length < 10) { seen.add(u); scenes.push({ url: u, line: '' }); }
      });
      return res.status(200).json({ ok: true, week: wk, saved, adm: { year: as.year, classes: as.classes, in_season: inSeason(as) }, scenes,
        enquiry_url: 'https://erp.digismartschool.com/enquiry.html?s=' + enc(sid) + '&src=facebook' });
    }
    if (action === 'reel_url') {
      const path = sid + '/' + new Date().toISOString().slice(0, 7) + '/clip-' + crypto.randomUUID() + '.mp4';
      const key = getServiceKey();
      const r = await fetch(SUPABASE_URL + '/storage/v1/object/upload/sign/' + BUCKET + '/' + path, {
        method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: '{}'
      });
      const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch (e) {}
      const signed = d && (d.url || d.signedURL);
      if (!r.ok || !signed) return res.status(500).json({ ok: false, error: 'Could not prepare the reel upload: ' + t.slice(0, 160) });
      return res.status(200).json({ ok: true, upload_url: SUPABASE_URL + '/storage/v1' + signed, public_url: publicUrl(path) });
    }

    // ── A finished poster → "Ready to Post" ──
    if (action === 'post') {
      const kind = String(body.kind || '');
      if (['birthday', 'toppers', 'notice', 'admission', 'testimonial', 'reel_birthday', 'reel_toppers', 'reel_admission'].indexOf(kind) === -1) return res.status(400).json({ ok: false, error: 'Unknown poster type.' });
      let note, className;
      let reel = null;                              // 🎬 Ready reels: the uploaded video
      if (kind.startsWith('reel_')) {
        const vp = String(body.video || '').startsWith(publicUrl('')) ? String(body.video).slice(publicUrl('').length) : '';
        if (!vp || !vp.startsWith(sid + '/') || !/^[a-zA-Z0-9_-]+\/\d{4}-\d{2}\/clip-[a-zA-Z0-9-]+\.mp4$/.test(vp)) return res.status(400).json({ ok: false, error: 'That reel is not from this school.' });
        const h = await fetch(publicUrl(vp), { method: 'HEAD' }).catch(() => null);
        if (!h || !h.ok) return res.status(400).json({ ok: false, error: 'The reel did not finish uploading. Please try again.' });
        const size = Number(h.headers.get('content-length') || 0);
        if (size > MAX_REEL_BYTES) return res.status(400).json({ ok: false, error: 'That reel is too big.' });
        const secs = Number(body.video_seconds);
        if (!(secs > 0 && secs <= 61)) return res.status(400).json({ ok: false, error: 'A reel can be at most 60 seconds.' });
        reel = { url: publicUrl(vp), secs: Math.round(secs * 10) / 10 };
      }
      if (kind === 'reel_birthday') { note = 'reel:birthday:' + weekKey(); className = 'Birthday Wishes'; }
      else if (kind === 'reel_admission') { note = 'reel:admission:' + weekKey(); className = 'Admissions'; }
      else if (kind === 'reel_toppers') {
        const ex = ((await sb('GET', 'exams?id=eq.' + enc(body.exam_id) + '&school_id=eq.' + enc(sid) + '&select=id&limit=1')) || [])[0];
        if (!ex) return res.status(400).json({ ok: false, error: 'Exam not found.' });
        note = 'reel:toppers:' + ex.id; className = 'Toppers';
      } else
      if (kind === 'birthday') {
        if (!isDate(body.date)) return res.status(400).json({ ok: false, error: 'Invalid date.' });
        const part = Math.min(9, Math.max(1, parseInt(body.part, 10) || 1));
        note = 'birthday:' + body.date + (part > 1 ? '#' + part : ''); className = 'Birthday Wishes';
      } else if (kind === 'admission') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.week || '')) || !/^[0-9a-f]{8}$/.test(String(body.item || ''))) return res.status(400).json({ ok: false, error: 'Invalid poster.' });
        note = 'admission:' + body.week + ':' + body.item; className = 'Admissions';
      } else if (kind === 'testimonial') {          // Dec 2026 (Grow): a parent's approved words as a poster
        const tm = ((await sb('GET', 'testimonials?id=eq.' + enc(body.tid) + '&school_id=eq.' + enc(sid) + '&status=eq.approved&consent=is.true&select=id&limit=1').catch(() => [])) || [])[0];
        if (!tm) return res.status(400).json({ ok: false, error: 'Approve the parent\'s words first.' });
        note = 'testimonial:' + tm.id; className = 'Testimonials';
      } else if (kind === 'notice') {
        if (!isDate(body.date)) return res.status(400).json({ ok: false, error: 'Invalid date.' });
        note = 'notice:' + body.date + ':' + crypto.randomBytes(4).toString('hex'); className = 'Notices';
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
        title: str(body.title, 80) || (reel ? 'Reel' : kind === 'birthday' ? 'Birthday wishes' : kind === 'notice' ? 'Notice' : kind === 'admission' ? 'Admissions open' : kind === 'testimonial' ? 'What parents say' : 'Our toppers'),
        caption_en: str(body.caption_en, 1500), caption_ta: str(body.caption_ta, 2000), hashtags: tags,
        status: 'approved', created_by: by, checked_by: by, approved_by: by, approved_at: now
      };
      if (reel) { row.own_video = reel.url; row.video_seconds = reel.secs; }
      const saved = ((await sb('POST', 'social_posts', row)) || [])[0];
      return res.status(200).json({ ok: true, row: saved });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Server error.' });
  }
};
