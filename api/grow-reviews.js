// DigiSmart Grow — Google reviews + parent testimonials (Dec 2026)
//
// PARENTS (no login) — words.html
//   POST { action: 't_info', school }                        → { ok, name, logo }
//   POST { action: 't_submit', school, entry:{ parent_name, child_class, body, mobile }, consent, website } → { ok }
//
// SCHOOL (owner / principal, or staff with full Social Media access)
//   POST { token, action: 'get' }                           → { ok, review_link, words_link, people:[…], testimonials:[…], school, logo }
//   POST { token, action: 'save', review_link }             → { ok }
//   POST { token, action: 'ask_text', mobile, name }        → { ok, text, wa }
//   POST { token, action: 'asked', mobile }                 → { ok }
//   POST { token, action: 't_set', id, status }             → { ok }   (approved · hidden · deleted)

const crypto = require('crypto');
const SUPABASE_URL = 'https://nkfxrbumhjztmdyepygt.supabase.co';
const ERP = 'https://erp.digismartschool.com';
const DAY = 86400000;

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
    if (/testimonials|review_asks|review_link/.test(msg) && /does not exist|schema cache|not find|column/i.test(msg))
      throw new Error('Reviews are not set up yet. Please run step-grow-reviews.sql in Supabase once.');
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
function okReviewLink(u) {
  u = String(u || '').trim();
  return /^https:\/\/(g\.page|maps\.app\.goo\.gl|goo\.gl|search\.google\.com|www\.google\.com|google\.com|business\.google\.com|g\.co)\/[^\s"'<>]*$/i.test(u) ? u.slice(0, 400) : '';
}
async function findSchool(code) {
  if (!isSchoolId(code)) return null;
  let rows = (await sb('GET', 'schools?school_id=eq.' + enc(code) + '&select=*&limit=1').catch(() => [])) || [];
  if (!rows.length) rows = (await sb('GET', 'schools?school_code=eq.' + enc(code) + '&select=*&limit=1').catch(() => [])) || [];
  return rows[0] || null;
}
async function logo(sid) {
  try { const u = (((await sb('GET', 'icard_settings?school_id=eq.' + enc(sid) + '&select=logo_url&limit=1')) || [])[0] || {}).logo_url; return /^https:\/\/[^\s"'<>]+$/.test(u || '') ? u : ''; } catch (e) { return ''; }
}
function wordsLink(sid) { return ERP + '/words.html?s=' + enc(sid); }
function askText(school, name, review, words, tamil) {
  const p = name || 'Parent';
  const en = 'Dear ' + p + ', thank you for being part of the ' + school + ' family. If you are happy with our school, could you please spare a minute to give us a Google review? It helps other parents find us: ' + review
    + '\n\nAnd if you like, you can write a few words about us here: ' + words;
  if (!tamil) return en;
  const ta = 'வணக்கம்' + (name ? ' ' + name : '') + ', ' + school + ' குடும்பத்தின் ஒரு பகுதியாக இருப்பதற்கு நன்றி. எங்கள் பள்ளி உங்களுக்குப் பிடித்திருந்தால், ஒரு நிமிடம் ஒதுக்கி Google-ல் ஒரு மதிப்புரை (review) எழுதுங்கள். இது மற்ற பெற்றோர் எங்களைக் கண்டறிய உதவும்: ' + review
    + '\n\nவிருப்பம் இருந்தால், எங்கள் பள்ளியைப் பற்றி சில வார்த்தைகளை இங்கே எழுதலாம்: ' + words;
  return en + '\n\n' + ta;
}
function waLink(mobile, text) { return 'https://wa.me/91' + mobile + '?text=' + encodeURIComponent(text); }

module.exports = async (req, res) => {
  if (!getServiceKey()) return res.status(500).json({ ok: false, error: 'Server key not configured.' });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); }
  catch (e) { return res.status(400).json({ ok: false, error: 'Invalid request.' }); }
  const action = String(body.action || '');

  try {
    // ════════ PARENTS: write a few words ════════
    if (action === 't_info' || action === 't_submit') {
      const school = await findSchool(body.school);
      if (!school || school.has_social !== true) return res.status(404).json({ ok: false, error: 'School not found.' });
      const sid = school.school_id;
      if (action === 't_info') return res.status(200).json({ ok: true, name: str(school.name, 120), logo: await logo(sid) });
      if (str(body.website, 50)) return res.status(200).json({ ok: true });                // robots
      const e = body.entry || {};
      const name = str(e.parent_name, 80), text = String(e.body || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 800);
      if (!name) return res.status(400).json({ ok: false, error: 'Please enter your name.' });
      if (text.length < 15) return res.status(400).json({ ok: false, error: 'Please write a few words (at least one sentence).' });
      if (body.consent !== true) return res.status(400).json({ ok: false, error: 'Please tick the box to let the school show your words.' });
      const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
      const n = (await sb('GET', 'testimonials?school_id=eq.' + enc(sid) + '&created_at=gte.' + enc(today + 'T00:00:00+05:30') + '&select=id&limit=50')) || [];
      if (n.length >= 50) return res.status(429).json({ ok: false, error: 'Too many today. Please try again tomorrow.' });
      await sb('POST', 'testimonials', { school_id: sid, parent_name: name, child_class: str(e.child_class, 40), body: text, mobile: cleanMobile(e.mobile) || null, consent: true, status: 'pending' }, { Prefer: 'return=minimal' });
      try {   // Owner App row (no phone alert — not urgent)
        await sb('POST', 'owner_alerts?on_conflict=school_id,kind,alert_date', [{ school_id: sid, kind: 'testimonial', alert_date: today,
          title: '💬 A parent wrote about the school', body: name + ' — please check and approve it in DigiSmart Grow.', data: { url: 'https://grow.digismartschool.com/pages/grow-reviews.html#words' } }],
          { Prefer: 'return=minimal,resolution=ignore-duplicates' });
      } catch (err) {}
      return res.status(200).json({ ok: true });
    }

    // ════════ SCHOOL ════════
    const session = verifySessionToken(body.token);
    if (!session) return res.status(401).json({ ok: false, error: 'Session expired. Please log in again.' });
    if (!isFull(session)) return res.status(403).json({ ok: false, error: 'Only the owner / principal can do this.' });
    const sid = String(session.sid || '');
    if (!isSchoolId(sid)) return res.status(401).json({ ok: false, error: 'Invalid session.' });
    const school = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=*&limit=1')) || [])[0];
    if (!school || school.has_social !== true) return res.status(403).json({ ok: false, error: 'DigiSmart Grow is not switched on for this school.' });
    const gs = ((await sb('GET', 'grow_settings?school_id=eq.' + enc(sid) + '&select=review_link&limit=1')) || [])[0] || {};

    if (action === 'get') {
      const since = new Date(Date.now() - 180 * DAY).toISOString();
      const [asked, admitted, students, words] = await Promise.all([
        sb('GET', 'review_asks?school_id=eq.' + enc(sid) + '&asked_at=gte.' + enc(since) + '&select=mobile&limit=10000'),
        sb('GET', 'admission_enquiries?school_id=eq.' + enc(sid) + '&stage=eq.admitted&select=parent_name,child_name,class_wanted,mobile,updated_at&order=updated_at.desc&limit=500').catch(() => []),
        sb('GET', 'students?school_id=eq.' + enc(sid) + '&status=eq.active&mobile=not.is.null&select=full_name,father_name,mother_name,class,section,mobile,admission_date&limit=5000').catch(() => []),
        sb('GET', 'testimonials?school_id=eq.' + enc(sid) + '&select=id,parent_name,child_class,body,status,created_at&order=created_at.desc&limit=200')
      ]);
      const done = new Set((asked || []).map(a => a.mobile)), seen = new Set(), people = [];
      const now = Date.now();
      (admitted || []).forEach(a => {
        const m = cleanMobile(a.mobile); if (!m || seen.has(m)) return; seen.add(m);
        const age = now - Date.parse(a.updated_at || 0);
        people.push({ mobile: m, name: str(a.parent_name, 60), child: str(a.child_name, 60), class: str(a.class_wanted, 30), group: 'new',
          note: age < 14 * DAY ? 'Joined recently — better to ask after 2 weeks' : 'Newly admitted', ready: age >= 14 * DAY, asked: done.has(m) });
      });
      (students || []).forEach(s => {
        const m = cleanMobile(s.mobile); if (!m || seen.has(m)) return; seen.add(m);
        people.push({ mobile: m, name: str(s.father_name || s.mother_name, 60), child: str(s.full_name, 60), class: [s.class, s.section].filter(Boolean).join(' '), group: 'current', ready: true, asked: done.has(m) });
      });
      return res.status(200).json({ ok: true, school: str(school.name, 120), logo: await logo(sid), review_link: gs.review_link || '', words_link: wordsLink(sid),
        tamil: school.has_tamil_msgs === true, people, asked_count: done.size, testimonials: words || [] });
    }
    if (action === 'save') {
      const link = okReviewLink(body.review_link);
      if (body.review_link && !link) return res.status(400).json({ ok: false, error: 'Please paste the link from Google Business Profile → "Ask for reviews" (it starts with https://g.page/ …).' });
      await sb('POST', 'grow_settings?on_conflict=school_id', { school_id: sid, review_link: link || null, updated_at: new Date().toISOString() }, { Prefer: 'resolution=merge-duplicates,return=minimal' });
      return res.status(200).json({ ok: true, review_link: link });
    }
    if (action === 'ask_text') {
      if (!gs.review_link) return res.status(400).json({ ok: false, error: 'First paste your Google review link (top of this page).' });
      const m = cleanMobile(body.mobile);
      if (!m) return res.status(400).json({ ok: false, error: 'This family has no correct mobile number.' });
      const text = askText(str(school.name, 120), str(body.name, 60), gs.review_link, wordsLink(sid), school.has_tamil_msgs === true);
      return res.status(200).json({ ok: true, text, wa: waLink(m, text) });
    }
    if (action === 'asked') {
      const m = cleanMobile(body.mobile);
      if (!m) return res.status(400).json({ ok: false, error: 'Invalid mobile.' });
      await sb('POST', 'review_asks?on_conflict=school_id,mobile', { school_id: sid, mobile: m, asked_at: new Date().toISOString() }, { Prefer: 'resolution=merge-duplicates,return=minimal' });
      return res.status(200).json({ ok: true });
    }
    if (action === 't_set') {
      const id = String(body.id || ''), st = String(body.status || '');
      if (!/^[0-9a-f-]{36}$/.test(id)) return res.status(400).json({ ok: false, error: 'Invalid item.' });
      if (st === 'deleted') { await sb('DELETE', 'testimonials?id=eq.' + enc(id) + '&school_id=eq.' + enc(sid)); return res.status(200).json({ ok: true }); }
      if (['approved', 'hidden', 'pending'].indexOf(st) === -1) return res.status(400).json({ ok: false, error: 'Unknown choice.' });
      await sb('PATCH', 'testimonials?id=eq.' + enc(id) + '&school_id=eq.' + enc(sid), { status: st, approved_at: st === 'approved' ? new Date().toISOString() : null });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Server error.' });
  }
};
