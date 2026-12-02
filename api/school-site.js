// DigiSmart ERP — 🌐 School Website (Nov 2026)
// Every school can have a one-page website made from its ERP data: name, logo, photos, contact,
// the latest Facebook / Instagram posts and an "Enquire for admission" button (→ Admission Enquiries).
//
// Public (the website itself, made on the server so Google and WhatsApp link previews read it):
//   GET /api/school-site?s=<slug>             ← erp.digismartschool.com/school/<slug>
//   GET /api/school-site  (host = the school's own domain, e.g. arkglobalschool.in)   ← vercel.json rewrite of "/"
//   &preview=<key>  shows a site that is not published yet (key from the admin page)
//   GET /api/school-site?robots=1 / ?sitemap=1
//
// Admin (owner / principal with Social Media Posts):
//   POST { token, action: 'get' }                      → { ok, site, school, photo_choices[], preview_url, live_url }
//   POST { token, action: 'save', site }               → { ok, site }
//   POST { token, action: 'ai_write', facts }          → { ok, tagline, about_en, about_ta, highlights[] }
//   POST { token, action: 'photo_upload', data_url }   → { ok, url }   (kept in social-posts/<sid>/site/)
//   POST { token, action: 'photo_pick', url }          → { ok, url }   (a copy of a post photo, so it is never auto-deleted)
//   POST { token, action: 'ai_academics', facts }      → { ok, intro, approach[{title,text}], assessment, beyond[] }  (Academics page draft)
//   POST { token, action: 'ta_list' }                  → { ok, items:[{en, ta}], done, total }   (Tamil version of the school's text)
//   POST { token, action: 'ta_make', redo? }           → same, after AI translated the missing lines (redo: all lines)
//   POST { token, action: 'doc_url', ext }              → { ok, upload_url, public_url }  (CBSE disclosure PDFs, sent straight to storage)
//
// Admissions page + Gallery page (Dec 2026): school_sites.admissions, school_sites.show_gallery (step-site-pages.sql).
// The gallery is made by itself from the school's posted photo posts (posters, birthdays, notices, toppers left out).
// CBSE Mandatory Public Disclosure (Dec 2026): school_sites.cbse (step-site-cbse.sql). When switched on, the website gets a
// "Mandatory Public Disclosure" button on every page and the page /mandatory-disclosure in CBSE's Appendix IX format.
//
// Table: school_sites (step-school-website.sql)

const crypto = require('crypto');
const R = require('./_site-render');
const TA = require('./_site-ta');
const EDITOR_MODEL = process.env.DAILY_EDITOR_MODEL || 'claude-opus-5-5';   // the strongest model writes the Tamil

