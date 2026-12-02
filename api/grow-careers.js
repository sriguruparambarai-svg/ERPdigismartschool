// DigiSmart Grow — 👩‍🏫 Careers (Dec 2026)
// The school lists its vacancies; the school website gets a "Join our team" page (/careers) where teachers apply.
// Applications land here, in Grow. Résumés go to the PRIVATE "job-resumes" storage folder and open only
// through a short-lived link made for the school.
//
// APPLICANTS (no login) — the /careers page of the school website
//   POST { action: 'resume_url', s, ext }                    → { ok, upload_url, path, content_type }
//   POST { action: 'apply', s, entry:{ opening, name, mobile, email, qualification, experience, subjects, message, resume_path }, website } → { ok }
//
// SCHOOL (owner / principal, or staff with full Social Media access)
//   POST { token, action: 'get' }                            → { ok, careers, apps:[…], page_url }
//   POST { token, action: 'save', careers }                  → { ok, careers }
//   POST { token, action: 'set', id, status?, notes? }       → { ok }
//   POST { token, action: 'resume', id }                     → { ok, url }   (opens for 10 minutes)
//   POST { token, action: 'delete', id }                     → { ok }
//
// Tables: school_sites.careers, job_applications · storage: job-resumes (step-grow-careers.sql)

const crypto = require('crypto');
const SUPABASE_URL = 'https://nkfxrbumhjztmdyepygt.supabase.co';
const ERP = 'https://erp.digismartschool.com';
const RESUMES = 'job-resumes';
const STATUSES = ['new', 'shortlisted', 'interview', 'selected', 'rejected'];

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
  return (Array.isArray(s.mods) ? s.mods : []).some(m => { const p = String(m).split(':'); return p[0] === 'social' && p[1] !== 'upload'; });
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
    if (/job_applications|careers/.test(msg) && /does not exist|schema cache|not find|column/i.test(msg))
      throw new Error('Careers is not set up yet. Please run step-grow-careers.sql in Supabase once.');
    throw new Error(msg);
  }
  return data;
}
const enc = encodeURIComponent;
function str(v, max) { return String(v == null ? '' : v).replace(/[ \t]+/g, ' ').trim().slice(0, max); }
function isSchoolId(v) { return /^[a-zA-Z0-9_-]{2,64}$/.test(String(v || '')); }
function cleanMobile(v) {
  let d = String(v == null ? '' : v).replace(/\D/g, '');
  if (d.length > 10 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : '';
}
const EXT = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };

function cleanCareers(c) {
  c = c && typeof c === 'object' ? c : {};
  return { on: c.on === true, intro: str(c.intro, 800),
    openings: (Array.isArray(c.openings) ? c.openings : []).map(o => ({
      id: /^[a-z0-9]{6,16}$/.test(String(o && o.id || '')) ? o.id : crypto.randomBytes(5).toString('hex'),
      title: str(o && o.title, 80), type: str(o && o.type, 30), qualification: str(o && o.qualification, 200),
      details: str(o && o.details, 600), open: !(o && o.open === false) })).filter(o => o.title).slice(0, 20) };
}
async function siteOf(sid) {
  return ((await sb('GET', 'school_sites?school_id=eq.' + enc(sid) + '&select=school_id,slug,domain,published,careers&limit=1')) || [])[0] || null;
}
function pageUrl(site) {
  if (!site) return '';
  return site.domain ? 'https://' + site.domain + '/careers' : ERP + '/school/' + enc(site.slug || site.school_id) + '/careers';
}

