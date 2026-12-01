// DigiSmart Grow (Dec 2026) — the school's own marketing agency.
// POST { token, action: 'whoami' }            → { ok, school, grow, erp, level }   (Grow login + menu)
// POST { token, action: 'desk' }              → numbers for the Grow home page ("Marketing desk")
// POST { token, action: 'students' }          → { ok, count, sample[] }            (Grow-only schools)
// POST { token, action: 'import_students', rows:[{name,class,section,dob}], replace } → { ok, added, updated, skipped }
//
// Switches on the schools table: has_social = Grow, has_erp = the ERP add-on (step-grow.sql).

const crypto = require('crypto');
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
// 'full' = owner / admin / staff with full Social Media access; 'upload' = staff who only send photos;
// 'enquiry' = front-office staff who only handle admission enquiries
function level(session) {
  if (!session || session.role === 'parent') return '';
  if (session.role !== 'staff') return 'full';
  const mods = (Array.isArray(session.mods) ? session.mods : []).map(String);
  const m = mods.find(x => x.split(':')[0] === 'social');
  if (!m) return mods.some(x => x.split(':')[0] === 'enquiry') ? 'enquiry' : '';   // front office: enquiries only
  return m.split(':')[1] === 'upload' ? 'upload' : 'full';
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
  if (!r.ok) throw new Error((data && data.message) || ('Database error ' + r.status));
  return data;
}
async function count(path) {
  const key = getServiceKey();
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + path + (path.includes('?') ? '&' : '?') + 'select=id&limit=1', {
    headers: { apikey: key, Authorization: 'Bearer ' + key, Prefer: 'count=exact', Range: '0-0' } });
  const m = String(r.headers.get('content-range') || '').match(/\/(\d+)$/);
  return m ? Number(m[1]) : 0;
}
function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function istDate(add) { return new Date(Date.now() + 5.5 * 3600000 + (add || 0) * 86400000).toISOString().slice(0, 10); }
function monthStartUTC() { const d = istDate(0); return new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, 1) - 330 * 60000).toISOString(); }
function prevMonthStartUTC() { const d = istDate(0); return new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 2, 1) - 330 * 60000).toISOString(); }

// Dates from Excel / typed text → YYYY-MM-DD
function toDate(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number' && v > 20000 && v < 80000) {           // Excel serial number
    const d = new Date(Math.round((v - 25569) * 86400000)); return d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);         // Indian order: day / month / year
  if (m) {
    let y = +m[3]; if (y < 100) y += y > 50 ? 1900 : 2000;
    const dd = +m[1], mm = +m[2];
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) return y + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
  }
  return null;
}
function validDob(d) {
  if (!d) return false;
  const t = Date.parse(d + 'T00:00:00Z'), y = +d.slice(0, 4), now = new Date().getUTCFullYear();
  return !isNaN(t) && y >= now - 25 && y <= now - 1 && new Date(t).toISOString().slice(0, 10) === d;
}