const SUPABASE_URL = 'https://nkfxrbumhjztmdyepygt.supabase.co';
const BUCKET = 'social-posts';
const ERP = 'https://erp.digismartschool.com';
const TEXT_MODEL = process.env.DAILY_TEXT_MODEL || 'claude-sonnet-5-5';
const FALLBACK_MODEL = 'claude-sonnet-4-5';
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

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
// Owner / admin, or staff given full Social Media Posts access
function isFull(session) {
  if (!session || session.role === 'parent') return false;
  if (session.role !== 'staff') return true;
  return (Array.isArray(session.mods) ? session.mods : []).some(m => {
    const p = String(m).split(':'); return p[0] === 'social' && p[1] !== 'upload';
  });
}
function previewKey(sid) { return crypto.createHmac('sha256', getServiceKey()).update('site-preview:' + sid).digest('hex').slice(0, 20); }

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
    if (/school_sites/.test(msg) && /does not exist|schema cache|not find/i.test(msg)) throw new Error('The School Website is not set up yet. Please run step-school-website.sql in Supabase once.');
    if (/\bta(_on)?\b/.test(msg) && /column|schema cache/i.test(msg)) throw new Error('The Tamil version is not set up yet. Please run step-site-tamil.sql in Supabase once.');
    if (/downloads|video_url/.test(msg) && /column|schema cache/i.test(msg)) throw new Error('Downloads and the school video are not set up yet. Please run step-site-downloads.sql in Supabase once.');
    if (/academics/.test(msg) && /column|schema cache/i.test(msg)) throw new Error('The Academics page is not set up yet. Please run step-site-academics.sql in Supabase once.');
    if (/admissions|show_gallery/.test(msg) && /column|schema cache/i.test(msg)) throw new Error('The Admissions and Gallery pages are not set up yet. Please run step-site-pages.sql in Supabase once.');
    if (/\bcbse\b/.test(msg) && /column|schema cache/i.test(msg)) throw new Error('The CBSE disclosure is not set up yet. Please run step-site-cbse.sql in Supabase once.');
    if (/principal_|vision|mission|facilities|achievements|show_notices|show_toppers|show_parent/.test(msg) && /column|schema cache/i.test(msg)) throw new Error('The new website sections are not set up yet. Please run step-school-website-2.sql in Supabase once.');
    if (/duplicate key/i.test(msg) && /domain/.test(msg)) throw new Error('That web address is already used by another school.');
    if (/duplicate key/i.test(msg) && /slug/.test(msg)) throw new Error('That short name is already taken. Please choose another.');
    throw new Error(msg);
  }
  return data;
}
function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function sitePhotoBase(sid) { return SUPABASE_URL + '/storage/v1/object/public/' + BUCKET + '/' + sid + '/site/'; }
function postPhotoBase(sid) { return SUPABASE_URL + '/storage/v1/object/public/' + BUCKET + '/' + sid + '/'; }
function okUrl(u, base) { return typeof u === 'string' && u.startsWith(base) && !/\s|\.\.|["'<>]/.test(u); }
function cleanDomain(d) {
  return String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
}
function slugOf(name) {
  return String(name || 'school').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'school';
}
function digits(v) { return String(v || '').replace(/\D/g, ''); }
function waNumber(v) { const d = digits(v); return d.length === 10 ? '91' + d : d; }

async function schoolLogo(sid) {
  try {
    const r = (await sb('GET', 'icard_settings?school_id=eq.' + encodeURIComponent(sid) + '&select=logo_url&limit=1')) || [];
    const u = r[0] && r[0].logo_url;
    return (u && /^https:\/\//.test(u) && !/["'<>\s]/.test(u)) ? u : '';
  } catch (e) { return ''; }
}
async function latestPosts(sid, n) {
  try {
    const rows = (await sb('GET', 'social_posts?school_id=eq.' + encodeURIComponent(sid) + '&status=eq.posted&photos_removed=is.false'
      + '&class_name=neq.' + encodeURIComponent('Birthday Wishes') + '&select=id,title,caption_en,caption_ta,photos,posted_at,class_name,note&order=posted_at.desc&limit=' + (n || 9))) || [];
    return rows.filter(p => !/^birthday:/.test(p.note || '') && (p.photos || []).some(u => okUrl(u, postPhotoBase(sid))));
  } catch (e) { return []; }
}

// Gallery albums: every posted photo post of the last 18 months (ready-made posters are not albums)
const NOT_ALBUMS = ['Birthday Wishes', 'Admissions', 'Testimonials', 'Notices', 'Toppers', 'Daily Posters', 'Festival Wishes'];
async function latestAlbums(sid) {
  try {
    const since = new Date(Date.now() - 548 * 86400000).toISOString();
    const rows = (await sb('GET', 'social_posts?school_id=eq.' + encodeURIComponent(sid) + '&status=eq.posted&photos_removed=is.false'
      + '&class_name=not.in.' + encodeURIComponent('(' + NOT_ALBUMS.map(c => '"' + c + '"').join(',') + ')') + '&posted_at=gte.' + encodeURIComponent(since)
      + '&select=id,title,class_name,photos,posted_at,note&order=posted_at.desc&limit=80')) || [];
    return rows.filter(p => !/^(birthday|notice|toppers|admission|testimonial):/.test(p.note || ''))
      .map(p => ({ title: str(p.title, 80) || 'School activity', cls: /whole school/i.test(p.class_name || '') ? '' : str(p.class_name, 30),
        date: String(p.posted_at || '').slice(0, 10), photos: (p.photos || []).filter(u => okUrl(u, postPhotoBase(sid))).slice(0, 12) }))
      .filter(a => a.photos.length).slice(0, 60);
  } catch (e) { return []; }
}
// A YouTube link in any common form → the 11-letter video id (or '')
function youtubeId(u) {
  const m = String(u || '').trim().match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}
function cleanDownloads(d, sid) {
  d = d && typeof d === 'object' ? d : {};
  return { on: d.on === true, items: (Array.isArray(d.items) ? d.items : []).map(x => ({ title: str(x && x.title, 80), note: str(x && x.note, 160),
    url: x && okUrl(x.url, sitePhotoBase(sid)) ? x.url : '' })).filter(x => x.title && x.url).slice(0, 30) };
}
function cleanAcademics(a) {
  a = a && typeof a === 'object' ? a : {};
  const arr = (l, n) => Array.isArray(l) ? l.slice(0, n) : [];
  return { on: a.on === true, intro: str(a.intro, 800), assessment: str(a.assessment, 1000),
    approach: arr(a.approach, 8).map(x => ({ title: str(x && x.title, 60), text: str(x && x.text, 300) })).filter(x => x.title),
    stages: arr(a.stages, 5).map(x => ({ name: str(x && x.name, 40), classes: str(x && x.classes, 40), subjects: str(x && x.subjects, 300) })).filter(x => x.name && x.subjects),
    beyond: arr(a.beyond, 16).map(x => str(x, 40)).filter(Boolean) };
}
function cleanCareers(c) {          // the same shape api/grow-careers.js saves
  c = c && typeof c === 'object' ? c : {};
  return { on: c.on === true, intro: str(c.intro, 800), openings: (Array.isArray(c.openings) ? c.openings : []).map(o => ({ title: str(o && o.title, 80),
    type: str(o && o.type, 30), qualification: str(o && o.qualification, 200), details: str(o && o.details, 600), open: !(o && o.open === false) })).filter(o => o.title).slice(0, 20) };
}
function cleanAdmissions(a) {
  a = a && typeof a === 'object' ? a : {};
  const lines = (l, max, n) => (Array.isArray(l) ? l : []).map(x => str(x, max)).filter(Boolean).slice(0, n);
  return { on: a.on === true, year: str(a.year, 20), intro: str(a.intro, 800),
    steps: lines(a.steps, 200, 8), docs: lines(a.docs, 150, 15),
    ages: (Array.isArray(a.ages) ? a.ages : []).map(x => ({ cls: str(x && x.cls, 30), age: str(x && x.age, 100) })).filter(x => x.cls && x.age).slice(0, 16),
    faqs: (Array.isArray(a.faqs) ? a.faqs : []).map(x => ({ q: str(x && x.q, 200), a: str(x && x.a, 800) })).filter(x => x.q && x.a).slice(0, 15) };
}

// Notices the school made in School Posters (holiday, PTM, exam …) — last 12 months
async function latestNotices(sid) {
  try {
    const since = new Date(Date.now() - 365 * 86400000).toISOString();
    const rows = (await sb('GET', 'social_posts?school_id=eq.' + encodeURIComponent(sid) + '&class_name=eq.Notices&status=in.(posted,approved)'
      + '&created_at=gte.' + encodeURIComponent(since) + '&select=id,title,caption_en,caption_ta,photos,note,posted_at,created_at&order=created_at.desc&limit=40')) || [];
    return rows.map(r => {
      const m = String(r.note || '').match(/^notice:(\d{4}-\d{2}-\d{2})/);
      const photo = (r.photos || []).find(u => okUrl(u, postPhotoBase(sid))) || '';
      return { title: str(r.title, 120), text: str(r.caption_en, 600), text_ta: str(r.caption_ta, 900), date: m ? m[1] : String(r.posted_at || r.created_at || '').slice(0, 10), photo };
    }).sort((a, b) => (a.date < b.date ? 1 : -1));
  } catch (e) { return []; }
}
// Class toppers of the latest exam published to parents — the same rank rule as the toppers posters.
// Name + class + rank only (no marks); children whose parents said "no photos" are left out.
async function latestToppers(sid) {
  try {
    const enc = encodeURIComponent;
    const exam = ((await sb('GET', 'exams?school_id=eq.' + enc(sid) + '&published_to_parents=is.true'
      + '&select=id,name,classes&order=end_date.desc.nullslast&limit=1')) || [])[0];
    if (!exam) return null;
    const marks = (await sb('GET', 'exam_marks?exam_id=eq.' + enc(exam.id) + '&select=student_id,class,marks_obtained,max_marks,is_pass,is_absent&limit=50000')) || [];
    const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
    const byClass = {};
    for (const m of marks) {
      const C = byClass[String(m.class || '')] = byClass[String(m.class || '')] || {};
      const x = C[String(m.student_id)] = C[String(m.student_id)] || { total: 0, bad: false };
      x.total += m.is_absent ? 0 : num(m.marks_obtained);
      if (m.is_absent || m.is_pass === false) x.bad = true;
    }
    const settings = ((await sb('GET', 'social_settings?school_id=eq.' + enc(sid) + '&select=no_photo_ids&limit=1')) || [])[0] || {};
    const hidden = new Set(Array.isArray(settings.no_photo_ids) ? settings.no_photo_ids.map(String) : []);
    const tops = {}, ids = [];
    Object.keys(byClass).forEach(cl => {
      const ranked = Object.keys(byClass[cl]).filter(k => !byClass[cl][k].bad && !hidden.has(k)).map(k => ({ id: k, total: byClass[cl][k].total }));
      ranked.forEach(r => { r.rank = ranked.filter(o => o.total > r.total + 1e-9).length + 1; });
      tops[cl] = ranked.filter(r => r.rank <= 3).sort((a, b) => a.rank - b.rank || b.total - a.total).slice(0, 6);
      tops[cl].forEach(r => ids.push(r.id));
    });
    if (!ids.length) return null;
    const studs = (await sb('GET', 'students?school_id=eq.' + enc(sid) + '&id=in.(' + ids.map(enc).join(',') + ')&select=id,full_name&limit=500')) || [];
    const nm = {}; studs.forEach(x => { nm[String(x.id)] = str(x.full_name, 60); });
    const order = (Array.isArray(exam.classes) && exam.classes.length ? exam.classes.slice() : []);
    Object.keys(tops).forEach(cl => { if (order.indexOf(cl) === -1) order.push(cl); });
    const classes = order.filter(cl => tops[cl] && tops[cl].length)
      .map(cl => ({ class: str(cl, 30), toppers: tops[cl].filter(r => nm[r.id]).map(r => ({ name: nm[r.id], rank: r.rank })) }))
      .filter(cl => cl.toppers.length);
    return classes.length ? { exam: str(exam.name, 80), classes } : null;
  } catch (e) { return null; }
}
function cleanList(list, sid, max, withDate) {
  return (Array.isArray(list) ? list : []).map(x => {
    const o = { title: str(x && x.title, 80), text: str(x && x.text, 300), photo: x && okUrl(x.photo, sitePhotoBase(sid)) ? x.photo : '' };
    if (withDate) o.date = /^\d{4}-\d{2}-\d{2}$/.test(String(x && x.date)) ? x.date : '';
    return o;
  }).filter(x => x.title).slice(0, max);
}

// ── CBSE Mandatory Public Disclosure (Appendix IX) ──
const CBSE_DOCS = ['affiliation', 'registration', 'noc', 'rte', 'building', 'fire', 'self_cert', 'water', 'fee', 'calendar', 'smc', 'pta', 'results3'];
function cleanCbse(c, sid) {
  c = c && typeof c === 'object' ? c : {};
  const pick = (o, keys, max) => { const r = {}; o = o && typeof o === 'object' ? o : {}; keys.forEach(k => { r[k] = str(o[k], max); }); return r; };
  const docs = {}; const d = c.docs && typeof c.docs === 'object' ? c.docs : {};
  CBSE_DOCS.forEach(k => { if (okUrl(d[k], sitePhotoBase(sid))) docs[k] = d[k]; });
  const rows = l => (Array.isArray(l) ? l : []).map(r => pick(r, ['year', 'registered', 'passed', 'remarks'], 60)).filter(r => r.year).slice(0, 5);
  const infra = pick(c.infra, ['campus', 'classrooms', 'labs', 'internet', 'girls', 'boys', 'youtube'], 300);
  if (infra.youtube && !/^https:\/\/[^\s"'<>]+$/.test(infra.youtube)) infra.youtube = '';
  return { on: c.on === true,
    general: pick(c.general, ['affiliation_no', 'school_code', 'address', 'principal', 'principal_qual', 'email', 'phone'], 300),
    docs, results: { x: rows(c.results && c.results.x), xii: rows(c.results && c.results.xii) },
    staff: pick(c.staff, ['total', 'pgt', 'tgt', 'prt', 'ratio', 'special_educator', 'counsellor'], 300), infra };
}

// ════════ The website ════════
function notFound(res, msg) {
  res.statusCode = 404;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end('<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Website not found</title><meta name="robots" content="noindex"></head>'
    + '<body style="font-family:Arial,sans-serif;background:#FBF6EE;color:#6B1A1A;display:flex;min-height:90vh;align-items:center;justify-content:center;text-align:center">'
    + '<div><h1 style="font-size:24px">' + esc(msg || 'This school website is not available.') + '</h1><p style="color:#6E625A">Please check the address.</p></div></body></html>');
}

async function findSite(q, host) {
  const enc = encodeURIComponent;
  if (q.s) {
    const s = String(q.s);
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(s)) return null;
    return ((await sb('GET', 'school_sites?or=(slug.eq.' + enc(s) + ',school_id.eq.' + enc(s) + ')&select=*&limit=1')) || [])[0] || null;
  }
  const d = cleanDomain(host);
  if (!/^[a-z0-9.-]{3,100}$/.test(d)) return null;
  return ((await sb('GET', 'school_sites?domain=eq.' + enc(d) + '&select=*&limit=1')) || [])[0] || null;
}

async function aiWrite(facts) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('The AI key is not set.');
  const prompt = 'Write the text for a small Indian school\'s one-page website. Facts (use only these, invent nothing — no awards, numbers, '
    + 'facilities or results that are not listed):\n' + JSON.stringify(facts, null, 1) + '\n\n'
    + 'Rules: warm, simple English a parent in a Tamil Nadu town understands. No exaggeration, no "best school", never mention other schools, '
    + 'no fees, no phone numbers. Tamil must be natural, simple everyday Tamil (not word-by-word translation, not old literary Tamil).\n'
    + 'Reply with JSON only: {"tagline": one line under 12 words, "about_en": 2 short paragraphs (together under 110 words) separated by a blank line, '
    + '"about_ta": the same meaning in natural Tamil in 1–2 short paragraphs, "highlights": 4 to 6 short points (each under 6 words) taken from the facts, '
    + '"vision": one sentence, "mission": one or two sentences, "principal_msg": a warm 2-paragraph welcome message to parents from the head of the school '
    + '(together under 120 words, first person, no name or signature)}';
  for (const m of Array.from(new Set([TEXT_MODEL, FALLBACK_MODEL]))) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: m, max_tokens: 3500, messages: [{ role: 'user', content: prompt }] })
    });
    const raw = await r.text();
    if (r.status === 404 || (r.status === 400 && /model/i.test(raw))) continue;
    if (!r.ok) throw new Error('AI could not write right now (' + r.status + '). Please try again.');
    try {
      const reply = (JSON.parse(raw).content || []).filter(b => b.type === 'text').map(b => b.text).join('');
      const d = JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1));
      return { tagline: str(d.tagline, 120), about_en: str(d.about_en, 1500), about_ta: str(d.about_ta, 2500),
        highlights: (Array.isArray(d.highlights) ? d.highlights : []).map(h => str(h, 80)).filter(Boolean).slice(0, 8),
        vision: str(d.vision, 600), mission: str(d.mission, 600), principal_msg: str(d.principal_msg, 2000) };
    } catch (e) { throw new Error('AI wrote something unreadable. Please press Write again.'); }
  }
  throw new Error('AI is not available right now.');
}
async function storeFile(buf, path, type) {
  const key = getServiceKey();
  const r = await fetch(SUPABASE_URL + '/storage/v1/object/' + BUCKET + '/' + path, {
    method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': type, 'x-upsert': 'true' }, body: buf });
  if (!r.ok) throw new Error('Could not save the photo: ' + (await r.text()).slice(0, 160));
}
async function copyFile(from, to) {
  const key = getServiceKey();
  const r = await fetch(SUPABASE_URL + '/storage/v1/object/copy', {
    method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ bucketId: BUCKET, sourceKey: from, destinationKey: to }) });
  if (!r.ok) throw new Error('Could not keep that photo: ' + (await r.text()).slice(0, 160));
}

