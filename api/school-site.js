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
//
// Table: school_sites (step-school-website.sql)

const crypto = require('crypto');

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
      + '&class_name=neq.' + encodeURIComponent('Birthday Wishes') + '&select=id,title,caption_en,photos,posted_at,class_name,note&order=posted_at.desc&limit=' + (n || 9))) || [];
    return rows.filter(p => !/^birthday:/.test(p.note || '') && (p.photos || []).some(u => okUrl(u, postPhotoBase(sid))));
  } catch (e) { return []; }
}

// ════════ The website ════════
function shortText(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s\S*$/, '') + '…' : t; }
function niceDate(iso) {
  try { return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }); } catch (e) { return ''; }
}
function para(t) { return String(t || '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean).map(p => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join(''); }

function renderSite(o) {
  const { site, school, logo, posts, sid, preview, url } = o;
  const name = school.name || 'Our School';
  const photos = (site.photos || []).filter(u => okUrl(u, sitePhotoBase(sid)) || okUrl(u, postPhotoBase(sid))).slice(0, 24);
  const hero = photos[0] || (posts[0] && posts[0].photos[0]) || '';
  const phone = str(site.phone || school.phone, 20), wa = waNumber(site.whatsapp || site.phone || school.phone);
  const enquire = ERP + '/enquiry.html?s=' + encodeURIComponent(sid) + '&src=website';
  const address = str(site.address, 300);
  const mapQ = encodeURIComponent(name + ', ' + (address || school.city || ''));
  const mapLink = /^https:\/\//.test(site.map_url || '') && !/["'<>\s]/.test(site.map_url) ? site.map_url : 'https://www.google.com/maps/search/?api=1&query=' + mapQ;
  const facts = [site.board && ['📘', 'Curriculum', site.board], (site.classes || school.classes) && ['🎒', 'Classes', site.classes || school.classes],
    site.established && ['🏫', 'Since', site.established], site.timings && ['🕘', 'School timings', site.timings]].filter(Boolean);
  const hl = (Array.isArray(site.highlights) ? site.highlights : []).map(h => str(h, 80)).filter(Boolean).slice(0, 8);
  const desc = shortText(site.tagline ? site.tagline + '. ' + (site.about_en || '') : (site.about_en || name), 158);
  const ld = { '@context': 'https://schema.org', '@type': 'School', name, url, description: desc,
    telephone: phone || undefined, image: hero || logo || undefined, logo: logo || undefined,
    address: address ? { '@type': 'PostalAddress', streetAddress: address, addressCountry: 'IN' } : undefined };
  const nav = [site.about_en && ['#about', 'About'], photos.length && ['#photos', 'Photos'], site.show_posts !== false && posts.length && ['#news', 'News'], ['#contact', 'Contact']].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)}${site.tagline ? ' — ' + esc(shortText(site.tagline, 60)) : ''}</title>
<meta name="description" content="${esc(desc)}">
${preview ? '<meta name="robots" content="noindex">' : ''}
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(name)}"><meta property="og:description" content="${esc(desc)}">
${hero ? '<meta property="og:image" content="' + esc(hero) + '">' : ''}<meta property="og:url" content="${esc(url)}">
${logo ? '<link rel="icon" href="' + esc(logo) + '">' : ''}
<meta name="theme-color" content="#6B1A1A">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Mukta:wght@400;500;600&family=Noto+Sans+Tamil:wght@400;500&display=swap" rel="stylesheet">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>
:root{--m:#6B1A1A;--m2:#8E2C24;--g:#C9A14A;--g2:#E9D29A;--s:#F7EDE0;--s2:#FBF6EE;--ink:#2B211C;--mut:#6E625A}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;font-family:Mukta,"Segoe UI",Arial,sans-serif;color:var(--ink);background:var(--s2);line-height:1.6;font-size:17px}
a{color:inherit}
img{max-width:100%;display:block}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px}
h1,h2,h3{font-family:Fraunces,Georgia,serif;line-height:1.15;margin:0}
.ta{font-family:"Noto Sans Tamil",Mukta,sans-serif}
.pv{background:#FBF1DC;color:#8A6410;text-align:center;font-size:14px;padding:8px}
header{position:sticky;top:0;z-index:20;background:rgba(251,246,238,.94);backdrop-filter:blur(8px);border-bottom:1px solid #EADBC6}
header .wrap{display:flex;align-items:center;gap:14px;height:68px}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;min-width:0}
.brand img{width:44px;height:44px;border-radius:50%;object-fit:contain;background:#fff;border:1px solid #EADBC6}
.brand b{font-family:Fraunces,Georgia,serif;color:var(--m);font-size:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
nav.top{margin-left:auto;display:flex;gap:22px;align-items:center}
nav.top a{text-decoration:none;color:var(--mut);font-weight:500;font-size:15px}
nav.top a:hover{color:var(--m)}
.btn{display:inline-flex;align-items:center;gap:8px;padding:12px 22px;border-radius:999px;font-weight:600;text-decoration:none;font-size:16px;border:0;cursor:pointer}
.btn.gold{background:var(--g);color:#3A1A0E}.btn.gold:hover{background:#D8B25C}
.btn.line{border:1.5px solid rgba(255,255,255,.7);color:#fff}
.btn.sm{padding:9px 16px;font-size:14px;white-space:nowrap}
.hero{position:relative;min-height:560px;display:flex;align-items:flex-end;color:#fff;background:var(--m) center/cover no-repeat}
.hero:before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(43,12,10,.15) 0%,rgba(43,12,10,.55) 55%,rgba(43,12,10,.92) 100%)}
.hero .wrap{position:relative;padding-top:120px;padding-bottom:64px;width:100%}
.hero .kick{display:inline-block;background:rgba(201,161,74,.95);color:#3A1A0E;font-weight:600;font-size:13px;letter-spacing:.06em;text-transform:uppercase;padding:5px 12px;border-radius:999px;margin-bottom:16px}
.hero h1{font-size:clamp(36px,6vw,64px);max-width:820px}
.hero p.tag{font-size:clamp(18px,2.2vw,22px);max-width:680px;margin:14px 0 26px;color:#F5E6C8}
.hero .acts{display:flex;gap:12px;flex-wrap:wrap}
.facts{background:var(--m);color:#F5E6C8}
.facts .wrap{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0}
.fact{padding:22px 18px;border-left:1px solid rgba(233,210,154,.18)}
.fact:first-child{border-left:0}
.fact small{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--g2)}
.fact b{font-size:18px;color:#fff;font-weight:600}
section{padding:80px 0}
.eyebrow{color:var(--m2);font-weight:600;font-size:13px;letter-spacing:.12em;text-transform:uppercase;margin-bottom:10px}
h2{font-size:clamp(28px,4vw,42px);color:var(--m);margin-bottom:22px}
.about{display:grid;grid-template-columns:1.25fr 1fr;gap:56px;align-items:start}
.about p{margin:0 0 14px;color:#43372F}
.about .ta p{font-size:16px;color:var(--mut)}
.hl{list-style:none;padding:0;margin:26px 0 0;display:grid;grid-template-columns:1fr 1fr;gap:10px 18px}
.hl li{display:flex;gap:10px;align-items:flex-start;font-weight:500}
.hl li:before{content:"";flex:0 0 9px;height:9px;margin-top:9px;border-radius:50%;background:var(--g)}
.about .pic{border-radius:22px;overflow:hidden;aspect-ratio:4/5;background:var(--s);box-shadow:0 18px 40px rgba(107,26,26,.18)}
.about .pic img{width:100%;height:100%;object-fit:cover}
.band{background:var(--s)}
.grid{columns:3 260px;column-gap:14px}
.grid a{display:block;margin:0 0 14px;border-radius:14px;overflow:hidden;break-inside:avoid;background:#EADBC6}
.grid img{width:100%;transition:transform .35s}
.grid a:hover img{transform:scale(1.03)}
.posts{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:20px}
.post{background:#fff;border-radius:18px;overflow:hidden;border:1px solid #EFE3D2;display:flex;flex-direction:column}
.post .ph{aspect-ratio:4/3;background:#EADBC6}
.post .ph img{width:100%;height:100%;object-fit:cover}
.post .bd{padding:16px 18px 20px}
.post time{font-size:13px;color:var(--mut)}
.post h3{font-size:19px;color:var(--m);margin:4px 0 8px}
.post p{margin:0;font-size:15px;color:#4A3F37}
.cta{background:linear-gradient(120deg,var(--m) 0%,var(--m2) 100%);color:#F5E6C8;border-radius:26px;padding:48px;display:flex;gap:28px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.cta h2{color:#fff;margin:0 0 8px}
.cta p{margin:0;max-width:560px}
.contact{display:grid;grid-template-columns:1fr 1.2fr;gap:40px}
.ci{display:flex;gap:14px;padding:16px 0;border-bottom:1px solid #EADBC6}
.ci .ic{flex:0 0 42px;height:42px;border-radius:12px;background:var(--s);display:flex;align-items:center;justify-content:center;font-size:19px}
.ci small{display:block;color:var(--mut);font-size:13px}
.ci a,.ci span{font-weight:600;text-decoration:none}
.map{border-radius:20px;overflow:hidden;min-height:340px;background:var(--s);border:1px solid #EADBC6}
.map iframe{width:100%;height:100%;min-height:340px;border:0}
footer{background:#2B110E;color:#C9B49A;padding:28px 0;font-size:14px}
footer .wrap{display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap}
footer a{color:var(--g2)}
.float{position:fixed;right:16px;bottom:16px;z-index:30;display:flex;flex-direction:column;gap:10px}
.float a{width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(0,0,0,.25);text-decoration:none;font-size:24px}
.float .w{background:#25D366;color:#fff}.float .c{background:var(--g);color:#3A1A0E}
@media(max-width:860px){nav.top a:not(.btn){display:none}.about,.contact{grid-template-columns:1fr;gap:30px}.hl{grid-template-columns:1fr}.hero{min-height:480px}section{padding:56px 0}.cta{padding:32px 24px}.facts .wrap{grid-template-columns:1fr 1fr}.fact{padding:16px 10px;border-left:0}.fact b{font-size:16px}.brand b{font-size:17px}.about .pic{aspect-ratio:4/3}}
</style></head><body>
${preview ? '<div class="pv">👀 Preview — this website is not published yet. Only people with this link can see it.</div>' : ''}
<header><div class="wrap">
  <a class="brand" href="#top">${logo ? '<img src="' + esc(logo) + '" alt="">' : ''}<b>${esc(name)}</b></a>
  <nav class="top">${nav.map(n => '<a href="' + n[0] + '">' + n[1] + '</a>').join('')}<a class="btn gold sm" href="${esc(enquire)}">Enquire</a></nav>
</div></header>

<div class="hero" id="top"${hero ? ' style="background-image:url(\'' + esc(hero) + '\')"' : ''}><div class="wrap">
  <span class="kick">Admissions open</span>
  <h1>${esc(name)}</h1>
  ${site.tagline ? '<p class="tag">' + esc(site.tagline) + '</p>' : '<p class="tag">' + esc([site.board, school.city].filter(Boolean).join(' · ')) + '</p>'}
  <div class="acts"><a class="btn gold" href="${esc(enquire)}">✍️ Enquire for admission</a>${phone ? '<a class="btn line" href="tel:' + esc(digits(phone)) + '">📞 Call ' + esc(phone) + '</a>' : ''}</div>
</div></div>

${facts.length ? '<div class="facts"><div class="wrap">' + facts.map(f => '<div class="fact"><small>' + f[0] + ' ' + esc(f[1]) + '</small><b>' + esc(f[2]) + '</b></div>').join('') + '</div></div>' : ''}

${site.about_en ? `<section id="about"><div class="wrap about">
  <div><div class="eyebrow">About us</div><h2>Welcome to ${esc(name)}</h2>${para(site.about_en)}
    ${site.about_ta ? '<div class="ta">' + para(site.about_ta) + '</div>' : ''}
    ${hl.length ? '<ul class="hl">' + hl.map(h => '<li>' + esc(h) + '</li>').join('') + '</ul>' : ''}</div>
  ${photos[1] || hero ? '<div class="pic"><img src="' + esc(photos[1] || hero) + '" alt="' + esc(name) + '" loading="lazy"></div>' : ''}
</div></section>` : ''}

${photos.length > 1 ? `<section id="photos" class="band"><div class="wrap"><div class="eyebrow">Life at school</div><h2>Our school in pictures</h2>
  <div class="grid">${photos.slice(photos.length > 3 ? 1 : 0).map(u => '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="' + esc(name) + ' photo" loading="lazy"></a>').join('')}</div>
</div></section>` : ''}

${site.show_posts !== false && posts.length ? `<section id="news"><div class="wrap"><div class="eyebrow">What's happening</div><h2>Latest from school</h2>
  <div class="posts">${posts.slice(0, 6).map(p => '<article class="post"><div class="ph"><img src="' + esc(p.photos[0]) + '" alt="' + esc(p.title || name) + '" loading="lazy"></div><div class="bd"><time>' + esc(niceDate(p.posted_at)) + '</time><h3>' + esc(p.title || 'School news') + '</h3><p>' + esc(shortText(p.caption_en, 160)) + '</p></div></article>').join('')}</div>
</div></section>` : ''}

<section style="padding-top:${site.show_posts !== false && posts.length ? '0' : '80px'}"><div class="wrap"><div class="cta">
  <div><h2>Admissions are open</h2><p>Tell us a little about your child and we will call you back to arrange a school visit.</p></div>
  <a class="btn gold" href="${esc(enquire)}">✍️ Enquire for admission</a>
</div></div></section>

<section id="contact" class="band"><div class="wrap contact">
  <div><div class="eyebrow">Visit us</div><h2>Contact</h2>
    ${address ? '<div class="ci"><div class="ic">📍</div><div><small>Address</small><span>' + esc(address) + '</span><br><a href="' + esc(mapLink) + '" target="_blank" rel="noopener" style="font-weight:500;color:var(--m2)">Get directions →</a></div></div>' : ''}
    ${phone ? '<div class="ci"><div class="ic">📞</div><div><small>Phone</small><a href="tel:' + esc(digits(phone)) + '">' + esc(phone) + '</a></div></div>' : ''}
    ${wa ? '<div class="ci"><div class="ic">💬</div><div><small>WhatsApp</small><a href="https://wa.me/' + esc(wa) + '" target="_blank" rel="noopener">Chat with the school office</a></div></div>' : ''}
    ${site.email ? '<div class="ci"><div class="ic">✉️</div><div><small>Email</small><a href="mailto:' + esc(site.email) + '">' + esc(site.email) + '</a></div></div>' : ''}
    ${site.timings ? '<div class="ci"><div class="ic">🕘</div><div><small>School timings</small><span>' + esc(site.timings) + '</span></div></div>' : ''}
  </div>
  <div class="map"><iframe loading="lazy" title="Map" src="https://maps.google.com/maps?q=${mapQ}&z=15&output=embed"></iframe></div>
</div></section>

<footer><div class="wrap"><span>© ${new Date().getFullYear()} ${esc(name)}</span><span>Website by <a href="https://digismartschool.com" target="_blank" rel="noopener">DigiSmart</a></span></div></footer>
<div class="float">${wa ? '<a class="w" href="https://wa.me/' + esc(wa) + '" target="_blank" rel="noopener" aria-label="WhatsApp">💬</a>' : ''}${phone ? '<a class="c" href="tel:' + esc(digits(phone)) + '" aria-label="Call">📞</a>' : ''}</div>
</body></html>`;
}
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
    + '"about_ta": the same meaning in natural Tamil in 1–2 short paragraphs, "highlights": 4 to 6 short points (each under 6 words) taken from the facts}';
  for (const m of Array.from(new Set([TEXT_MODEL, FALLBACK_MODEL]))) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: m, max_tokens: 2500, messages: [{ role: 'user', content: prompt }] })
    });
    const raw = await r.text();
    if (r.status === 404 || (r.status === 400 && /model/i.test(raw))) continue;
    if (!r.ok) throw new Error('AI could not write right now (' + r.status + '). Please try again.');
    try {
      const reply = (JSON.parse(raw).content || []).filter(b => b.type === 'text').map(b => b.text).join('');
      const d = JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1));
      return { tagline: str(d.tagline, 120), about_en: str(d.about_en, 1500), about_ta: str(d.about_ta, 2500),
        highlights: (Array.isArray(d.highlights) ? d.highlights : []).map(h => str(h, 80)).filter(Boolean).slice(0, 8) };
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
      if (q.sitemap) {
        res.setHeader('Content-Type', 'application/xml');
        return res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'
          + esc(siteUrl(site)) + '</loc><lastmod>' + String(site.updated_at || new Date().toISOString()).slice(0, 10) + '</lastmod></url></urlset>');
      }
      const school = ((await sb('GET', 'schools?school_id=eq.' + enc(site.school_id) + '&select=name,phone,classes,city&limit=1')) || [])[0] || {};
      const [logo, posts] = await Promise.all([schoolLogo(site.school_id), site.show_posts !== false ? latestPosts(site.school_id, 9) : []]);
      const html = renderSite({ site, school, logo, posts, sid: site.school_id, preview, url: siteUrl(site) });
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

    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Server error.' });
  }
};