module.exports = async (req, res) => {
  if (!getServiceKey()) return res.status(500).json({ ok: false, error: 'Server key not configured.' });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); }
  catch (e) { return res.status(400).json({ ok: false, error: 'Invalid request.' }); }
  const action = String(body.action || '');

  try {
    // ════════ Applicants (no login) ════════
    if (action === 'resume_url' || action === 'apply') {
      const sid = String(body.s || '');
      if (!isSchoolId(sid)) return res.status(400).json({ ok: false, error: 'School not found.' });
      const site = await siteOf(sid);
      if (!site || !site.published || !(site.careers && site.careers.on === true)) return res.status(404).json({ ok: false, error: 'This school is not taking applications right now.' });

      if (action === 'resume_url') {
        const ext = String(body.ext || '').toLowerCase();
        if (!EXT[ext]) return res.status(400).json({ ok: false, error: 'Please attach a PDF, Word file or photo.' });
        const path = sid + '/' + new Date().toISOString().slice(0, 7) + '/' + crypto.randomUUID() + '.' + ext;
        const key = getServiceKey();
        const r = await fetch(SUPABASE_URL + '/storage/v1/object/upload/sign/' + RESUMES + '/' + path, {
          method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: '{}' });
        const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch (e) {}
        const signed = d && (d.url || d.signedURL);
        if (!r.ok || !signed) return res.status(500).json({ ok: false, error: /bucket not found/i.test(t) ? 'Careers is not set up yet.' : 'Could not prepare the upload.' });
        return res.status(200).json({ ok: true, upload_url: SUPABASE_URL + '/storage/v1' + signed, path, content_type: EXT[ext] });
      }

      // apply
      if (str(body.website, 100)) return res.status(200).json({ ok: true });       // a robot filled the hidden box
      const e = body.entry || {};
      const name = str(e.name, 80), mobile = cleanMobile(e.mobile);
      if (name.length < 2) return res.status(400).json({ ok: false, error: 'Please type your name.' });
      if (!mobile) return res.status(400).json({ ok: false, error: 'Please type a 10-digit mobile number.' });
      const email = str(e.email, 120);
      if (email && !/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(email)) return res.status(400).json({ ok: false, error: 'Please check the email address.' });
      const rp = String(e.resume_path || '');
      const resume = new RegExp('^' + sid.replace(/[-]/g, '\\-') + '/\\d{4}-\\d{2}/[0-9a-f-]{36}\\.(pdf|jpe?g|png|docx?)$').test(rp) ? rp : '';
      const since = new Date(Date.now() - 86400000).toISOString();
      const recent = (await sb('GET', 'job_applications?school_id=eq.' + enc(sid) + '&created_at=gte.' + enc(since) + '&select=mobile&limit=300')) || [];
      if (recent.filter(x => x.mobile === mobile).length >= 3) return res.status(429).json({ ok: false, error: 'We have already received your application. The school will contact you.' });
      if (recent.length >= 300) return res.status(429).json({ ok: false, error: 'Too many applications today. Please try again tomorrow.' });
      const openings = cleanCareers(site.careers).openings.filter(o => o.open).map(o => o.title);
      const opening = str(e.opening, 80);
      await sb('POST', 'job_applications', { school_id: sid, opening: openings.indexOf(opening) !== -1 ? opening : (opening ? 'Other: ' + opening : 'Any suitable post'),
        name, mobile, email, qualification: str(e.qualification, 200), experience: str(e.experience, 120), subjects: str(e.subjects, 200),
        message: str(e.message, 1000), resume_path: resume || null }, { Prefer: 'return=minimal' });
      return res.status(200).json({ ok: true });
    }

    // ════════ School ════════
    const session = verifySessionToken(body.token);
    if (!session) return res.status(401).json({ ok: false, error: 'Session expired. Please log in again.' });
    if (!isFull(session)) return res.status(403).json({ ok: false, error: 'Only the principal / admin can do this.' });
    const sid = String(session.sid || '');
    if (!isSchoolId(sid)) return res.status(401).json({ ok: false, error: 'Invalid session.' });
    const school = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=school_id,has_social&limit=1')) || [])[0];
    if (!school || school.has_social !== true) return res.status(403).json({ ok: false, error: 'DigiSmart Grow is not switched on for this school.' });
    const site = await siteOf(sid);

    if (action === 'get') {
      const apps = (await sb('GET', 'job_applications?school_id=eq.' + enc(sid) + '&select=id,opening,name,mobile,email,qualification,experience,subjects,message,resume_path,status,notes,created_at&order=created_at.desc&limit=500')) || [];
      return res.status(200).json({ ok: true, careers: cleanCareers(site && site.careers), has_site: !!site, published: !!(site && site.published),
        page_url: pageUrl(site), apps: apps.map(a => Object.assign({}, a, { resume_path: undefined, has_resume: !!a.resume_path })) });
    }
    if (action === 'save') {
      if (!site) return res.status(400).json({ ok: false, error: 'Please open 🌐 School Website once first — the Careers page is part of your website.' });
      const careers = cleanCareers(body.careers);
      await sb('PATCH', 'school_sites?school_id=eq.' + enc(sid), { careers, updated_at: new Date().toISOString() }, { Prefer: 'return=minimal' });
      return res.status(200).json({ ok: true, careers, page_url: pageUrl(site) });
    }
    const id = String(body.id || '');
    if (!/^[0-9a-f-]{36}$/.test(id)) return res.status(400).json({ ok: false, error: 'Application not found.' });
    const one = 'job_applications?id=eq.' + enc(id) + '&school_id=eq.' + enc(sid);
    if (action === 'set') {
      const patch = { updated_at: new Date().toISOString() };
      if ('status' in body) { if (STATUSES.indexOf(body.status) === -1) return res.status(400).json({ ok: false, error: 'Unknown status.' }); patch.status = body.status; }
      if ('notes' in body) patch.notes = str(body.notes, 1000);
      await sb('PATCH', one, patch, { Prefer: 'return=minimal' });
      return res.status(200).json({ ok: true });
    }
    if (action === 'resume') {
      const a = ((await sb('GET', one + '&select=resume_path&limit=1')) || [])[0];
      if (!a || !a.resume_path) return res.status(404).json({ ok: false, error: 'No résumé was attached.' });
      const key = getServiceKey();
      const r = await fetch(SUPABASE_URL + '/storage/v1/object/sign/' + RESUMES + '/' + a.resume_path, {
        method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 600 }) });
      const d = await r.json().catch(() => ({}));
      const u = d.signedURL || d.signedUrl;
      if (!r.ok || !u) return res.status(500).json({ ok: false, error: 'Could not open the résumé.' });
      return res.status(200).json({ ok: true, url: SUPABASE_URL + '/storage/v1' + u });
    }
    if (action === 'delete') {
      const a = ((await sb('GET', one + '&select=resume_path&limit=1')) || [])[0];
      if (a && a.resume_path) {
        const key = getServiceKey();
        await fetch(SUPABASE_URL + '/storage/v1/object/' + RESUMES, { method: 'DELETE', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ prefixes: [a.resume_path] }) }).catch(() => {});
      }
      await sb('DELETE', one, null, { Prefer: 'return=minimal' });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Server error.' });
  }
};