function siteUrl(site) { return site.domain ? 'https://' + site.domain + '/' : ERP + '/school/' + encodeURIComponent(site.slug || site.school_id); }

module.exports = async (req, res) => {
  if (!getServiceKey()) return res.status(500).json({ ok: false, error: 'Server key not configured.' });
  const enc = encodeURIComponent;

  // ════════ The public website ════════
  if (req.method === 'GET') {
    const q = req.query || {};
    const host = String(req.headers['x-site-host'] || req.headers['x-forwarded-host'] || req.headers.host || '');
    try {
      if (q.robots) {
        res.setHeader('Content-Type', 'text/plain');
        return res.end('User-agent: *\nAllow: /\nSitemap: https://' + cleanDomain(host) + '/sitemap.xml\n');
      }
      const site = await findSite(q, host);
      if (!site) return notFound(res);
      const preview = !site.published && String(q.preview || '') === previewKey(site.school_id);
      if (!site.published && !preview) return notFound(res, 'This school website is coming soon.');
      const sid = site.school_id;
      const facilities = cleanList(site.facilities, sid, 12, false);
      const achievements = cleanList(site.achievements, sid, 30, true).sort((a, b) => (a.date < b.date ? 1 : -1));
      const showNotices = site.show_notices !== false, showToppers = site.show_toppers !== false;
      if (q.sitemap) {
        const pages = [''].concat(facilities.length ? ['facilities'] : [], showNotices ? ['notices'] : [], ['achievements'],
          site.cbse && site.cbse.on === true ? ['mandatory-disclosure'] : [],
          site.admissions && site.admissions.on === true ? ['admissions'] : [], site.show_gallery !== false ? ['gallery'] : [],
          site.careers && site.careers.on === true ? ['careers'] : [], site.academics && site.academics.on === true ? ['academics'] : [],
          site.downloads && site.downloads.on === true ? ['downloads'] : []);
        res.setHeader('Content-Type', 'application/xml');
        return res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
          + pages.map(pg => '<url><loc>' + esc(siteUrl(site) + (pg ? (site.domain ? '' : '/') + pg : '')) + '</loc><lastmod>'
            + String(site.updated_at || new Date().toISOString()).slice(0, 10) + '</lastmod></url>').join('') + '</urlset>');
      }
      const cbse = site.cbse && site.cbse.on === true ? cleanCbse(site.cbse, sid) : null;
      if (q.page === 'mandatory-disclosure' && !cbse) return notFound(res, 'This page is not available.');
      const adm = site.admissions && site.admissions.on === true ? cleanAdmissions(site.admissions) : null;
      const showGallery = site.show_gallery !== false;
      const careers = site.careers && site.careers.on === true ? cleanCareers(site.careers) : null;
      const acad = site.academics && site.academics.on === true ? cleanAcademics(site.academics) : null;
      const dl = site.downloads && site.downloads.on === true ? cleanDownloads(site.downloads, sid) : null;
      if (q.page === 'downloads' && !(dl && dl.items.length)) return notFound(res, 'This page is not available.');
      if (q.page === 'academics' && !acad) return notFound(res, 'This page is not available.');
      if ((q.page === 'admissions' && !adm) || (q.page === 'gallery' && !showGallery) || (q.page === 'careers' && !careers)) return notFound(res, 'This page is not available.');
      const page = R.PAGES[q.page] ? String(q.page) : 'home';
      const school = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=name,phone,classes,city&limit=1')) || [])[0] || {};
      const wantNotices = showNotices && (page === 'home' || page === 'notices');
      const wantTops = showToppers && (page === 'home' || page === 'achievements');
      const [logo, posts, notices, toppers, albums] = await Promise.all([schoolLogo(sid),
        page === 'home' && site.show_posts !== false ? latestPosts(sid, 9) : [],
        wantNotices ? latestNotices(sid) : [], wantTops ? latestToppers(sid) : null, page === 'gallery' ? latestAlbums(sid) : []]);
      const photos = (site.photos || []).filter(u => okUrl(u, sitePhotoBase(sid)) || okUrl(u, postPhotoBase(sid))).slice(0, 24);
      const base = site.domain && cleanDomain(host) === site.domain ? '/' : '/school/' + enc(site.slug || sid) + '/';
      const lang = q.lang === 'ta' && site.ta_on === true ? 'ta' : 'en';
      const qs = l => { const a = []; if (preview) a.push('preview=' + previewKey(sid)); if (l === 'ta') a.push('lang=ta'); return a.length ? '?' + a.join('&') : ''; };
      const pq = qs(lang);
      let words = [];
      if (page === 'home') { try { words = ((await sb('GET', 'testimonials?school_id=eq.' + enc(sid) + '&status=eq.approved&consent=is.true&select=parent_name,child_class,body&order=approved_at.desc&limit=6')) || [])
        .map(w => ({ name: str(w.parent_name, 80), cls: str(w.child_class, 40), text: String(w.body || '').slice(0, 800) })); } catch (e) {} }
      let visitOn = false;
      try { const g = ((await sb('GET', 'grow_settings?school_id=eq.' + enc(sid) + '&select=visit&limit=1')) || [])[0]; visitOn = !!(g && g.visit && g.visit.on === true); } catch (e) {}
      const html = R.render({ site: Object.assign({}, site, { principal_photo: okUrl(site.principal_photo, sitePhotoBase(sid)) ? site.principal_photo : '' }),
        school, logo, posts, notices, toppers, facilities, achievements, photos, sid, preview, page, erp: ERP,
        hero: photos[0] || (posts[0] && posts[0].photos[0]) || '',
        today: new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10),
        showNotices, showParent: site.show_parent !== false,
        words, cbse, adm, showGallery, albums, careers, acad, downloads: dl && dl.items.length ? dl : null, video: youtubeId(site.video_url),
        visitLink: visitOn ? ERP + '/visit.html?s=' + enc(sid) + '&src=website' : '',
        showAchievements: !!(achievements.length || (showToppers && (toppers || page !== 'achievements'))),
        link: pg => base + (pg === 'home' ? '' : pg) + pq,
        lang, taMap: site.ta || {},
        langLink: site.ta_on === true ? pg => base + (pg === 'home' ? '' : pg) + qs(lang === 'ta' ? 'en' : 'ta') : null,
        canonical: pg => siteUrl(site) + (pg ? (site.domain ? '' : '/') + pg : '') + (lang === 'ta' ? '?lang=ta' : '') });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', preview ? 'no-store' : 'public, s-maxage=600, stale-while-revalidate=86400');
      return res.end(html);
    } catch (e) {
      return notFound(res, 'This school website could not be opened right now.');
    }
  }

  // ════════ Admin ════════
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); }
  catch (e) { return res.status(400).json({ ok: false, error: 'Invalid request.' }); }

  // A parent opened the website → +1 visit for today (Grow's Marketing desk). No login; counts published sites only.
  if (body.action === 'visit') {
    try {
      const v = String(body.s || '');
      if (/^[a-zA-Z0-9_-]{2,64}$/.test(v)) {
        const site = ((await sb('GET', 'school_sites?school_id=eq.' + enc(v) + '&published=is.true&select=school_id&limit=1')) || [])[0];
        if (site) await sb('POST', 'rpc/bump_site_visit', { sid: site.school_id, d: new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10) }, { Prefer: 'return=minimal' });
      }
    } catch (e) {}
    return res.status(200).json({ ok: true });
  }
  const session = verifySessionToken(body.token);
  if (!session) return res.status(401).json({ ok: false, error: 'Session expired. Please log in again.' });
  if (!isFull(session)) return res.status(403).json({ ok: false, error: 'Only the principal / admin can do this.' });
  const sid = String(session.sid || '');
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(sid)) return res.status(401).json({ ok: false, error: 'Invalid session.' });
  const action = String(body.action || '');

  try {
    const school = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=*&limit=1')) || [])[0];
    if (!school || school.has_social !== true) return res.status(403).json({ ok: false, error: 'The School Website comes with Social Media Posts, which is not switched on for this school.' });
    const one = 'school_sites?school_id=eq.' + enc(sid);
    let site = ((await sb('GET', one + '&select=*&limit=1')) || [])[0];

    if (action === 'get') {
      if (!site) {                       // first visit: start from what the ERP already knows
        let slug = slugOf(school.name);
        const taken = ((await sb('GET', 'school_sites?slug=eq.' + enc(slug) + '&select=school_id&limit=1')) || [])[0];
        if (taken) slug = (slug + '-' + sid.slice(-4)).toLowerCase();
        site = ((await sb('POST', 'school_sites', { school_id: sid, slug, phone: str(school.phone, 20), classes: str(school.classes, 80),
          address: [school.city, school.district].filter(Boolean).join(', '), photos: [], highlights: [] })) || [])[0];
      }
      const posts = await latestPosts(sid, 40);
      const choices = [];
      posts.forEach(p => (p.photos || []).slice(0, 4).forEach(u => { if (okUrl(u, postPhotoBase(sid)) && choices.length < 80) choices.push({ url: u, title: p.title || '' }); }));
      return res.status(200).json({ ok: true, site, school: { name: school.name, city: school.city, phone: school.phone },
        logo: await schoolLogo(sid), photo_choices: choices,
        live_url: siteUrl(site), free_url: ERP + '/school/' + enc(site.slug || sid),
        preview_url: ERP + '/school/' + enc(site.slug || sid) + '?preview=' + previewKey(sid) });
    }

    if (action === 'save') {
      const f = body.site || {};
      const patch = { updated_at: new Date().toISOString() };
      ['tagline'].forEach(k => { if (k in f) patch[k] = str(f[k], 120); });
      ['about_en'].forEach(k => { if (k in f) patch[k] = str(f[k], 1500); });
      ['about_ta'].forEach(k => { if (k in f) patch[k] = str(f[k], 2500); });
      ['board', 'classes', 'established', 'timings', 'whatsapp', 'phone'].forEach(k => { if (k in f) patch[k] = str(f[k], 80); });
      if ('address' in f) patch.address = str(f.address, 300);
      if ('email' in f) { const e = str(f.email, 120); if (e && !/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(e)) return res.status(400).json({ ok: false, error: 'Please check the email address.' }); patch.email = e; }
      if ('map_url' in f) { const u = str(f.map_url, 500); if (u && !/^https:\/\/[^\s"'<>]+$/.test(u)) return res.status(400).json({ ok: false, error: 'The map link must start with https://' }); patch.map_url = u; }
      if ('highlights' in f) patch.highlights = (Array.isArray(f.highlights) ? f.highlights : []).map(h => str(h, 80)).filter(Boolean).slice(0, 8);
      if ('photos' in f) patch.photos = (Array.isArray(f.photos) ? f.photos : []).filter(u => okUrl(u, sitePhotoBase(sid))).slice(0, 24);
      if ('show_posts' in f) patch.show_posts = f.show_posts !== false;
      ['show_notices', 'show_toppers', 'show_parent'].forEach(k => { if (k in f) patch[k] = f[k] !== false; });
      ['principal_name', 'principal_role'].forEach(k => { if (k in f) patch[k] = str(f[k], 80); });
      ['principal_msg'].forEach(k => { if (k in f) patch[k] = str(f[k], 2000); });
      ['vision', 'mission'].forEach(k => { if (k in f) patch[k] = str(f[k], 600); });
      if ('principal_photo' in f) patch.principal_photo = okUrl(f.principal_photo, sitePhotoBase(sid)) ? f.principal_photo : '';
      if ('facilities' in f) patch.facilities = cleanList(f.facilities, sid, 12, false);
      if ('achievements' in f) patch.achievements = cleanList(f.achievements, sid, 30, true);
      if ('cbse' in f) patch.cbse = cleanCbse(f.cbse, sid);
      if ('admissions' in f) patch.admissions = cleanAdmissions(f.admissions);
      if ('academics' in f) patch.academics = cleanAcademics(f.academics);
      if ('downloads' in f) patch.downloads = cleanDownloads(f.downloads, sid);
      if ('ta_on' in f) patch.ta_on = f.ta_on === true;
      if ('ta' in f && f.ta && typeof f.ta === 'object') {        // the school's corrections to the Tamil lines
        const m = Object.assign({}, (site && site.ta) || {});
        Object.keys(f.ta).slice(0, 800).forEach(k => { const en = str(k, 2500), t = str(f.ta[k], 4000); if (!en) return; if (t) m[en] = t; else delete m[en]; });
        patch.ta = m;
      }
      if ('video_url' in f) { const u = str(f.video_url, 300); if (u && !youtubeId(u)) return res.status(400).json({ ok: false, error: 'Please paste a YouTube video link (youtube.com or youtu.be).' }); patch.video_url = u; }
      if ('show_gallery' in f) patch.show_gallery = f.show_gallery !== false;
      if ('published' in f) patch.published = f.published === true;
      if ('slug' in f) {
        const s = slugOf(f.slug);
        if (s.length < 3) return res.status(400).json({ ok: false, error: 'The short name needs at least 3 letters.' });
        patch.slug = s;
      }
      if ('domain' in f) {
        const d = cleanDomain(f.domain);
        if (d && (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) || /digismartschool\.com$|vercel\.app$/.test(d))) return res.status(400).json({ ok: false, error: 'Please type only the web address, like arkglobalschool.in' });
        patch.domain = d || null;
      }
      if (patch.published && !((patch.about_en != null ? patch.about_en : site && site.about_en))) return res.status(400).json({ ok: false, error: 'Please add the About text before publishing.' });
      const saved = ((await sb('PATCH', one, patch)) || [])[0];
      return res.status(200).json({ ok: true, site: saved, live_url: siteUrl(saved) });
    }

    if (action === 'ai_write') {
      const f = body.facts || {};
      const facts = { school_name: school.name, town: str(f.town || school.city, 80), curriculum: str(f.board, 80), classes: str(f.classes, 80),
        established: str(f.established, 20), what_the_school_wants_to_say: str(f.notes, 800) };
      return res.status(200).json(Object.assign({ ok: true }, await aiWrite(facts)));
    }

    if (action === 'ai_academics') {
      const f = body.facts || {};
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) throw new Error('The AI key is not set.');
      const facts = { school_name: school.name, curriculum: str(f.board, 80), classes: str(f.classes, 80),
        how_the_school_teaches: str(f.notes, 1000), activities: str(f.beyond, 300) };
      const prompt = 'Write the Academics page of a small Indian school\'s website. Facts (use ONLY these — invent no methods, tools, awards, '
        + 'numbers or activities that are not listed):\n' + JSON.stringify(facts, null, 1) + '\n\nRules: warm, simple English a parent in a Tamil Nadu town '
        + 'understands; no "best", no comparing with other schools, no fees. Reply with JSON only: {"intro": 2 short sentences about how the school teaches, '
        + '"approach": 4 to 6 items [{"title": 2 to 4 words, "text": one sentence under 22 words}] taken from the facts, '
        + '"assessment": 2 short sentences on how children\'s progress is checked and shared with parents (regular class tests, term exams, report cards — '
        + 'keep it general), "beyond": the activities from the facts as short names (empty list if none given)}';
      let out = null;
      for (const m of Array.from(new Set([TEXT_MODEL, FALLBACK_MODEL]))) {
        const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({ model: m, max_tokens: 2000, messages: [{ role: 'user', content: prompt }] }) });
        const raw = await r.text();
        if (r.status === 404 || (r.status === 400 && /model/i.test(raw))) continue;
        if (!r.ok) throw new Error('AI could not write right now (' + r.status + '). Please try again.');
        try { const reply = (JSON.parse(raw).content || []).filter(b => b.type === 'text').map(b => b.text).join('');
          out = JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)); } catch (e) { throw new Error('AI wrote something unreadable. Please press Write again.'); }
        break;
      }
      if (!out) throw new Error('AI is not available right now.');
      const c = cleanAcademics(Object.assign({}, out, { stages: [] }));
      return res.status(200).json({ ok: true, intro: c.intro, approach: c.approach, assessment: c.assessment, beyond: c.beyond });
    }

    if (action === 'ta_list' || action === 'ta_make') {
      const extra = [];
      try {
        (await latestPosts(sid, 9)).forEach(p => extra.push(p.title));
        (await latestNotices(sid)).slice(0, 12).forEach(n => extra.push(n.title));
        (await latestAlbums(sid)).slice(0, 30).forEach(a => extra.push(a.title));
      } catch (e) {}
      const all = TA.collect(site || {}, extra);
      let map = Object.assign({}, (site && site.ta) || {});
      if (action === 'ta_make') {
        const todo = all.filter(s => body.redo === true || !map[s]), t0 = Date.now();
        const apiKey = process.env.ANTHROPIC_API_KEY;
        if (todo.length && !apiKey) throw new Error('The AI key is not set.');
        for (let i = 0; i < todo.length; i += 40) {
          if (Date.now() - t0 > 200000) break;                  // stay inside the server's time limit — the rest on the next press
          const batch = todo.slice(i, i + 40);
          const prompt = 'Translate these lines from a school website in Tamil Nadu into Tamil for parents. Rules: natural, simple everyday Tamil that '
            + 'a parent in a Tamil Nadu town speaks — not word-by-word translation, not old literary Tamil. Keep names of people, the school\'s name, '
            + 'board names (CBSE, NCERT, Samacheer), class names like LKG / UKG, numbers, dates, emails, phone numbers and emoji as they are. '
            + 'Common school words may stay in English where Tamil parents say them in English (for example "smart class", "van"). '
            + 'Keep line breaks. Reply with JSON only: an array of exactly ' + batch.length + ' strings, in the same order.\n\n' + JSON.stringify(batch);
          let out = null;
          for (const m of Array.from(new Set([EDITOR_MODEL, TEXT_MODEL, FALLBACK_MODEL]))) {
            const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
              body: JSON.stringify({ model: m, max_tokens: 16000, messages: [{ role: 'user', content: prompt }] }) });
            const raw = await r.text();
            if (r.status === 404 || (r.status === 400 && /model/i.test(raw))) continue;
            if (!r.ok) throw new Error('AI could not translate right now (' + r.status + '). Please try again.');
            try { const reply = (JSON.parse(raw).content || []).filter(b => b.type === 'text').map(b => b.text).join('');
              out = JSON.parse(reply.slice(reply.indexOf('['), reply.lastIndexOf(']') + 1)); } catch (e) { out = null; }
            break;
          }
          if (!Array.isArray(out) || out.length !== batch.length) throw new Error('AI translation came back incomplete. Please press the button again — finished lines are kept.');
          batch.forEach((en, k) => { const t = str(out[k], 4000); if (t) map[en] = t; });
          await sb('PATCH', one, { ta: map, updated_at: new Date().toISOString() });     // keep progress after every batch
        }
      }
      const items = all.map(en => ({ en, ta: map[en] || '' }));
      return res.status(200).json({ ok: true, items, done: items.filter(x => x.ta).length, total: items.length, ta_on: !!(site && site.ta_on), redo: false });
    }

    if (action === 'photo_upload') {
      const m = String(body.data_url || '').match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/);
      if (!m) return res.status(400).json({ ok: false, error: 'Please choose a photo.' });
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > MAX_PHOTO_BYTES) return res.status(400).json({ ok: false, error: 'The photo is too large.' });
      const ext = m[1] === 'png' ? 'png' : m[1] === 'webp' ? 'webp' : 'jpg';
      const path = sid + '/site/' + crypto.randomUUID() + '.' + ext;
      await storeFile(buf, path, 'image/' + (ext === 'jpg' ? 'jpeg' : ext));
      return res.status(200).json({ ok: true, url: sitePhotoBase(sid) + path.slice(sid.length + 6) });
    }

    if (action === 'photo_pick') {
      const u = String(body.url || '');
      if (!okUrl(u, postPhotoBase(sid)) || okUrl(u, sitePhotoBase(sid))) return res.status(400).json({ ok: false, error: 'That photo cannot be used.' });
      const from = u.slice((SUPABASE_URL + '/storage/v1/object/public/' + BUCKET + '/').length);
      const ext = (from.match(/\.(jpe?g|png|webp)$/i) || ['', 'jpg'])[1].toLowerCase();
      const to = sid + '/site/' + crypto.randomUUID() + '.' + ext;
      await copyFile(from, to);
      return res.status(200).json({ ok: true, url: sitePhotoBase(sid) + to.slice(sid.length + 6) });
    }

    if (action === 'doc_url') {           // a PDF / photo for the CBSE disclosure — the browser uploads it straight to storage
      const ext = { pdf: 'pdf', jpg: 'jpg', jpeg: 'jpg', png: 'png' }[String(body.ext || '').toLowerCase()];
      if (!ext) return res.status(400).json({ ok: false, error: 'Please choose a PDF or a photo (JPG / PNG).' });
      const path = sid + '/site/docs/' + crypto.randomUUID() + '.' + ext;
      const key = getServiceKey();
      const r = await fetch(SUPABASE_URL + '/storage/v1/object/upload/sign/' + BUCKET + '/' + path, {
        method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: '{}' });
      const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch (e) {}
      const signed = d && (d.url || d.signedURL);
      if (!r.ok || !signed) return res.status(500).json({ ok: false, error: 'Could not prepare the upload: ' + t.slice(0, 160) });
      return res.status(200).json({ ok: true, upload_url: SUPABASE_URL + '/storage/v1' + signed, public_url: sitePhotoBase(sid) + path.slice(sid.length + 6),
        content_type: ext === 'pdf' ? 'application/pdf' : 'image/' + (ext === 'jpg' ? 'jpeg' : ext) });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Server error.' });
  }
};