module.exports = async (req, res) => {
  if (!getServiceKey()) return res.status(500).json({ ok: false, error: 'Server key not configured.' });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); }
  catch (e) { return res.status(400).json({ ok: false, error: 'Invalid request.' }); }
  const session = verifySessionToken(body.token);
  if (!session) return res.status(401).json({ ok: false, error: 'Session expired. Please log in again.' });
  const sid = String(session.sid || '');
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(sid)) return res.status(401).json({ ok: false, error: 'Invalid session.' });
  const lv = level(session);
  if (!lv) return res.status(403).json({ ok: false, error: 'You do not have access to DigiSmart Grow.' });
  const enc = encodeURIComponent;
  const action = String(body.action || '');

  try {
    let sch;
    try { sch = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=school_id,name,has_social,has_erp&limit=1')) || [])[0]; }
    catch (e) { sch = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=school_id,name,has_social&limit=1')) || [])[0]; }
    if (!sch) return res.status(404).json({ ok: false, error: 'School not found.' });
    const grow = sch.has_social === true, erp = sch.has_erp !== false;

    if (action === 'whoami') {
      return res.status(200).json({ ok: true, school: str(sch.name, 120), grow, erp, level: lv });
    }
    if (!grow) return res.status(403).json({ ok: false, error: 'DigiSmart Grow is not switched on for this school. Please contact DigiSmart.' });
    if (lv !== 'full') return res.status(403).json({ ok: false, error: 'Only the owner / principal can see this.' });

    // ══════ The Marketing desk ══════
    if (action === 'desk') {
      const today = istDate(0), week = istDate(7), mStart = monthStartUTC(), pStart = prevMonthStartUTC();
      const nowIso = new Date().toISOString(), weekIso = new Date(Date.now() + 7 * 86400000).toISOString();
      const S = 'social_posts?school_id=eq.' + enc(sid);
      const safe = p => p.catch(() => null);
      const [posted, prevPosted, waiting, readyNoTime, coming, enq, enqPrev, callsDue, site, visits, settings, students] = await Promise.all([
        safe(sb('GET', S + '&status=eq.posted&posted_at=gte.' + enc(mStart) + '&select=stats&limit=500')),
        safe(count(S + '&status=eq.posted&posted_at=gte.' + enc(pStart) + '&posted_at=lt.' + enc(mStart))),
        safe(count(S + '&status=eq.draft')),
        safe(count(S + '&status=eq.approved&scheduled_at=is.null')),
        safe(sb('GET', S + '&status=eq.approved&scheduled_at=gte.' + enc(nowIso) + '&scheduled_at=lt.' + enc(weekIso)
          + '&select=id,title,class_name,scheduled_at&order=scheduled_at.asc&limit=20')),
        safe(sb('GET', 'admission_enquiries?school_id=eq.' + enc(sid) + '&created_at=gte.' + enc(mStart) + '&select=source,stage,created_at&limit=3000')),
        safe(count('admission_enquiries?school_id=eq.' + enc(sid) + '&created_at=gte.' + enc(pStart) + '&created_at=lt.' + enc(mStart))),
        safe(count('admission_enquiries?school_id=eq.' + enc(sid) + '&next_call=lte.' + today + '&stage=in.(new,called,visited,applied)')),
        safe(sb('GET', 'school_sites?school_id=eq.' + enc(sid) + '&select=published,domain,slug,about_en,facilities&limit=1')),
        safe(sb('GET', 'site_visits?school_id=eq.' + enc(sid) + '&day=gte.' + istDate(-29) + '&select=day,views&limit=40')),
        safe(sb('GET', 'social_settings?school_id=eq.' + enc(sid) + '&select=meta_page_id,meta_page_name,meta_ig_id&limit=1')),
        safe(count('students?school_id=eq.' + enc(sid) + '&status=eq.active'))
      ]);
      let reach = 0, hasReach = false;
      (posted || []).forEach(p => {
        const st = p.stats || {}, fb = st.fb || {}, ig = st.ig || {};
        if (fb.reach != null || ig.reach != null) { hasReach = true; reach += (fb.reach || 0) + (ig.reach || 0); }
      });
      const bySource = {};
      (enq || []).forEach(e => { bySource[e.source || 'other'] = (bySource[e.source || 'other'] || 0) + 1; });
      const s = (site || [])[0] || null, st = (settings || [])[0] || {};
      const v = visits || [];
      // Follow-up messages to send + school visits (step-grow-followup.sql; quietly skipped before it is run)
      let follow = null;
      try {
        const F = require('./_followup');
        const since = new Date(Date.now() - 120 * 86400000).toISOString();
        const rows = (await sb('GET', 'admission_enquiries?school_id=eq.' + enc(sid) + '&or=(' + enc('created_at.gte."' + since + '",visit_status.eq.booked,updated_at.gte."' + since + '"') + ')'
          + '&select=id,parent_name,child_name,class_wanted,mobile,stage,created_at,updated_at,visit_at,visit_status,msgs&limit=3000')) || [];
        const nowMs = Date.now();
        const booked = rows.filter(r => r.visit_status === 'booked' && r.visit_at);
        follow = { messages: F.suggestions(rows).length,
          visits_today: booked.filter(r => F.istOf(r.visit_at).slice(0, 10) === today).map(r => ({ parent: str(r.parent_name, 60), child: str(r.child_name, 60), label: F.niceVisit(r.visit_at) })),
          visits_week: booked.filter(r => Date.parse(r.visit_at) >= nowMs && Date.parse(r.visit_at) < nowMs + 7 * 86400000).length,
          to_check: booked.filter(r => Date.parse(r.visit_at) < nowMs - 3600000).length };
      } catch (e) {}
      // Reviews & parents' words (step-grow-reviews.sql; quietly skipped before it is run)
      let reviews = null;
      try {
        const g = ((await sb('GET', 'grow_settings?school_id=eq.' + enc(sid) + '&select=review_link&limit=1')) || [])[0] || {};
        const pending = await count('testimonials?school_id=eq.' + enc(sid) + '&status=eq.pending');
        const since3 = new Date(Date.now() - 3 * 86400000).toISOString();
        const happy = ((await sb('GET', 'social_posts?school_id=eq.' + enc(sid) + '&status=eq.posted&posted_at=gte.' + enc(since3)
          + '&or=(' + enc('class_name.eq.Toppers,title.ilike.*sports*,title.ilike.*annual*,title.ilike.*result*') + ')&select=title&limit=1')) || [])[0];
        reviews = { link: !!g.review_link, pending, happy: happy ? str(happy.title, 60) || 'a happy event' : '' };
        try {   // referrals to thank (step-grow-referrals.sql)
          const joined = (await sb('GET', 'admission_enquiries?school_id=eq.' + enc(sid) + '&ref_code=not.is.null&stage=eq.admitted&select=id,ref_code&limit=500')) || [];
          if (joined.length) {
            const codes = (await sb('GET', 'referral_codes?school_id=eq.' + enc(sid) + '&select=code,thanked&limit=5000')) || [];
            const th = {}; codes.forEach(c => { th[c.code] = (Array.isArray(c.thanked) ? c.thanked : []).map(String); });
            reviews.to_thank = joined.filter(j => (th[j.ref_code] || []).indexOf(String(j.id)) === -1).length;
          }
        } catch (e) {}
      } catch (e) {}
      // Birthdays in the coming week (for the birthday posters)
      let birthdays = 0;
      try {
        const rows = (await sb('GET', 'students?school_id=eq.' + enc(sid) + '&status=eq.active&dob=not.is.null&select=dob&limit=5000')) || [];
        const days = []; for (let i = 0; i < 7; i++) days.push(istDate(i).slice(5));
        birthdays = rows.filter(r => days.indexOf(String(r.dob).slice(5, 10)) !== -1).length;
      } catch (e) {}
      return res.status(200).json({ ok: true, school: str(sch.name, 120), erp, today,
        posts: { month: (posted || []).length, prev: prevPosted || 0, reach: hasReach ? reach : null, waiting: waiting || 0, ready_no_time: readyNoTime || 0,
          coming: (coming || []).map(p => ({ title: str(p.title || p.class_name, 80), at: p.scheduled_at })) },
        enquiries: { month: (enq || []).length, prev: enqPrev || 0, today: (enq || []).filter(e => istDate(0) === new Date(Date.parse(e.created_at) + 5.5 * 3600000).toISOString().slice(0, 10)).length,
          by_source: bySource, calls_due: callsDue || 0, admitted: (enq || []).filter(e => e.stage === 'admitted').length },
        website: s ? { published: !!s.published, address: s.domain || ('erp.digismartschool.com/school/' + (s.slug || sid)), has_about: !!s.about_en,
          facilities: Array.isArray(s.facilities) ? s.facilities.length : 0,
          visits_30: v.reduce((a, x) => a + (x.views || 0), 0), visits_today: (v.find(x => x.day === today) || {}).views || 0, counting: visits !== null } : null,
        social: { facebook: !!st.meta_page_id, page: str(st.meta_page_name, 80), instagram: !!st.meta_ig_id, google: false },
        students: students || 0, birthdays_week: birthdays, follow, reviews });
    }

    // ══════ Print designs: everything a pamphlet / flex / prospectus / standee needs ══════
    if (action === 'print_data') {
      const site = ((await sb('GET', 'school_sites?school_id=eq.' + enc(sid) + '&select=*&limit=1').catch(() => [])) || [])[0] || {};
      const full = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=name,phone,city,district,classes&limit=1')) || [])[0] || {};
      let logo = '';
      try { const u = (((await sb('GET', 'icard_settings?school_id=eq.' + enc(sid) + '&select=logo_url&limit=1')) || [])[0] || {}).logo_url; if (/^https:\/\/[^\s"'<>]+$/.test(u || '')) logo = u; } catch (e) {}
      const okPhoto = u => typeof u === 'string' && /^https:\/\/nkfxrbumhjztmdyepygt\.supabase\.co\/storage\/v1\/object\/public\/[^\s"'<>]+$/.test(u);
      const photos = (Array.isArray(site.photos) ? site.photos : []).filter(okPhoto).slice(0, 24);
      let posts = [];
      try { posts = ((await sb('GET', 'social_posts?school_id=eq.' + enc(sid) + '&status=eq.posted&photos_removed=is.false&class_name=neq.' + enc('Birthday Wishes')
        + '&select=photos,note&order=posted_at.desc&limit=40')) || []).filter(p => !/^birthday:/.test(p.note || '')).map(p => (p.photos || [])[0]).filter(okPhoto).slice(0, 30); } catch (e) {}
      let words = [];
      try { words = ((await sb('GET', 'testimonials?school_id=eq.' + enc(sid) + '&status=eq.approved&consent=is.true&select=parent_name,child_class,body&order=approved_at.desc&limit=4')) || [])
        .map(w => ({ name: str(w.parent_name, 80), cls: str(w.child_class, 40), text: String(w.body || '').slice(0, 400) })); } catch (e) {}
      const list = v => Array.isArray(v) ? v : [];
      const ERP = 'https://erp.digismartschool.com';
      const links = {}; ['pamphlet', 'flex', 'prospectus', 'standee'].forEach(k => { links[k] = ERP + '/enquiry.html?s=' + enc(sid) + '&src=' + k; });
      return res.status(200).json({ ok: true, school: { name: str(full.name, 120), logo, phone: str(site.phone || full.phone, 20), whatsapp: str(site.whatsapp, 20),
          address: str(site.address, 300) || [full.city, full.district].filter(Boolean).join(', '), email: str(site.email, 120), timings: str(site.timings, 80),
          board: str(site.board, 80), classes: str(site.classes || full.classes, 80), established: str(site.established, 20),
          website: site.published ? (site.domain || 'erp.digismartschool.com/school/' + (site.slug || sid)) : '',
          map: /^https:\/\/[^\s"'<>]+$/.test(site.map_url || '') ? site.map_url : '' },
        about_en: str(site.about_en, 1500), about_ta: str(site.about_ta, 2500), tagline: str(site.tagline, 120),
        highlights: list(site.highlights).map(h => str(h, 80)).filter(Boolean).slice(0, 8),
        vision: str(site.vision, 600), mission: str(site.mission, 600),
        principal: { name: str(site.principal_name, 80), role: str(site.principal_role, 40) || 'Principal', msg: str(site.principal_msg, 2000), photo: okPhoto(site.principal_photo) ? site.principal_photo : '' },
        facilities: list(site.facilities).map(f => ({ title: str(f && f.title, 80), text: str(f && f.text, 300), photo: f && okPhoto(f.photo) ? f.photo : '' })).filter(f => f.title).slice(0, 12),
        achievements: list(site.achievements).map(a => ({ title: str(a && a.title, 80), text: str(a && a.text, 300) })).filter(a => a.title).slice(0, 8),
        photos, post_photos: posts, words, links });
    }
    if (action === 'print_ai') {
      const f = body.facts || {};
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) return res.status(500).json({ ok: false, error: 'The AI key is not set.' });
      const facts = { school: str(sch.name, 120), curriculum: str(f.board, 80), classes: str(f.classes, 80), since: str(f.established, 20), town: str(f.town, 80),
        highlights: (Array.isArray(f.highlights) ? f.highlights : []).map(h => str(h, 80)).slice(0, 8), facilities: (Array.isArray(f.facilities) ? f.facilities : []).map(h => str(h, 80)).slice(0, 12),
        about: str(f.about, 800), design: ['pamphlet', 'flex', 'prospectus', 'standee'].indexOf(f.design) !== -1 ? f.design : 'pamphlet', year: str(f.year, 20) };
      const prompt = 'Write the words for a printed school admission ' + facts.design + ' for a school in a Tamil Nadu town. Facts (use only these; invent nothing — no ranks, results, numbers, awards or facilities that are not listed; no fees; never mention other schools; no "best school" claims):\n'
        + JSON.stringify(facts, null, 1) + '\nTamil must be simple, natural everyday Tamil a parent understands (not word-by-word, not old literary Tamil).\n'
        + 'Reply with JSON only: {"headline_en": under 7 words, "headline_ta": the same in Tamil, "sub_en": one line under 14 words, "sub_ta": the same in Tamil, '
        + '"points": 6 items of {"en": under 6 words, "ta": the same in Tamil} taken from the facts, "cta_en": under 6 words (e.g. Visit us today), "cta_ta": the same in Tamil}';
      for (const m of Array.from(new Set([process.env.DAILY_TEXT_MODEL || 'claude-sonnet-5-5', 'claude-sonnet-4-5']))) {
        const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({ model: m, max_tokens: 2000, messages: [{ role: 'user', content: prompt }] }) });
        const raw = await r.text();
        if (r.status === 404 || (r.status === 400 && /model/i.test(raw))) continue;
        if (!r.ok) return res.status(502).json({ ok: false, error: 'AI could not write right now. Please try again.' });
        try {
          const reply = (JSON.parse(raw).content || []).filter(b => b.type === 'text').map(b => b.text).join('');
          const d = JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1));
          return res.status(200).json({ ok: true, headline_en: str(d.headline_en, 60), headline_ta: str(d.headline_ta, 120), sub_en: str(d.sub_en, 120), sub_ta: str(d.sub_ta, 220),
            points: (Array.isArray(d.points) ? d.points : []).slice(0, 8).map(p => ({ en: str(p && p.en, 60), ta: str(p && p.ta, 120) })).filter(p => p.en),
            cta_en: str(d.cta_en, 50), cta_ta: str(d.cta_ta, 100) });
        } catch (e) { return res.status(502).json({ ok: false, error: 'AI wrote something unreadable. Please press Write again.' }); }
      }
      return res.status(502).json({ ok: false, error: 'AI is not available right now.' });
    }

    // ══════ Students (Grow-only schools — the ERP add-on keeps its own student list) ══════
    if (action === 'students') {
      const n = await count('students?school_id=eq.' + enc(sid) + '&status=eq.active');
      const withDob = await count('students?school_id=eq.' + enc(sid) + '&status=eq.active&dob=not.is.null');
      return res.status(200).json({ ok: true, erp, count: n, with_dob: withDob });
    }
    if (action === 'import_students') {
      if (erp) return res.status(400).json({ ok: false, error: 'Your school has the DigiSmart ERP — students come from the ERP automatically. Add or change them in the ERP.' });
      const rows = Array.isArray(body.rows) ? body.rows.slice(0, 5000) : [];
      if (!rows.length) return res.status(400).json({ ok: false, error: 'No students found in the file.' });
      const clean = [], skipped = [];
      const seen = new Set();
      rows.forEach((r, i) => {
        const name = str(r && r.name, 80).replace(/\s+/g, ' '), cl = str(r && r.class, 30), sec = str(r && r.section, 10);
        const dob = toDate(r && r.dob);
        if (!name || !cl) { skipped.push({ row: i + 2, why: 'name or class missing' }); return; }
        if (r && r.dob != null && r.dob !== '' && !validDob(dob)) { skipped.push({ row: i + 2, why: 'date of birth not clear' }); return; }
        const k = (name + '|' + cl + '|' + sec).toLowerCase();
        if (seen.has(k)) { skipped.push({ row: i + 2, why: 'listed twice' }); return; }
        seen.add(k);
        clean.push({ full_name: name, class: cl, section: sec, dob: validDob(dob) ? dob : null });
      });
      const existing = (await sb('GET', 'students?school_id=eq.' + enc(sid) + '&status=eq.active&select=id,full_name,class,section,dob&limit=5000')) || [];
      const byKey = {}; existing.forEach(e => { byKey[(String(e.full_name).trim() + '|' + String(e.class || '').trim() + '|' + String(e.section || '').trim()).toLowerCase()] = e; });
      const toAdd = [], toFix = [];
      clean.forEach(c => {
        const e = byKey[(c.full_name + '|' + c.class + '|' + c.section).toLowerCase()];
        if (!e) toAdd.push(Object.assign({ school_id: sid, status: 'active' }, c));
        else if (c.dob && c.dob !== e.dob) toFix.push({ id: e.id, dob: c.dob });
      });
      for (let i = 0; i < toAdd.length; i += 500) await sb('POST', 'students', toAdd.slice(i, i + 500), { Prefer: 'return=minimal' });
      for (const f of toFix) await sb('PATCH', 'students?id=eq.' + enc(f.id) + '&school_id=eq.' + enc(sid), { dob: f.dob }, { Prefer: 'return=minimal' });
      let removed = 0;
      if (body.replace === true) {          // children who left: mark them inactive (never deleted)
        const keep = new Set(clean.map(c => (c.full_name + '|' + c.class + '|' + c.section).toLowerCase()));
        const gone = existing.filter(e => !keep.has((String(e.full_name).trim() + '|' + String(e.class || '').trim() + '|' + String(e.section || '').trim()).toLowerCase()));
        for (const g of gone) await sb('PATCH', 'students?id=eq.' + enc(g.id) + '&school_id=eq.' + enc(sid), { status: 'left' }, { Prefer: 'return=minimal' });
        removed = gone.length;
      }
      return res.status(200).json({ ok: true, added: toAdd.length, updated: toFix.length, removed, skipped: skipped.slice(0, 50), skipped_count: skipped.length });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Server error.' });
  }
};
