// DigiSmart ERP — 🌐 School Website: the pages (Dec 2026)
// Home (short previews of every section) + Facilities, Notices and Achievements pages.
// Everything here is made on the server from data that api/school-site.js loads.

const TA = require('./_site-ta');
let LANG = 'en', LOCALE = 'en-IN';                      // set by render() for the page being made
const T = s => LANG === 'ta' ? TA.ui(s) : s;           // for words inside scripts (outside the page text)
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function digits(v) { return String(v || '').replace(/\D/g, ''); }
function waNumber(v) { const d = digits(v); return d.length === 10 ? '91' + d : d; }
function shortText(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s\S*$/, '') + '…' : t; }
function niceDate(iso) {
  try { return new Date(String(iso).length === 10 ? iso + 'T00:00:00+05:30' : iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }); } catch (e) { return ''; }
}
function para(t) { return String(t || '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean).map(p => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join(''); }
const RANK = { 1: '🥇 1st', 2: '🥈 2nd', 3: '🥉 3rd' };
const PAGES = { facilities: 'Facilities', notices: 'Notices', achievements: 'Achievements', 'mandatory-disclosure': 'Mandatory Public Disclosure', admissions: 'Admissions', gallery: 'Gallery', careers: 'Join our team', academics: 'Academics', downloads: 'Downloads' };

const CSS = `
:root{--m:#6B1A1A;--m2:#8E2C24;--g:#C9A14A;--g2:#E9D29A;--s:#F7EDE0;--s2:#FBF6EE;--ink:#2B211C;--mut:#6E625A}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;font-family:Mukta,"Segoe UI",Arial,sans-serif;color:var(--ink);background:var(--s2);line-height:1.6;font-size:17px}
a{color:inherit}img{max-width:100%;display:block}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px}
h1,h2,h3{font-family:Fraunces,Georgia,serif;line-height:1.15;margin:0}
.ta{font-family:"Noto Sans Tamil",Mukta,sans-serif}
.pv{background:#FBF1DC;color:#8A6410;text-align:center;font-size:14px;padding:8px}
header{position:sticky;top:0;z-index:20;background:rgba(251,246,238,.95);backdrop-filter:blur(8px);border-bottom:1px solid #EADBC6}
header .wrap{display:flex;align-items:center;gap:14px;height:68px}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;min-width:0}
.brand img{width:44px;height:44px;border-radius:50%;object-fit:contain;background:#fff;border:1px solid #EADBC6}
.brand b{font-family:Fraunces,Georgia,serif;color:var(--m);font-size:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
nav.top{margin-left:auto;display:flex;gap:20px;align-items:center}
nav.top a{text-decoration:none;color:var(--mut);font-weight:500;font-size:15px}
nav.top a:hover,nav.top a.on{color:var(--m)}
.btn{display:inline-flex;align-items:center;gap:8px;padding:12px 22px;border-radius:999px;font-weight:600;text-decoration:none;font-size:16px;border:0;cursor:pointer}
.btn.gold{background:var(--g);color:#3A1A0E}.btn.gold:hover{background:#D8B25C}
.btn.line{border:1.5px solid rgba(255,255,255,.7);color:#fff}
.btn.out{border:1.5px solid var(--m);color:var(--m);background:transparent}
.btn.sm{padding:9px 16px;font-size:14px;white-space:nowrap}
.hero{position:relative;min-height:560px;display:flex;align-items:flex-end;color:#fff;background:var(--m) center/cover no-repeat}
.hero:before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(43,12,10,.15) 0%,rgba(43,12,10,.55) 55%,rgba(43,12,10,.92) 100%)}
.hero .wrap{position:relative;padding-top:120px;padding-bottom:64px;width:100%}
.hero .kick{display:inline-block;background:rgba(201,161,74,.95);color:#3A1A0E;font-weight:600;font-size:13px;letter-spacing:.06em;text-transform:uppercase;padding:5px 12px;border-radius:999px;margin-bottom:16px}
.hero h1{font-size:clamp(36px,6vw,64px);max-width:820px}
.hero p.tag{font-size:clamp(18px,2.2vw,22px);max-width:680px;margin:14px 0 26px;color:#F5E6C8}
.hero .acts{display:flex;gap:12px;flex-wrap:wrap}
.phead{background:linear-gradient(120deg,var(--m) 0%,var(--m2) 100%);color:#F5E6C8;padding:56px 0 46px}
.phead h1{color:#fff;font-size:clamp(32px,5vw,48px)}
.phead p{margin:8px 0 0;max-width:640px}
.crumb{font-size:14px;margin-bottom:10px}.crumb a{color:var(--g2);text-decoration:none}
.facts{background:var(--m);color:#F5E6C8}
.facts .wrap{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0}
.fact{padding:22px 18px;border-left:1px solid rgba(233,210,154,.18)}
.fact:first-child{border-left:0}
.fact small{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--g2)}
.fact b{font-size:18px;color:#fff;font-weight:600}
section{padding:80px 0}
.eyebrow{color:var(--m2);font-weight:600;font-size:13px;letter-spacing:.12em;text-transform:uppercase;margin-bottom:10px}
h2{font-size:clamp(28px,4vw,42px);color:var(--m);margin-bottom:22px}
.shead{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:22px}
.shead h2{margin:0}
.more{color:var(--m2);font-weight:600;text-decoration:none;white-space:nowrap}
.more:hover{text-decoration:underline}
.about{display:grid;grid-template-columns:1.25fr 1fr;gap:56px;align-items:start}
.about p{margin:0 0 14px;color:#43372F}
.about .ta p{font-size:16px;color:var(--mut)}
.hl{list-style:none;padding:0;margin:26px 0 0;display:grid;grid-template-columns:1fr 1fr;gap:10px 18px}
.hl li{display:flex;gap:10px;align-items:flex-start;font-weight:500}
.hl li:before{content:"";flex:0 0 9px;height:9px;margin-top:9px;border-radius:50%;background:var(--g)}
.about .pic{border-radius:22px;overflow:hidden;aspect-ratio:4/5;background:var(--s);box-shadow:0 18px 40px rgba(107,26,26,.18)}
.about .pic img{width:100%;height:100%;object-fit:cover}
.band{background:var(--s)}
.msg{display:grid;grid-template-columns:220px 1fr;gap:40px;align-items:start;background:#fff;border:1px solid #EFE3D2;border-radius:24px;padding:36px}
.msg .ph{width:220px;aspect-ratio:4/5;border-radius:18px;overflow:hidden;background:var(--s)}
.msg .ph img{width:100%;height:100%;object-fit:cover}
.msg .q{font-family:Fraunces,Georgia,serif;font-size:60px;line-height:.6;color:var(--g);height:30px}
.msg p{margin:0 0 12px;color:#43372F}
.msg .who b{display:block;color:var(--m);font-size:18px}.msg .who span{color:var(--mut);font-size:15px}
.vm{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:22px}
.vm div{background:#fff;border:1px solid #EFE3D2;border-radius:20px;padding:26px 28px}
.vm h3{color:var(--m);font-size:22px;margin-bottom:8px}.vm p{margin:0;color:#43372F}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:20px;align-items:start}
.card.noimg{border-top:4px solid var(--g)}
.card{background:#fff;border-radius:18px;overflow:hidden;border:1px solid #EFE3D2;display:flex;flex-direction:column}
.card .ph{aspect-ratio:4/3;background:#EADBC6}
.card .ph img{width:100%;height:100%;object-fit:cover}
.card .bd{padding:16px 18px 20px}
.card time,.card .tag2{font-size:13px;color:var(--mut)}
.card h3{font-size:19px;color:var(--m);margin:4px 0 8px}
.card p{margin:0;font-size:15px;color:#4A3F37}
.card.noimg .bd{padding-top:22px}
.nlist{display:flex;flex-direction:column;gap:14px}
.note{display:flex;gap:18px;background:#fff;border:1px solid #EFE3D2;border-radius:18px;padding:16px;align-items:center}
.note .dt{flex:0 0 74px;height:74px;border-radius:14px;background:var(--m);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1}
.note .dt b{font-size:26px;font-family:Fraunces,Georgia,serif}.note .dt span{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--g2)}
.note .dt.up{background:var(--g);color:#3A1A0E}.note .dt.up span{color:#5A3A10}
.note h3{font-size:19px;color:var(--m);margin:0 0 4px}.note p{margin:0;font-size:15px;color:#4A3F37}
.note img{width:120px;height:90px;object-fit:cover;border-radius:12px;margin-left:auto;flex:0 0 120px}
.badge{display:inline-block;background:#FBF1DC;color:#8A6410;font-size:12px;font-weight:600;padding:2px 10px;border-radius:999px;margin-left:6px;vertical-align:middle}
.tops{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px}
.top{background:#fff;border:1px solid #EFE3D2;border-radius:18px;padding:18px 20px}
.top h3{font-size:18px;color:var(--m);margin-bottom:10px}
.top li{list-style:none;padding:6px 0;border-top:1px dashed #EADBC6;display:flex;gap:10px}
.top li:first-child{border-top:0}.top ul{margin:0;padding:0}
.top li span{flex:0 0 76px;font-weight:600;color:var(--m2);font-size:15px}
.grid{columns:3 260px;column-gap:14px}
.grid a{display:block;margin:0 0 14px;border-radius:14px;overflow:hidden;break-inside:avoid;background:#EADBC6}
.grid img{width:100%;transition:transform .35s}.grid a:hover img{transform:scale(1.03)}
.cta{background:linear-gradient(120deg,var(--m) 0%,var(--m2) 100%);color:#F5E6C8;border-radius:26px;padding:48px;display:flex;gap:28px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.cta h2{color:#fff;margin:0 0 8px}.cta p{margin:0;max-width:560px}
.contact{display:grid;grid-template-columns:1fr 1.2fr;gap:40px}
.ci{display:flex;gap:14px;padding:16px 0;border-bottom:1px solid #EADBC6}
.ci .ic{flex:0 0 42px;height:42px;border-radius:12px;background:var(--s);display:flex;align-items:center;justify-content:center;font-size:19px}
.ci small{display:block;color:var(--mut);font-size:13px}
.ci a,.ci span{font-weight:600;text-decoration:none}
.map{border-radius:20px;overflow:hidden;min-height:340px;background:var(--s);border:1px solid #EADBC6}
.map iframe{width:100%;height:100%;min-height:340px;border:0}
.says{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:20px;align-items:start}
.say{background:#fff;border:1px solid #EFE3D2;border-radius:20px;padding:26px 26px 22px;position:relative}
.say:before{content:"“";position:absolute;top:-6px;left:18px;font-family:Fraunces,Georgia,serif;font-size:80px;color:var(--g);line-height:1}
.say p{margin:18px 0 14px;font-size:16px;color:#43372F;white-space:pre-line}
.say b{display:block;color:var(--m)}.say span{font-size:14px;color:var(--mut)}
.empty{color:var(--mut);background:#fff;border:1px dashed #EADBC6;border-radius:18px;padding:28px;text-align:center}
footer{background:#2B110E;color:#C9B49A;padding:28px 0;font-size:14px}
footer .wrap{display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap}
footer a{color:var(--g2);text-decoration:none}footer nav{display:flex;gap:16px;flex-wrap:wrap}
.float{position:fixed;right:16px;bottom:16px;z-index:30;display:flex;flex-direction:column;gap:10px}
.float a{width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(0,0,0,.25);text-decoration:none;font-size:24px}
.float .w{background:#25D366;color:#fff}.float .c{background:var(--g);color:#3A1A0E}
.menu-btn{display:none;margin-left:auto;background:none;border:1px solid #EADBC6;border-radius:10px;padding:7px 11px;font-size:20px;color:var(--m);cursor:pointer}
@media(max-width:900px){
  .menu-btn{display:block}
  nav.top{display:none;position:absolute;top:68px;left:0;right:0;background:var(--s2);flex-direction:column;align-items:stretch;gap:0;padding:8px 20px 16px;border-bottom:1px solid #EADBC6;box-shadow:0 10px 20px rgba(0,0,0,.08)}
  nav.top.open{display:flex}
  nav.top a{padding:11px 0;border-bottom:1px solid #F0E4D3;font-size:16px}
  nav.top a.btn{margin-top:10px;justify-content:center;border:0}
  .about,.contact{grid-template-columns:1fr;gap:30px}.hl{grid-template-columns:1fr}
  .hero{min-height:480px}section{padding:56px 0}.cta{padding:32px 24px}
  .facts .wrap{grid-template-columns:1fr 1fr}.fact{padding:16px 10px;border-left:0}.fact b{font-size:16px}
  .brand b{font-size:17px}.about .pic{aspect-ratio:4/3}
  .msg{grid-template-columns:1fr;padding:24px;gap:20px}.msg .ph{width:150px}
  .vm{grid-template-columns:1fr}
  .note{flex-wrap:wrap}.note img{width:100%;height:auto;aspect-ratio:16/9;flex-basis:100%;margin-left:0}
}
/* Admissions + Gallery (Dec 2026) */
.steps{list-style:none;padding:0;margin:0;display:grid;gap:14px;counter-reset:st}
.steps li{counter-increment:st;display:flex;gap:16px;align-items:flex-start;background:#fff;border:1px solid #EFE3D2;border-radius:16px;padding:16px 18px;font-size:17px}
.steps li:before{content:counter(st);flex:0 0 38px;height:38px;border-radius:50%;background:#6B1A1A;color:#F5E6C8;display:flex;align-items:center;justify-content:center;font-weight:700}
.adm2{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:44px}
.box{background:#fff;border:1px solid #EFE3D2;border-radius:18px;padding:22px 24px}
.box h2{font-size:24px;margin:0 0 12px}
.ages{width:100%;border-collapse:collapse;font-size:16px}.ages td{padding:9px 4px;border-bottom:1px solid #F1E7D8}.ages td:first-child{font-weight:600;color:#6B1A1A;width:40%}
.docs{list-style:none;padding:0;margin:0}.docs li{padding:8px 0 8px 30px;position:relative;border-bottom:1px solid #F1E7D8}.docs li:before{content:'✓';position:absolute;left:4px;color:#2E7D32;font-weight:700}
.faq details{background:#fff;border:1px solid #EFE3D2;border-radius:14px;padding:14px 18px;margin-top:10px}
.faq summary{cursor:pointer;font-weight:600;font-size:17px;color:#3A2A22}.faq p{margin:10px 0 0;color:#5C534B}
.yr{display:inline-block;background:#C9A84C;color:#3D0C0C;font-weight:700;border-radius:999px;padding:4px 14px;font-size:14px;margin-bottom:10px}
.albums{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:20px;align-items:start}
.album{display:flex;flex-direction:column;width:100%;background:#fff;border:1px solid #EFE3D2;border-radius:18px;overflow:hidden;cursor:pointer;text-align:left;padding:0;font:inherit;color:inherit}
.album .cv{aspect-ratio:4/3;background:#EADBC6;position:relative}.album .cv img{width:100%;height:100%;object-fit:cover;display:block}
.album .cv span{position:absolute;right:10px;bottom:10px;background:rgba(0,0,0,.6);color:#fff;font-size:13px;border-radius:999px;padding:3px 10px}
.album .bd{padding:12px 16px}.album h3{font-size:17px;margin:0 0 4px}.album time{font-size:13px;color:#8A7F76}
.lb{position:fixed;inset:0;background:rgba(20,8,8,.94);z-index:50;display:none;align-items:center;justify-content:center;flex-direction:column;padding:20px}
.lb.on{display:flex}.lb img{max-width:100%;max-height:78vh;border-radius:10px}
.lb .cap{color:#F5E6C8;margin-top:12px;font-size:15px;text-align:center}
.lb button{position:absolute;background:rgba(255,255,255,.14);color:#fff;border:0;font-size:28px;width:52px;height:52px;border-radius:50%;cursor:pointer}
.lb .x{top:16px;right:16px}.lb .pv{left:14px;top:50%}.lb .nx{right:14px;top:50%}
@media(max-width:760px){.adm2{grid-template-columns:1fr}.steps li{font-size:16px}}
/* Tamil / English (Dec 2026) */
a.lng{margin-left:14px;border:1.5px solid #6B1A1A;color:#6B1A1A;border-radius:999px;padding:6px 14px;font-weight:600;font-size:14px;text-decoration:none;white-space:nowrap;background:#fff}
html[lang=ta] body{font-family:'Mukta','Noto Sans Tamil',sans-serif}
html[lang=ta] h1,html[lang=ta] h2,html[lang=ta] h3{font-family:'Fraunces','Noto Sans Tamil',serif;line-height:1.3}
html[lang=ta] nav.top a{font-size:14px}html[lang=ta] nav.top{gap:14px}
@media(max-width:900px){a.lng{margin-left:8px;padding:5px 11px}}
html[lang=ta] nav.top a{white-space:nowrap}
@media(max-width:1240px){
  html[lang=ta] .menu-btn{display:block}
  html[lang=ta] nav.top{display:none;position:absolute;top:68px;left:0;right:0;background:var(--s2);flex-direction:column;align-items:stretch;gap:0;padding:8px 20px 16px;border-bottom:1px solid #EADBC6;box-shadow:0 10px 20px rgba(0,0,0,.08);border-radius:0}
  html[lang=ta] nav.top.open{display:flex}
  html[lang=ta] nav.top a{padding:11px 0;border-bottom:1px solid #F0E4D3;font-size:16px}
  html[lang=ta] nav.top a.btn{margin-top:10px;justify-content:center;border:0}
  html[lang=ta] a.lng{margin-left:8px}
}
/* Video + Downloads (Dec 2026) */
.video{position:relative;aspect-ratio:16/9;border-radius:20px;overflow:hidden;background:#000;box-shadow:0 20px 40px rgba(61,12,12,.18);max-width:900px}
.video iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.dl{display:flex;flex-direction:column;gap:10px;max-width:820px}
.dl a{display:flex;gap:16px;align-items:center;background:#fff;border:1px solid #EFE3D2;border-radius:14px;padding:14px 18px;text-decoration:none;color:inherit}
.dl a:hover{border-color:#C9A84C}.dl .ic{font-size:26px}.dl b{display:block;font-size:17px}.dl small{color:#8A7F76;font-size:14px}.dl .go{margin-left:auto;color:#6B1A1A;font-weight:600;white-space:nowrap}
/* Academics (Dec 2026) */
.ways{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:18px;margin-top:10px}
.way{background:#fff;border:1px solid #EFE3D2;border-radius:18px;padding:20px 22px;border-top:4px solid #C9A84C}
.way h3{margin:0 0 6px;font-size:18px}.way p{margin:0;color:#5C534B;font-size:15px}
.stages{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:18px;margin-top:10px}
.stage{background:#fff;border:1px solid #EFE3D2;border-radius:18px;padding:20px 22px}
.stage h3{margin:0;font-size:20px;color:#6B1A1A}.stage small{color:#8A7F76;font-size:14px}
.stage ul{list-style:none;padding:0;margin:12px 0 0;display:flex;flex-wrap:wrap;gap:6px}
.stage li{background:#F6E7C8;color:#4A3F38;border-radius:999px;padding:4px 12px;font-size:14px}
.beyond{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}.beyond span{background:#fff;border:1px solid #EADBC6;border-radius:999px;padding:8px 16px;font-size:16px}
.facts2{display:flex;flex-wrap:wrap;gap:14px;margin:6px 0 10px}.facts2 div{background:#fff;border:1px solid #EFE3D2;border-radius:14px;padding:12px 18px}
.facts2 small{display:block;color:#8A7F76;font-size:13px}.facts2 b{font-size:18px;color:#6B1A1A}
/* Careers (Dec 2026) */
.jobs{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:18px;margin-top:10px}
.job{background:#fff;border:1px solid #EFE3D2;border-radius:18px;padding:20px 22px;display:flex;flex-direction:column;gap:8px}
.job h3{margin:0;font-size:20px}.job .tag{align-self:flex-start;background:#F6E7C8;color:#6B1A1A;font-size:12px;font-weight:700;border-radius:999px;padding:3px 10px}
.job p{margin:0;color:#5C534B;font-size:15px}.job .btn{align-self:flex-start;margin-top:6px}
.apply{background:#fff;border:1px solid #EFE3D2;border-radius:20px;padding:26px;margin-top:40px;max-width:760px}
.apply h2{font-size:26px;margin:0 0 6px}.apply .g{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px}
.apply label{display:block;font-size:14px;font-weight:600;color:#4A3F38}.apply .full{grid-column:1/-1}
.apply input,.apply select,.apply textarea{width:100%;margin-top:6px;padding:11px 12px;border:1px solid #DCCDB8;border-radius:10px;font:inherit;font-size:16px;background:#FFFCF8;box-sizing:border-box}
.apply .hp{position:absolute;left:-9999px}.apply .ok{background:#E6F2E8;color:#1E5E2A;border-radius:12px;padding:16px;font-size:16px;margin-top:14px}
.apply .err{color:#A32D2D;font-size:14px;margin-top:10px}
@media(max-width:640px){.apply .g{grid-template-columns:1fr}.apply{padding:18px}}
/* CBSE Mandatory Public Disclosure (Dec 2026) */
.mpd-bar{background:#F6E7C8;border-bottom:1px solid #E5CF9F;font-size:14px}
.mpd-bar .wrap{display:flex;justify-content:center;align-items:center;gap:10px;padding:8px 20px;flex-wrap:wrap}
.mpd-bar a{color:#6B1A1A;font-weight:700;text-decoration:none;border:2px solid #6B1A1A;border-radius:999px;padding:4px 14px;background:#fff}
.mpd h2{font-size:22px;margin:34px 0 10px}
.mpd table{width:100%;border-collapse:collapse;background:#fff;font-size:15px}
.mpd th,.mpd td{border:1px solid #DCCDB8;padding:9px 11px;text-align:left;vertical-align:top}
.mpd th{background:#F3E7D3;font-size:13px;text-transform:uppercase;letter-spacing:.02em}
.mpd td.n{width:56px;text-align:center;color:#6E625A}
.mpd .na{color:#9B8F85}
.mpd .tw{overflow-x:auto;-webkit-overflow-scrolling:touch}
@media(max-width:640px){.mpd table{font-size:13px}.mpd th,.mpd td{padding:7px 8px}.mpd td.n{width:34px}}
.mpd .note{background:#FFF8EC;border:1px solid #EADBC6;border-radius:10px;padding:12px 14px;font-size:13px;margin-top:10px;color:#5C534B}
.mpd .tools{display:flex;gap:10px;flex-wrap:wrap;margin-top:6px}
@media print{header,footer,.float,.mpd-bar,.mpd .tools,.crumb,.pv{display:none!important}.phead{padding:10px 0!important;background:none!important;color:#000!important}.mpd th{background:#eee!important}}
`;

// ── Pieces shared by every page ──
function common(o) {
  const { site, school, sid, erp } = o;
  const name = school.name || 'Our School';
  const phone = str(site.phone || school.phone, 20);
  const address = str(site.address, 300);
  const mapQ = encodeURIComponent(name + ', ' + (address || school.city || ''));
  return {
    name, phone, address, mapQ,
    wa: waNumber(site.whatsapp || site.phone || school.phone),
    enquire: erp + '/enquiry.html?s=' + encodeURIComponent(sid) + '&src=website',
    parent: erp + '/parent/index.html?school=' + encodeURIComponent(sid),
    mapLink: /^https:\/\/[^\s"'<>]+$/.test(site.map_url || '') ? site.map_url : 'https://www.google.com/maps/search/?api=1&query=' + mapQ
  };
}
function yearsLine(est) {
  const y = parseInt(String(est || '').match(/\d{4}/) || '', 10);
  const now = new Date().getFullYear();
  if (!y || y < 1800 || y > now) return est ? str(est, 20) : '';
  const n = now - y;
  return n >= 1 ? n + '+ years · since ' + y : 'Since ' + y;
}

function layout(o, page, title, desc, body) {
  const { site, logo, preview, link, canonical, hero } = o;
  const c = common(o);
  const nav = [['home', 'Home'], site.about_en && ['about', 'About'], o.acad && ['academics', 'Academics'], o.facilities.length && ['facilities', 'Facilities'],
    o.adm && ['admissions', 'Admissions'], o.showNotices && ['notices', 'Notices'], o.showAchievements && ['achievements', 'Achievements'],
    o.showGallery && ['gallery', 'Gallery'], ['contact', 'Contact']].filter(Boolean);
  const mpdLink = o.cbse ? link('mandatory-disclosure') : '';
  // With many pages the top menu would not fit: About and Contact (parts of the home page) then stay in the footer only
  const topNav = nav.length > 7 ? nav.filter(n => n[0] !== 'about' && n[0] !== 'contact') : nav;
  const navLink = k => k === 'about' || k === 'contact' ? link('home') + '#' + k : link(k);
  const ld = { '@context': 'https://schema.org', '@type': 'School', name: c.name, url: canonical(''), description: desc,
    telephone: c.phone || undefined, image: hero || logo || undefined, logo: logo || undefined,
    address: c.address ? { '@type': 'PostalAddress', streetAddress: c.address, addressCountry: 'IN' } : undefined };
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${preview ? '<meta name="robots" content="noindex">' : ''}
<link rel="canonical" href="${esc(canonical(page === 'home' ? '' : page))}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
${hero ? '<meta property="og:image" content="' + esc(hero) + '">' : ''}<meta property="og:url" content="${esc(canonical(page === 'home' ? '' : page))}">
${logo ? '<link rel="icon" href="' + esc(logo) + '">' : ''}
<meta name="theme-color" content="#6B1A1A">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Mukta:wght@400;500;600&family=Noto+Sans+Tamil:wght@400;500&display=swap" rel="stylesheet">
${page === 'home' ? '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>' : ''}
<style>${CSS}</style></head><body>
${preview ? '<div class="pv">👀 Preview — this website is not published yet. Only people with this link can see it.</div>' : ''}
<header><div class="wrap">
  <a class="brand" href="${esc(link('home'))}">${logo ? '<img src="' + esc(logo) + '" alt="">' : ''}<b>${esc(c.name)}</b></a>
  <button class="menu-btn" aria-label="Menu" onclick="document.querySelector('nav.top').classList.toggle('open')">☰</button>
  <nav class="top" onclick="if(event.target.tagName==='A')this.classList.remove('open')">${topNav.map(n => '<a href="' + esc(navLink(n[0])) + '"' + (n[0] === page ? ' class="on"' : '') + '>' + n[1] + '</a>').join('')}
    ${o.showParent ? '<a href="' + esc(c.parent) + '" target="_blank" rel="noopener">Parent login</a>' : ''}
    <a class="btn gold sm" href="${esc(c.enquire)}">Enquire</a></nav>
  ${o.langLink ? '<a class="lng" href="' + esc(o.langLink(page)) + '" lang="' + (LANG === 'ta' ? 'en' : 'ta') + '">' + (LANG === 'ta' ? 'English' : 'தமிழ்') + '</a>' : ''}
</div></header>
${mpdLink && page !== 'mandatory-disclosure' ? '<div class="mpd-bar"><div class="wrap"><span>CBSE</span><a href="' + esc(mpdLink) + '">📄 Mandatory Public Disclosure</a></div></div>' : ''}
${body}
<footer><div class="wrap"><span>© ${new Date().getFullYear()} ${esc(c.name)}</span>
  <nav>${nav.map(n => '<a href="' + esc(navLink(n[0])) + '">' + n[1] + '</a>').join('')}${o.downloads ? '<a href="' + esc(link('downloads')) + '">Downloads</a>' : ''}${o.careers ? '<a href="' + esc(link('careers')) + '">Join our team</a>' : ''}${mpdLink ? '<a href="' + esc(mpdLink) + '">Mandatory Public Disclosure</a>' : ''}${o.showParent ? '<a href="' + esc(c.parent) + '" target="_blank" rel="noopener">Parent login</a>' : ''}</nav>
  <span>Website by <a href="https://digismartschool.com" target="_blank" rel="noopener">DigiSmart</a></span></div></footer>
${preview ? '' : '<script>try{if(!sessionStorage.getItem("ds_v")){sessionStorage.setItem("ds_v","1");fetch("/api/school-site",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"visit",s:' + JSON.stringify(String(o.sid)).replace(/</g, '\\u003c') + '}),keepalive:true}).catch(function(){})}}catch(e){}</script>'}
<div class="float">${c.wa ? '<a class="w" href="https://wa.me/' + esc(c.wa) + '" target="_blank" rel="noopener" aria-label="WhatsApp">💬</a>' : ''}${c.phone ? '<a class="c" href="tel:' + esc(digits(c.phone)) + '" aria-label="Call">📞</a>' : ''}</div>
</body></html>`;
}

// ── Section pieces ──
function noticeItem(n, today) {
  const d = n.date ? new Date(n.date + 'T00:00:00+05:30') : null;
  const day = d ? d.toLocaleDateString(LOCALE, { day: 'numeric', timeZone: 'Asia/Kolkata' }) : '';
  const mon = d ? d.toLocaleDateString(LOCALE, { month: 'short', timeZone: 'Asia/Kolkata' }) : '';
  const up = n.date && n.date >= today;
  return '<article class="note"><div class="dt' + (up ? ' up' : '') + '"><b>' + esc(day) + '</b><span>' + esc(mon) + '</span></div>'
    + '<div><h3>' + esc(n.title || 'Notice') + (up ? '<span class="badge">Coming up</span>' : '') + '</h3>'
    + '<p>' + esc(shortText(n.text, 220)) + '</p></div>'
    + (n.photo ? '<img src="' + esc(n.photo) + '" alt="" loading="lazy">' : '') + '</article>';
}
function topperBox(cl) {
  return '<div class="top"><h3>' + esc(/^class\b/i.test(cl.class) || /kg/i.test(cl.class) ? cl.class : 'Class ' + cl.class) + '</h3><ul>'
    + cl.toppers.map(t => '<li><span>' + (RANK[t.rank] || t.rank) + '</span>' + esc(t.name) + '</li>').join('') + '</ul></div>';
}
function achCard(a) {
  return '<article class="card' + (a.photo ? '' : ' noimg') + '">' + (a.photo ? '<div class="ph"><img src="' + esc(a.photo) + '" alt="" loading="lazy"></div>' : '')
    + '<div class="bd">' + (a.date ? '<time>' + esc(niceDate(a.date)) + '</time>' : '') + '<h3>' + esc(a.title) + '</h3>' + (a.text ? '<p>' + esc(a.text) + '</p>' : '') + '</div></article>';
}
function facCard(f) {
  return '<article class="card' + (f.photo ? '' : ' noimg') + '">' + (f.photo ? '<div class="ph"><img src="' + esc(f.photo) + '" alt="' + esc(f.title) + '" loading="lazy"></div>' : '')
    + '<div class="bd"><h3>' + esc(f.title) + '</h3>' + (f.text ? '<p>' + esc(f.text) + '</p>' : '') + '</div></article>';
}
function ctaBlock(c, top, o) {
  o = o || {};
  return '<section style="padding-top:' + (top ? '80px' : '0') + '"><div class="wrap"><div class="cta"><div><h2>Admissions are open</h2>'
    + '<p>Tell us a little about your child and we will call you back to arrange a school visit.</p></div>'
    + '<div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn gold" href="' + esc(c.enquire) + '">✍️ Enquire for admission</a>'
    + (o.visitLink ? '<a class="btn line" href="' + esc(o.visitLink) + '">🏫 Book a school visit</a>' : '')
    + (o.adm && o.page !== 'admissions' && o.link ? '<a class="btn line" href="' + esc(o.link('admissions')) + '">📋 How to join</a>' : '') + '</div></div></div></section>';
}
function pageHead(o, title, sub) {
  return '<div class="phead"><div class="wrap"><div class="crumb"><a href="' + esc(o.link('home')) + '">Home</a> › ' + esc(title) + '</div>'
    + '<h1>' + esc(title) + '</h1>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div></div>';
}

// ════════ Home ════════
function home(o) {
  const { site, school, posts, photos, hero, link, notices, toppers, today } = o;
  const c = common(o);
  const facts = [site.board && ['📘', 'Curriculum', site.board], (site.classes || school.classes) && ['🎒', 'Classes', site.classes || school.classes],
    site.established && ['🏫', 'Years of service', yearsLine(site.established)], site.timings && ['🕘', 'School timings', site.timings]].filter(f => f && f[2]);
  const hl = (Array.isArray(site.highlights) ? site.highlights : []).map(h => str(h, 80)).filter(Boolean).slice(0, 8);
  const up = notices.filter(n => n.date && n.date >= today).sort((a, b) => a.date < b.date ? -1 : 1);
  const homeNotices = up.concat(notices.filter(n => !(n.date && n.date >= today))).slice(0, 3);
  const firstTops = (toppers && toppers.classes || []).map(cl => ({ class: cl.class, toppers: cl.toppers.filter(t => t.rank === 1) })).filter(cl => cl.toppers.length).slice(0, 6);
  const ach = o.achievements.slice(0, 3);
  const hasMsg = site.principal_msg || site.vision || site.mission;
  const desc = shortText(site.tagline ? site.tagline + '. ' + (site.about_en || '') : (site.about_en || c.name), 158);

  const body = `
<div class="hero"${hero ? ' style="background-image:url(\'' + esc(hero) + '\')"' : ''}><div class="wrap">
  <span class="kick">Admissions open</span>
  <h1>${esc(c.name)}</h1>
  <p class="tag">${esc(site.tagline || [site.board, school.city].filter(Boolean).join(' · '))}</p>
  <div class="acts"><a class="btn gold" href="${esc(c.enquire)}">✍️ Enquire for admission</a>${o.visitLink ? '<a class="btn line" href="' + esc(o.visitLink) + '">🏫 Book a school visit</a>' : ''}${c.phone ? '<a class="btn line" href="tel:' + esc(digits(c.phone)) + '">📞 Call ' + esc(c.phone) + '</a>' : ''}</div>
</div></div>
${facts.length ? '<div class="facts"><div class="wrap">' + facts.map(f => '<div class="fact"><small>' + f[0] + ' ' + esc(f[1]) + '</small><b>' + esc(f[2]) + '</b></div>').join('') + '</div></div>' : ''}

${site.about_en ? `<section id="about"><div class="wrap about">
  <div><div class="eyebrow">About us</div><h2>Welcome to ${esc(c.name)}</h2>${para(site.about_en)}
    ${site.about_ta ? '<div class="ta">' + para(site.about_ta) + '</div>' : ''}
    ${hl.length ? '<ul class="hl">' + hl.map(h => '<li>' + esc(h) + '</li>').join('') + '</ul>' : ''}</div>
  ${photos[1] || hero ? '<div class="pic"><img src="' + esc(photos[1] || hero) + '" alt="' + esc(c.name) + '" loading="lazy"></div>' : ''}
</div></section>` : ''}

${o.video ? `<section id="video"><div class="wrap"><div class="eyebrow">Take a tour</div><h2>See our school</h2>
  <div class="video"><iframe loading="lazy" title="${esc(c.name)} video" src="https://www.youtube-nocookie.com/embed/${esc(o.video)}?rel=0" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>
</div></section>` : ''}

${hasMsg ? `<section class="band"><div class="wrap">
  ${site.principal_msg ? `<div class="eyebrow">A message to parents</div><h2>From the ${esc(site.principal_role || 'Principal')}</h2>
  <div class="msg">${site.principal_photo ? '<div class="ph"><img src="' + esc(site.principal_photo) + '" alt="' + esc(site.principal_name || '') + '" loading="lazy"></div>' : ''}
    <div${site.principal_photo ? '' : ' style="grid-column:1/-1"'}><div class="q">“</div>${para(site.principal_msg)}
      ${site.principal_name ? '<div class="who"><b>' + esc(site.principal_name) + '</b><span>' + esc(site.principal_role || 'Principal') + ', ' + esc(c.name) + '</span></div>' : ''}</div></div>` : ''}
  ${site.vision || site.mission ? '<div class="vm"' + (site.principal_msg ? '' : ' style="margin-top:0"') + '>' + (site.vision ? '<div><h3>Our Vision</h3>' + para(site.vision) + '</div>' : '') + (site.mission ? '<div><h3>Our Mission</h3>' + para(site.mission) + '</div>' : '') + '</div>' : ''}
</div></section>` : ''}

${o.facilities.length ? `<section id="facilities"><div class="wrap">
  <div class="shead"><div><div class="eyebrow">Our campus</div><h2>Facilities</h2></div>${o.facilities.length > 3 ? '<a class="more" href="' + esc(link('facilities')) + '">See all facilities →</a>' : ''}</div>
  <div class="cards">${o.facilities.slice(0, 3).map(facCard).join('')}</div>
</div></section>` : ''}

${o.showNotices && homeNotices.length ? `<section class="band" id="notices"><div class="wrap">
  <div class="shead"><div><div class="eyebrow">For parents</div><h2>Notices</h2></div><a class="more" href="${esc(link('notices'))}">All notices →</a></div>
  <div class="nlist">${homeNotices.map(n => noticeItem(n, today)).join('')}</div>
</div></section>` : ''}

${o.showAchievements && (firstTops.length || ach.length) ? `<section id="achievements"><div class="wrap">
  <div class="shead"><div><div class="eyebrow">Proud moments</div><h2>Achievements</h2></div><a class="more" href="${esc(link('achievements'))}">See all achievements →</a></div>
  ${firstTops.length ? '<h3 style="color:var(--m2);font-size:20px;margin-bottom:14px">Class toppers — ' + esc(toppers.exam) + '</h3><div class="tops">' + firstTops.map(topperBox).join('') + '</div>' : ''}
  ${ach.length ? '<div class="cards" style="margin-top:' + (firstTops.length ? '26px' : '0') + '">' + ach.map(achCard).join('') + '</div>' : ''}
</div></section>` : ''}

${(o.words || []).length ? `<section id="parents"><div class="wrap"><div class="eyebrow">From our families</div><h2>What parents say</h2>
  <div class="says">${o.words.map(w => '<figure class="say" style="margin:0"><p>' + esc(w.text) + '</p><figcaption><b>' + esc(w.name) + '</b>' + (w.cls ? '<span>Parent, ' + esc(w.cls) + '</span>' : '') + '</figcaption></figure>').join('')}</div>
</div></section>` : ''}

${photos.length > 1 ? `<section id="photos" class="band"><div class="wrap"><div class="eyebrow">Life at school</div><h2>Our school in pictures</h2>
  <div class="grid">${photos.slice(photos.length > 3 ? 1 : 0).map(u => '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="' + esc(c.name) + ' photo" loading="lazy"></a>').join('')}</div>
</div></section>` : ''}

${site.show_posts !== false && posts.length ? `<section id="news"><div class="wrap"><div class="eyebrow">What's happening</div><h2>Latest from school</h2>
  <div class="cards">${posts.slice(0, 6).map(p => '<article class="card"><div class="ph"><img src="' + esc(p.photos[0]) + '" alt="' + esc(p.title || c.name) + '" loading="lazy"></div><div class="bd"><time>' + esc(niceDate(p.posted_at)) + '</time><h3>' + esc(p.title || 'School news') + '</h3><p>' + esc(shortText(p.caption_en, 160)) + '</p></div></article>').join('')}</div>
</div></section>` : ''}

${ctaBlock(c, !(site.show_posts !== false && posts.length), o)}

<section id="contact" class="band"><div class="wrap contact">
  <div><div class="eyebrow">Visit us</div><h2>Contact</h2>
    ${c.address ? '<div class="ci"><div class="ic">📍</div><div><small>Address</small><span>' + esc(c.address) + '</span><br><a href="' + esc(c.mapLink) + '" target="_blank" rel="noopener" style="font-weight:500;color:var(--m2)">Get directions →</a></div></div>' : ''}
    ${c.phone ? '<div class="ci"><div class="ic">📞</div><div><small>Phone</small><a href="tel:' + esc(digits(c.phone)) + '">' + esc(c.phone) + '</a></div></div>' : ''}
    ${c.wa ? '<div class="ci"><div class="ic">💬</div><div><small>WhatsApp</small><a href="https://wa.me/' + esc(c.wa) + '" target="_blank" rel="noopener">Chat with the school office</a></div></div>' : ''}
    ${site.email ? '<div class="ci"><div class="ic">✉️</div><div><small>Email</small><a href="mailto:' + esc(site.email) + '">' + esc(site.email) + '</a></div></div>' : ''}
    ${site.timings ? '<div class="ci"><div class="ic">🕘</div><div><small>School timings</small><span>' + esc(site.timings) + '</span></div></div>' : ''}
    ${o.showParent ? '<div class="ci"><div class="ic">👨‍👩‍👧</div><div><small>Parents of our students</small><a href="' + esc(c.parent) + '" target="_blank" rel="noopener">Parent login — homework, notices, fees →</a></div></div>' : ''}
  </div>
  <div class="map"><iframe loading="lazy" title="Map" src="https://maps.google.com/maps?q=${c.mapQ}&z=15&output=embed"></iframe></div>
</div></section>`;
  return layout(o, 'home', c.name + (site.tagline ? ' — ' + shortText(site.tagline, 60) : ''), desc, body);
}

// ════════ Facilities / Notices / Achievements ════════
function facilitiesPage(o) {
  const c = common(o);
  const body = pageHead(o, 'Facilities', 'A look at our campus and what we offer every child.')
    + '<section><div class="wrap">' + (o.facilities.length ? '<div class="cards">' + o.facilities.map(facCard).join('') + '</div>' : '<div class="empty">Coming soon.</div>') + '</div></section>'
    + ctaBlock(c, false, o);
  return layout(o, 'facilities', 'Facilities — ' + c.name, 'Facilities at ' + c.name + ': ' + o.facilities.map(f => f.title).slice(0, 8).join(', '), body);
}
function noticesPage(o) {
  const c = common(o);
  const up = o.notices.filter(n => n.date && n.date >= o.today).sort((a, b) => a.date < b.date ? -1 : 1);
  const past = o.notices.filter(n => !(n.date && n.date >= o.today));
  const body = pageHead(o, 'Notices', 'Holidays, meetings, exams and events — the latest from school.')
    + '<section><div class="wrap">'
    + (up.length ? '<h2 style="font-size:28px">Coming up</h2><div class="nlist" style="margin-bottom:40px">' + up.map(n => noticeItem(n, o.today)).join('') + '</div>' : '')
    + (past.length ? '<h2 style="font-size:28px">Earlier notices</h2><div class="nlist">' + past.map(n => noticeItem(n, o.today)).join('') + '</div>' : '')
    + (!up.length && !past.length ? '<div class="empty">No notices right now.</div>' : '')
    + '</div></section>';
  return layout(o, 'notices', 'Notices — ' + c.name, 'Latest notices from ' + c.name + ' for parents.', body);
}
function achievementsPage(o) {
  const c = common(o);
  const t = o.toppers;
  const body = pageHead(o, 'Achievements', 'Celebrating our children’s hard work.')
    + '<section><div class="wrap">'
    + (t && t.classes.length ? '<h2 style="font-size:28px">Class toppers — ' + esc(t.exam) + '</h2><div class="tops" style="margin-bottom:44px">' + t.classes.map(topperBox).join('') + '</div>' : '')
    + (o.achievements.length ? '<h2 style="font-size:28px">Proud moments</h2><div class="cards">' + o.achievements.map(achCard).join('') + '</div>' : '')
    + (!(t && t.classes.length) && !o.achievements.length ? '<div class="empty">Coming soon.</div>' : '')
    + '</div></section>';
  return layout(o, 'achievements', 'Achievements — ' + c.name, 'Achievements and class toppers of ' + c.name + '.', body);
}

// ════════ Admissions ════════
function admissionsPage(o) {
  const c = common(o), a = o.adm;
  const body = pageHead(o, 'Admissions', 'Everything you need to know to join us.')
    + '<section><div class="wrap">'
    + (a.year ? '<div class="yr">Admissions open · ' + esc(a.year) + '</div>' : '')
    + (a.intro ? '<div style="font-size:18px;max-width:780px;color:#4A3F38">' + para(a.intro) + '</div>' : '')
    + (a.steps.length ? '<h2 style="font-size:28px;margin-top:30px">How to join</h2><ol class="steps">' + a.steps.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol>' : '')
    + ((a.ages.length || a.docs.length) ? '<div class="adm2">'
      + (a.ages.length ? '<div class="box"><h2>🎂 Age for each class</h2><table class="ages">' + a.ages.map(x => '<tr><td>' + esc(x.cls) + '</td><td>' + esc(x.age) + '</td></tr>').join('') + '</table></div>' : '')
      + (a.docs.length ? '<div class="box"><h2>📁 Documents to bring</h2><ul class="docs">' + a.docs.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '')
      + '</div>' : '')
    + (a.faqs.length ? '<h2 style="font-size:28px;margin-top:44px">Questions parents ask</h2><div class="faq">'
      + a.faqs.map(f => '<details><summary>' + esc(f.q) + '</summary><p>' + esc(f.a).replace(/\n/g, '<br>') + '</p></details>').join('') + '</div>' : '')
    + (o.downloads ? '<p style="margin-top:30px;font-size:17px">📥 Admission form, book list and more: <a href="' + esc(o.link('downloads')) + '">Downloads</a></p>' : '')
    + '</div></section>' + ctaBlock(c, false, o);
  return layout(o, 'admissions', 'Admissions' + (a.year ? ' ' + a.year : '') + ' — ' + c.name,
    'Admissions at ' + c.name + ': how to join, age for each class, documents and common questions.', body);
}

// ════════ Gallery ════════
function galleryPage(o) {
  const c = common(o);
  const albums = o.albums.slice();
  if (o.photos && o.photos.length) albums.push({ title: 'Our campus', date: '', cls: '', photos: o.photos.slice(0, 12) });
  const data = JSON.stringify(albums.map(a => ({ t: a.title, p: a.photos }))).replace(/</g, '\\u003c');
  const body = pageHead(o, 'Gallery', 'Moments from school life — events, classes and celebrations.')
    + '<section><div class="wrap">' + (albums.length ? '<div class="albums">' + albums.map((a, i) => '<button class="album" onclick="lbOpen(' + i + ',0)">'
      + '<div class="cv"><img src="' + esc(a.photos[0]) + '" alt="' + esc(a.title) + '" loading="lazy">' + (a.photos.length > 1 ? '<span>📷 ' + a.photos.length + '</span>' : '') + '</div>'
      + '<div class="bd"><h3>' + esc(a.title) + '</h3><time>' + esc([a.cls, a.date ? niceDate(a.date) : ''].filter(Boolean).join(' · ')) + '</time></div></button>').join('') + '</div>'
      : '<div class="empty">Photos coming soon.</div>') + '</div></section>'
    + '<div class="lb" id="lb" onclick="if(event.target===this)lbClose()"><button class="x" onclick="lbClose()" aria-label="Close">×</button>'
    + '<button class="pv" onclick="lbGo(-1)" aria-label="Previous">‹</button><img id="lbi" alt=""><div class="cap" id="lbc"></div>'
    + '<button class="nx" onclick="lbGo(1)" aria-label="Next">›</button></div>'
    + '<script>var AL=' + data + ',la=0,lp=0;function lbShow(){var a=AL[la];document.getElementById("lbi").src=a.p[lp];document.getElementById("lbc").textContent=a.t+"  ·  "+(lp+1)+" / "+a.p.length;}'
    + 'function lbOpen(a,p){la=a;lp=p;lbShow();document.getElementById("lb").classList.add("on");}function lbClose(){document.getElementById("lb").classList.remove("on");}'
    + 'function lbGo(d){var n=AL[la].p.length;lp=(lp+d+n)%n;lbShow();}document.addEventListener("keydown",function(e){if(!document.getElementById("lb").classList.contains("on"))return;'
    + 'if(e.key==="Escape")lbClose();if(e.key==="ArrowRight")lbGo(1);if(e.key==="ArrowLeft")lbGo(-1);});</script>'
    + ctaBlock(c, false, o);
  return layout(o, 'gallery', 'Gallery — ' + c.name, 'Photos of school life at ' + c.name + '.', body);
}

// ════════ Downloads ════════
function downloadsPage(o) {
  const c = common(o);
  const icon = u => /\.pdf$/i.test(u) ? '📄' : '🖼';
  const body = pageHead(o, 'Downloads', 'Forms, lists and information for parents.')
    + '<section><div class="wrap"><div class="dl">' + o.downloads.items.map(x => '<a href="' + esc(x.url) + '" target="_blank" rel="noopener"><span class="ic">' + icon(x.url) + '</span>'
      + '<span><b>' + esc(x.title) + '</b>' + (x.note ? '<small>' + esc(x.note) + '</small>' : '') + '</span><span class="go">Open ↗</span></a>').join('') + '</div></div></section>'
    + ctaBlock(c, false, o);
  return layout(o, 'downloads', 'Downloads — ' + c.name, 'Forms, book list, uniform details and holiday list from ' + c.name + '.', body);
}

// ════════ Academics ════════
function academicsPage(o) {
  const c = common(o), a = o.acad, s = o.site;
  const facts = [s.board && ['Curriculum', s.board], (s.classes || o.school.classes) && ['Classes', s.classes || o.school.classes]].filter(Boolean);
  const body = pageHead(o, 'Academics', 'How we teach, what children learn, and how we share progress with parents.')
    + '<section><div class="wrap">'
    + (facts.length ? '<div class="facts2">' + facts.map(f => '<div><small>' + f[0] + '</small><b>' + esc(f[1]) + '</b></div>').join('') + '</div>' : '')
    + (a.intro ? '<div style="font-size:18px;max-width:800px;color:#4A3F38">' + para(a.intro) + '</div>' : '')
    + (a.approach.length ? '<h2 style="font-size:28px;margin-top:34px">How we teach</h2><div class="ways">' + a.approach.map(x => '<div class="way"><h3>' + esc(x.title) + '</h3>' + (x.text ? '<p>' + esc(x.text) + '</p>' : '') + '</div>').join('') + '</div>' : '')
    + (a.stages.length ? '<h2 style="font-size:28px;margin-top:44px">What children learn</h2><div class="stages">' + a.stages.map(x => '<div class="stage"><h3>' + esc(x.name) + '</h3>'
        + (x.classes ? '<small>' + esc(x.classes) + '</small>' : '') + '<ul>' + x.subjects.split(/\s*[,\n]\s*/).filter(Boolean).map(t => '<li>' + esc(t) + '</li>').join('') + '</ul></div>').join('') + '</div>' : '')
    + (a.assessment ? '<h2 style="font-size:28px;margin-top:44px">How we check progress</h2><div style="font-size:17px;max-width:800px;color:#4A3F38">' + para(a.assessment) + '</div>' : '')
    + (a.beyond.length ? '<h2 style="font-size:28px;margin-top:44px">Beyond the classroom</h2><div class="beyond">' + a.beyond.map(x => '<span>' + esc(x) + '</span>').join('') + '</div>' : '')
    + '</div></section>' + ctaBlock(c, false, o);
  return layout(o, 'academics', 'Academics — ' + c.name, 'How ' + c.name + ' teaches' + (s.board ? ' (' + s.board + ')' : '') + ': teaching approach, subjects and activities.', body);
}

// ════════ Careers — "Join our team" ════════
function careersPage(o) {
  const c = common(o), k = o.careers, open = k.openings.filter(x => x.open);
  const body = pageHead(o, 'Join our team', 'Teach, care and grow with us.')
    + '<section><div class="wrap">'
    + (k.intro ? '<div style="font-size:18px;max-width:780px;color:#4A3F38">' + para(k.intro) + '</div>' : '')
    + '<h2 style="font-size:28px;margin-top:24px">Open positions</h2>'
    + (open.length ? '<div class="jobs">' + open.map(j => '<div class="job">' + (j.type ? '<span class="tag">' + esc(j.type) + '</span>' : '') + '<h3>' + esc(j.title) + '</h3>'
        + (j.qualification ? '<p><b>Qualification:</b> ' + esc(j.qualification) + '</p>' : '') + (j.details ? '<p>' + esc(j.details) + '</p>' : '')
        + '<a class="btn gold sm" href="#apply" onclick="document.getElementById(\'ap-post\').value=' + esc(JSON.stringify(j.en || j.title)) + '">Apply now</a></div>').join('') + '</div>'
      : '<div class="empty">No open positions right now — you can still send us your details below, and we will contact you when a post opens.</div>')
    + '<form class="apply" id="apply" onsubmit="return apSend(event)"><h2>Apply</h2><div style="color:#6E625A">Fill this in — the school will call you.</div><div class="g">'
    + '<label class="full">Applying for<select id="ap-post">' + open.map(j => '<option value="' + esc(j.en || j.title) + '">' + esc(j.title) + '</option>').join('') + '<option value="">Any suitable post</option></select></label>'
    + '<label>Your name *<input id="ap-name" required maxlength="80" autocomplete="name"></label>'
    + '<label>Mobile number *<input id="ap-mobile" required inputmode="numeric" maxlength="14" autocomplete="tel"></label>'
    + '<label>Email<input id="ap-email" type="email" maxlength="120" autocomplete="email"></label>'
    + '<label>Qualification<input id="ap-qual" maxlength="200" placeholder="e.g. M.A., B.Ed."></label>'
    + '<label>Teaching experience<select id="ap-exp"><option>Fresher</option><option>Less than 2 years</option><option>2 to 5 years</option><option>More than 5 years</option></select></label>'
    + '<label>Subjects / classes you can teach<input id="ap-subj" maxlength="200" placeholder="e.g. English, Classes 3–5"></label>'
    + '<label class="full">Anything else you want to tell us<textarea id="ap-msg" rows="3" maxlength="1000"></textarea></label>'
    + '<label class="full">Résumé (PDF, Word or photo — up to 5 MB, optional)<input id="ap-file" type="file" accept=".pdf,.doc,.docx,image/jpeg,image/png"></label>'
    + '<input class="hp" id="ap-web" tabindex="-1" autocomplete="off" aria-hidden="true">'
    + '</div><div class="err" id="ap-err"></div><button class="btn gold" id="ap-btn" style="margin-top:16px" type="submit">Send application</button>'
    + '<div class="help" style="font-size:13px;color:#8A7F76;margin-top:10px">Your details and résumé are seen only by the school.</div></form>'
    + '</div></section>'
    + '<script>var AP_S=' + JSON.stringify(String(o.sid)).replace(/</g, '\\u003c') + ';'
    + 'function apV(i){return(document.getElementById(i).value||"").trim();}'
    + 'async function apCall(b){var r=await fetch("/api/grow-careers",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)});var d={};try{d=await r.json();}catch(e){}if(!d.ok)throw new Error(d.error||"Something went wrong. Please try again.");return d;}'
    + 'async function apSend(e){e.preventDefault();var er=document.getElementById("ap-err"),bt=document.getElementById("ap-btn");er.textContent="";'
    + 'var m=apV("ap-mobile").replace(/\\D/g,"");if(m.length<10){er.textContent=' + JSON.stringify(T('Please type a 10-digit mobile number.')) + ';return false;}'
    + 'bt.disabled=true;bt.textContent=' + JSON.stringify(T('Sending…')) + ';try{var path="",f=document.getElementById("ap-file").files[0];'
    + 'if(f){if(f.size>5*1024*1024)throw new Error(' + JSON.stringify(T('The résumé is larger than 5 MB.')) + ');var x=(f.name.match(/\\.(pdf|docx?|jpe?g|png)$/i)||[])[1];if(!x)throw new Error(' + JSON.stringify(T('Please attach a PDF, Word file or photo.')) + ');'
    + 'var u=await apCall({action:"resume_url",s:AP_S,ext:x.toLowerCase()});var r=await fetch(u.upload_url,{method:"PUT",headers:{"Content-Type":u.content_type},body:f});if(!r.ok)throw new Error(' + JSON.stringify(T('The résumé could not be uploaded. Please try a smaller file.')) + ');path=u.path;}'
    + 'await apCall({action:"apply",s:AP_S,website:apV("ap-web"),entry:{opening:apV("ap-post"),name:apV("ap-name"),mobile:m,email:apV("ap-email"),qualification:apV("ap-qual"),experience:apV("ap-exp"),subjects:apV("ap-subj"),message:apV("ap-msg"),resume_path:path}});'
    + 'document.getElementById("apply").innerHTML=' + JSON.stringify('<div class="ok">' + T('✅ Thank you! Your application has reached the school. They will call you if your profile suits.') + '</div>') + ';}'
    + 'catch(x){er.textContent=x.message;bt.disabled=false;bt.textContent=' + JSON.stringify(T('Send application')) + ';}return false;}</script>';
  return layout(o, 'careers', 'Join our team — ' + c.name, 'Teaching jobs at ' + c.name + '. See open positions and apply online.', body);
}

// ════════ CBSE Mandatory Public Disclosure (Appendix IX format) ════════
const MPD_DOCS = [
  ['affiliation', 'Copies of affiliation / upgradation letter and recent extension of affiliation, if any'],
  ['registration', 'Copies of societies / trust / company registration / renewal certificate, as applicable'],
  ['noc', 'Copy of No Objection Certificate (NOC) issued, if applicable, by the State Govt. / UT'],
  ['rte', 'Copies of recognition certificate under RTE Act, 2009, and its renewal if applicable'],
  ['building', 'Copy of valid building safety certificate as per the National Building Code'],
  ['fire', 'Copy of valid fire safety certificate issued by the competent authority'],
  ['self_cert', 'Copy of the self certification submitted by the school for affiliation / upgradation / extension of affiliation'],
  ['water', 'Copies of valid water, health and sanitation certificates']];
const MPD_INFO = [['fee', 'Fee structure of the school'], ['calendar', 'Annual academic calendar'],
  ['smc', 'List of School Management Committee (SMC)'], ['pta', 'List of Parents Teachers Association (PTA) members'],
  ['results3', 'Last three-year result of the board examination as per applicability']];
function mpdPage(o) {
  const c = common(o), m = o.cbse, g = m.general || {}, st = m.staff || {}, inf = m.infra || {};
  const val = v => v ? esc(v) : '<span class="na">—</span>';
  const doc = u => u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">View document</a>' : '<span class="na">Not applicable / to be uploaded</span>';
  const t = (head, rows) => '<div class="tw"><table><tr>' + head.map(h => '<th>' + h + '</th>').join('') + '</tr>' + rows.join('') + '</table></div>';
  const r = (i, a, b) => '<tr><td class="n">' + i + '</td><td>' + a + '</td><td>' + b + '</td></tr>';
  const res = (rows, cls) => rows.length ? t(['S.No.', 'Year', 'No. of registered students', 'No. of students passed', 'Pass percentage', 'Remarks'],
    rows.map((x, i) => { const a = parseFloat(x.registered), b = parseFloat(x.passed);
      const pct = a > 0 && b >= 0 ? (Math.round(b / a * 1000) / 10) + '%' : '';
      return '<tr><td class="n">' + (i + 1) + '</td><td>' + val(x.year) + '</td><td>' + val(x.registered) + '</td><td>' + val(x.passed) + '</td><td>' + val(pct) + '</td><td>' + val(x.remarks) + '</td></tr>'; }))
    : '<p class="na">Not applicable' + (cls ? ' — the school does not have Class ' + cls + ' board students yet.' : '.') + '</p>';
  const body = pageHead(o, 'Mandatory Public Disclosure', 'As per CBSE Affiliation Bye-Laws — Appendix IX')
    + '<!--notr--><section class="mpd"><div class="wrap"><div class="tools"><button class="btn sm" style="border:1.5px solid #6B1A1A;color:#6B1A1A;background:#fff" onclick="window.print()">🖨 Print / Save as PDF</button></div>'
    + '<h2>A. General information</h2>' + t(['S.No.', 'Information', 'Details'], [
      r(1, 'Name of the school', val(c.name)), r(2, 'Affiliation No. (if applicable)', val(g.affiliation_no)), r(3, 'School code (if applicable)', val(g.school_code)),
      r(4, 'Complete address with PIN code', val(g.address || c.address)), r(5, 'Principal name', val(g.principal || o.site.principal_name)),
      r(6, 'Principal qualification', val(g.principal_qual)), r(7, 'School email ID', val(g.email || o.site.email)), r(8, 'Contact details (landline / mobile)', val(g.phone || c.phone))])
    + '<h2>B. Documents and information</h2>' + t(['S.No.', 'Documents / information', 'Link'], MPD_DOCS.map((d, i) => r(i + 1, d[1], doc(m.docs[d[0]]))))
    + '<div class="note">Note: the school has uploaded self-attested copies of the above documents, signed by the Chairman / Manager / Secretary and the Principal. '
    + 'If it is noticed at a later stage that the uploaded documents are not genuine, the school shall be liable for action as per norms.</div>'
    + '<h2>C. Result and academics</h2>' + t(['S.No.', 'Documents / information', 'Link'], MPD_INFO.map((d, i) => r(i + 1, d[1], doc(m.docs[d[0]]))))
    + '<h3 style="margin:22px 0 8px">Result — Class X</h3>' + res(m.results.x, 'X')
    + '<h3 style="margin:22px 0 8px">Result — Class XII</h3>' + res(m.results.xii, 'XII')
    + '<h2>D. Staff (teaching)</h2>' + t(['S.No.', 'Information', 'Details'], [
      r(1, 'Principal', val(g.principal || o.site.principal_name)), r(2, 'Total no. of teachers', val(st.total)),
      r('', '&nbsp;&nbsp;• PGT', val(st.pgt)), r('', '&nbsp;&nbsp;• TGT', val(st.tgt)), r('', '&nbsp;&nbsp;• PRT', val(st.prt)),
      r(3, 'Teachers section ratio', val(st.ratio)), r(4, 'Details of special educator', val(st.special_educator)),
      r(5, 'Details of counsellor and wellness teacher', val(st.counsellor))])
    + '<h2>E. School infrastructure</h2>' + t(['S.No.', 'Information', 'Details'], [
      r(1, 'Total campus area of the school (in sq. mtr)', val(inf.campus)), r(2, 'No. and size of the class rooms (in sq. mtr)', val(inf.classrooms)),
      r(3, 'No. and size of laboratories including computer labs (in sq. mtr)', val(inf.labs)), r(4, 'Internet facility (Y / N)', val(inf.internet)),
      r(5, 'No. of girls toilets', val(inf.girls)), r(6, 'No. of boys toilets', val(inf.boys)),
      r(7, 'Link of YouTube video of the inspection of school covering the infrastructure of the school',
        (inf.youtube || o.video) ? (u => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(u) + '</a>')(inf.youtube || 'https://youtu.be/' + o.video) : val(''))])
    + '</div></section><!--/notr-->';
  return layout(o, 'mandatory-disclosure', 'Mandatory Public Disclosure — ' + c.name, 'CBSE Mandatory Public Disclosure (Appendix IX) of ' + c.name + '.', body);
}

// Tamil version: the school's own text is swapped for its saved translations, the page is made, then the fixed words are translated
function render(o) {
  if (o.lang !== 'ta') { LANG = 'en'; LOCALE = 'en-IN'; return renderPage(o); }
  const tc = TA.contentFn(o.taMap), A = x => Array.isArray(x) ? x : [];
  const site = Object.assign({}, o.site);
  ['tagline', 'board', 'classes', 'timings', 'principal_msg', 'vision', 'mission'].forEach(k => { site[k] = tc(site[k]); });
  site.highlights = A(site.highlights).map(tc);
  if (site.about_ta) { site.about_en = site.about_ta; site.about_ta = ''; }
  const card = x => Object.assign({}, x, { title: tc(x.title), text: tc(x.text) });
  const p = Object.assign({}, o, { site, facilities: A(o.facilities).map(card), achievements: A(o.achievements).map(card),
    posts: A(o.posts).map(x => Object.assign({}, x, { title: tc(x.title), caption_en: x.caption_ta || tc(x.caption_en) })),
    notices: A(o.notices).map(x => Object.assign({}, x, { title: tc(x.title), text: x.text_ta || tc(x.text) })),
    albums: A(o.albums).map(x => Object.assign({}, x, { title: tc(x.title) })) });
  if (o.adm) p.adm = Object.assign({}, o.adm, { intro: tc(o.adm.intro), steps: o.adm.steps.map(tc), docs: o.adm.docs.map(tc),
    ages: o.adm.ages.map(x => ({ cls: tc(x.cls), age: tc(x.age) })), faqs: o.adm.faqs.map(x => ({ q: tc(x.q), a: tc(x.a) })) });
  if (o.acad) p.acad = Object.assign({}, o.acad, { intro: tc(o.acad.intro), assessment: tc(o.acad.assessment), beyond: o.acad.beyond.map(tc),
    approach: o.acad.approach.map(x => ({ title: tc(x.title), text: tc(x.text) })), stages: o.acad.stages.map(x => ({ name: tc(x.name), classes: tc(x.classes), subjects: tc(x.subjects) })) });
  if (o.careers) p.careers = Object.assign({}, o.careers, { intro: tc(o.careers.intro), openings: o.careers.openings.map(x => Object.assign({}, x, { en: x.title, title: tc(x.title), qualification: tc(x.qualification), details: tc(x.details) })) });
  if (o.downloads) p.downloads = Object.assign({}, o.downloads, { items: o.downloads.items.map(x => Object.assign({}, x, { title: tc(x.title), note: tc(x.note) })) });
  LANG = 'ta'; LOCALE = 'ta-IN';
  try { return TA.translateHtml(renderPage(p)).replace('<html lang="en">', '<html lang="ta">'); }
  finally { LANG = 'en'; LOCALE = 'en-IN'; }
}
function renderPage(o) {
  if (o.page === 'mandatory-disclosure' && o.cbse) return mpdPage(o);
  if (o.page === 'admissions' && o.adm) return admissionsPage(o);
  if (o.page === 'gallery' && o.showGallery) return galleryPage(o);
  if (o.page === 'careers' && o.careers) return careersPage(o);
  if (o.page === 'academics' && o.acad) return academicsPage(o);
  if (o.page === 'downloads' && o.downloads) return downloadsPage(o);
  if (o.page === 'facilities') return facilitiesPage(o);
  if (o.page === 'notices') return noticesPage(o);
  if (o.page === 'achievements') return achievementsPage(o);
  return home(o);
}

module.exports = { render, PAGES, esc };
