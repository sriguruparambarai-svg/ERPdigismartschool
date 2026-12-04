// DigiSmart ERP — School Posters (a tab inside Social Media Posts, Nov 2026)
// Ready-made posters drawn in the browser with the school logo and name, then saved into
// "Ready to Post" and put on the schedule (they post by themselves).
//
// Step A — 🎂 Birthdays: the coming week's birthdays from the ERP's dates of birth.
//   One poster a day (up to 6 children each; more children → a second poster), with the I-card
//   photo, name and class. Children on the "No photos" list, or without a photo, get a name-only spot.
//   Approve → posts by itself at 8 AM on the birthday.
// Step B — 🏆 Toppers: after an exam's results are published to parents, each class's top 3
//   (the report-card rank rule). The principal unticks anyone not to post; percentage off by default.
//   Approve → one class a day at the school's usual posting time.
// Step C — 📢 Notices: pick the kind (holiday, PTM, sports day, exam, event, other), the date and one line.
//   The AI writes the Tamil / English words; a picture for that kind of notice (shared by all schools).
//   The principal can change the words, then Approve → posts by itself the evening before, at the usual time.
// Step D — 🎓 Admission campaign: in the school's admission season, 2 posters a week (made every Monday, or now),
//   each about one strength the school ticked, with a QR code to the enquiry form. Approve → Tuesday and Saturday.
// Step E — 🎬 Ready reels (Dec 2026): the week's birthday posters, the exam's toppers posters and the School Website's
//   facility photos, each made into a short Reel by itself when this tab opens (SD.highlights). Watch, approve → posts by itself.
//
// Used by pages/social-posts.html:
//   SPo.init({ logoUrl, school })   after the page's "info" call
//   SPo.open()                      when the 🎉 School Posters tab is opened
// Server door: /api/school-posters

(function () {
  const API = '/api/school-posters';
  const MAROON = '#6B1A1A', MAROON_DARK = '#3E0D0D', GOLD = '#C9A84C', GOLD_DARK = '#9A7B2C', SANDAL = '#F5E6C8';
  const F_EN = '"Poppins", "Segoe UI", "Noto Sans", Arial, sans-serif';
  const F_HEAD = '"Playfair Display", Georgia, "Times New Roman", serif';
  const F_TA = '"Noto Serif Tamil", "Noto Sans Tamil", "Latha", serif';
  const PER_POSTER = 6, BDAY_HOUR = 8;

  let cfg = { logoUrl: '', school: { name: '', phone: '' } };
  let built = false, busy = false, logoImg = null, data = null;
  const imgs = {};

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function toast(m, t) { if (typeof showToast === 'function') showToast(m, t || 'success'); else alert(m); }
  function token() { return sessionStorage.getItem('digismart_session_token') || ''; }
  function who() { return (typeof STAFF_NAME !== 'undefined' && STAFF_NAME) ? STAFF_NAME : 'Office'; }
  async function call(action, extra) {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ action, token: token(), by: who() }, extra || {})) });
    let d; try { d = await r.json(); } catch (e) { throw new Error('The server sent back something unreadable (' + r.status + '). Check that api/school-posters.js was uploaded.'); }
    if (!d.ok) throw new Error(d.error || 'Something went wrong.');
    return d;
  }
  function loadImg(src) {
    return new Promise((ok, bad) => {
      const i = new Image(); i.crossOrigin = 'anonymous';
      i.onload = () => ok(i); i.onerror = () => bad(new Error('Could not load a picture.'));
      i.src = src;
    });
  }
  async function fontsReady() {
    if (!document.getElementById('fw-fonts')) {
      const l = document.createElement('link');
      l.id = 'fw-fonts'; l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Noto+Serif+Tamil:wght@600;700&family=Playfair+Display:wght@700&display=swap';
      document.head.appendChild(l);
    }
    try { await Promise.all([document.fonts.load('700 64px "Noto Serif Tamil"', 'தமிழ்'), document.fonts.load('700 64px "Playfair Display"', 'Happy')]); } catch (e) {}
  }
  async function getLogo() {
    if (cfg.logoUrl && !logoImg) { try { logoImg = await loadImg(cfg.logoUrl); } catch (e) { logoImg = null; } }
    return logoImg;
  }
  function canSchedule() { return !!(window.SP && SP.canSchedule()); }
  function niceWhen(d) { return window.SP ? SP.niceWhen(d) : d.toLocaleString(); }
  function dayLabel(date) { return new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function firstName(n) { const p = String(n || '').trim().split(/\s+/); return p[0].length <= 2 && p[1] ? p[0] + ' ' + p[1] : p[0]; }
  function initials(n) { return String(n || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'; }
  function classLine(s) { return [s.class, s.section].filter(Boolean).join(' - '); }
  function toJpeg(c) {
    for (let q = 0.9; q >= 0.5; q -= 0.1) { const u = c.toDataURL('image/jpeg', q); if (u.length * 0.75 < 850 * 1024) return u; }
    return c.toDataURL('image/jpeg', 0.5);
  }
  // A small seeded random, so the same poster always gets the same confetti
  function rng(seed) { let s = 0; for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function fitFont(x, text, maxW, size, weight, family, min) {
    let s = size; x.font = weight + ' ' + s + 'px ' + family;
    while (x.measureText(text).width > maxW && s > (min || 18)) { s -= 2; x.font = weight + ' ' + s + 'px ' + family; }
    return s;
  }

  // ════════ Drawing a birthday poster (1080 × 1350) ════════
  async function photoOf(st) {
    if (st.no_photo || !st.photo) return null;
    if (st.id in imgs) return imgs[st.id];
    try { imgs[st.id] = await loadImg(st.photo + '?v=' + Date.now().toString().slice(0, 7)); } catch (e) { imgs[st.id] = null; }
    return imgs[st.id];
  }
  function balloon(x, cx, cy, r, color) {
    x.save();
    x.strokeStyle = 'rgba(107,26,26,.35)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(cx, cy + r * 1.2); x.bezierCurveTo(cx - 14, cy + r * 1.8, cx + 14, cy + r * 2.2, cx - 4, cy + r * 2.9); x.stroke();
    const g = x.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r * 1.2);
    g.addColorStop(0, '#fff'); g.addColorStop(0.25, color); g.addColorStop(1, color);
    x.fillStyle = g; x.beginPath(); x.ellipse(cx, cy, r, r * 1.2, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.moveTo(cx - 8, cy + r * 1.2 + 10); x.lineTo(cx + 8, cy + r * 1.2 + 10); x.lineTo(cx, cy + r * 1.2 - 2); x.fill();
    x.restore();
  }
  async function drawBirthday(c, date, kids, part, parts) {
    const W = 1080, H = 1350; c.width = W; c.height = H;
    const x = c.getContext('2d');
    const logo = await getLogo();
    const school = cfg.school || {};
    // background
    const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#FFFBF3'); bg.addColorStop(1, SANDAL);
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    const rnd = rng(date + '#' + part), colors = ['#C9A84C', '#E8604C', '#4C9BE8', '#6BBF59', '#B05CC9', '#F2B134'];
    for (let i = 0; i < 70; i++) {   // confetti
      x.save(); x.globalAlpha = 0.55; x.fillStyle = colors[i % colors.length];
      const px = rnd() * W, py = 180 + rnd() * (H - 330);
      x.translate(px, py); x.rotate(rnd() * Math.PI);
      if (i % 3) x.fillRect(-7, -3, 14, 6); else { x.beginPath(); x.arc(0, 0, 5, 0, Math.PI * 2); x.fill(); }
      x.restore();
    }
    // balloons in the top-right corner, clear of the title and the children
    balloon(x, 905, 92, 30, '#E8604C'); balloon(x, 965, 70, 34, '#C9A84C'); balloon(x, 1025, 98, 30, '#4C9BE8');
    // header: logo + school name
    x.fillStyle = MAROON; x.fillRect(0, 0, W, 8);
    let nameX = 60;
    if (logo) {
      x.save(); x.beginPath(); x.arc(115, 105, 60, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.clip();
      x.drawImage(logo, 55, 45, 120, 120); x.restore();
      x.strokeStyle = GOLD; x.lineWidth = 4; x.beginPath(); x.arc(115, 105, 60, 0, Math.PI * 2); x.stroke();
      nameX = 195;
    }
    x.fillStyle = MAROON; x.textAlign = 'left'; x.textBaseline = 'middle';
    fitFont(x, school.name || 'Our School', 860 - nameX - 20, 50, '700', F_EN, 26);
    x.fillText(school.name || 'Our School', nameX, 105);
    // title
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = MAROON; x.font = '700 104px ' + F_HEAD; x.fillText('Happy Birthday', W / 2, 300);
    x.fillStyle = GOLD_DARK; fitFont(x, 'இனிய பிறந்தநாள் வாழ்த்துகள்!', 760, 48, '700', F_TA, 30);
    x.fillText('இனிய பிறந்தநாள் வாழ்த்துகள்!', W / 2, 372);
    // children
    const n = kids.length;
    const L = n === 1 ? { r: 220, rows: [[540]], ys: [690] }
      : n === 2 ? { r: 175, rows: [[300, 780]], ys: [690] }
      : n === 3 ? { r: 145, rows: [[195, 540, 885]], ys: [700] }
      : n === 4 ? { r: 112, rows: [[320, 760], [320, 760]], ys: [548, 893] }
      : { r: 108, rows: [[195, 540, 885], [195, 540, 885].slice(0, n - 3)], ys: [548, 893] };
    if (n === 5) L.rows[1] = [360, 720];
    let k = 0;
    for (let row = 0; row < L.rows.length; row++) {
      for (const cx of L.rows[row]) {
        const st = kids[k++]; if (!st) break;
        const cy = L.ys[row], r = L.r;
        const img = await photoOf(st);
        x.save(); x.shadowColor = 'rgba(62,13,13,.25)'; x.shadowBlur = 24; x.shadowOffsetY = 8;
        x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, r + 12, 0, Math.PI * 2); x.fill(); x.restore();
        x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.clip();
        if (img) {
          const s = Math.max((2 * r) / img.width, (2 * r) / img.height), w = img.width * s, h = img.height * s;
          x.drawImage(img, cx - w / 2, cy - h / 2 + (h > w ? h * 0.08 : 0), w, h);
        } else {
          const g = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, MAROON); g.addColorStop(1, MAROON_DARK);
          x.fillStyle = g; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
          x.fillStyle = SANDAL; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 ' + Math.round(r * 0.75) + 'px ' + F_HEAD;
          x.fillText(initials(st.name), cx, cy + 4);
        }
        x.restore();
        x.strokeStyle = GOLD; x.lineWidth = 7; x.beginPath(); x.arc(cx, cy, r + 4, 0, Math.PI * 2); x.stroke();
        // name ribbon
        const nm = st.name.toUpperCase(), maxW = Math.min(2 * r + 120, n >= 3 ? 320 : 460);
        x.textAlign = 'center'; x.textBaseline = 'alphabetic';
        const fs = fitFont(x, nm, maxW - 24, n === 1 ? 50 : n === 2 ? 40 : 32, '700', F_EN, 20);
        const tw = x.measureText(nm).width, ry = cy + r + 22;
        x.fillStyle = MAROON; roundRect(x, cx - tw / 2 - 18, ry, tw + 36, fs + 22, 12); x.fill();
        x.fillStyle = '#fff'; x.fillText(nm, cx, ry + fs + 4);
        x.fillStyle = MAROON; x.font = '600 ' + Math.round(fs * 0.72) + 'px ' + F_EN;
        x.fillText(classLine(st), cx, ry + fs + 22 + Math.round(fs * 0.85));
      }
    }
    // wish line
    x.fillStyle = MAROON_DARK; x.textAlign = 'center';
    fitFont(x, 'Wishing you a year full of joy, learning and success!', 940, 36, 'italic 600', F_EN, 24);
    x.fillText('Wishing you a year full of joy, learning and success!', W / 2, 1222);
    if (parts > 1) { x.font = '700 26px ' + F_EN; x.fillStyle = GOLD_DARK; x.fillText(part + ' / ' + parts, W / 2, 1172); }
    // bottom bar
    x.fillStyle = MAROON; x.fillRect(0, 1262, W, 88);
    x.fillStyle = GOLD; x.fillRect(0, 1262, W, 5);
    x.fillStyle = SANDAL; x.textBaseline = 'middle';
    const foot = [school.name, school.phone ? '☎ ' + school.phone : ''].filter(Boolean).join('   ·   ');
    fitFont(x, foot, W - 80, 30, '600', F_EN, 18); x.fillText(foot, W / 2, 1310);
  }
  function roundRect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }

  // ════════ Drawing a toppers poster (1080 × 1350) ════════
  const MEDAL = { 1: ['#E2B93B', '#9A7B2C', '1st'], 2: ['#C9CED6', '#7D8490', '2nd'], 3: ['#D08A4E', '#8A5428', '3rd'] };
  function laurel(x, cx, cy, r, flip) {
    x.save(); x.translate(cx, cy); if (flip) x.scale(-1, 1);
    x.fillStyle = GOLD;
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.62 + i * 0.075), px = Math.cos(a) * r, py = Math.sin(a) * r;
      x.save(); x.translate(px, py); x.rotate(a + 0.9); x.beginPath(); x.ellipse(0, 0, 9, 22, 0, 0, Math.PI * 2); x.fill(); x.restore();
    }
    x.restore();
  }
  async function drawToppers(c, examName, cls, kids, showPct) {
    const W = 1080, H = 1350; c.width = W; c.height = H;
    const x = c.getContext('2d'), logo = await getLogo(), school = cfg.school || {};
    const bg = x.createRadialGradient(W / 2, 640, 80, W / 2, 640, 900); bg.addColorStop(0, '#FFFDF7'); bg.addColorStop(1, SANDAL);
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.save(); x.globalAlpha = 0.10; x.fillStyle = GOLD; x.translate(W / 2, 700);   // soft rays
    for (let i = 0; i < 24; i++) { x.rotate(Math.PI / 12); x.beginPath(); x.moveTo(0, 0); x.lineTo(-40, -900); x.lineTo(40, -900); x.closePath(); if (i % 2) x.fill(); }
    x.restore();
    const rnd = rng(examName + cls);
    for (let i = 0; i < 26; i++) { x.save(); x.globalAlpha = 0.6; x.fillStyle = GOLD; x.translate(rnd() * W, 160 + rnd() * 1000); x.rotate(rnd() * 6);
      x.beginPath(); for (let k = 0; k < 5; k++) { const a = k * 1.2566 - Math.PI / 2; x.lineTo(Math.cos(a) * 9, Math.sin(a) * 9); x.lineTo(Math.cos(a + 0.628) * 4, Math.sin(a + 0.628) * 4); } x.fill(); x.restore(); }
    x.fillStyle = MAROON; x.fillRect(0, 0, W, 8);
    let nameX = 60;
    if (logo) {
      x.save(); x.beginPath(); x.arc(115, 105, 60, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.clip(); x.drawImage(logo, 55, 45, 120, 120); x.restore();
      x.strokeStyle = GOLD; x.lineWidth = 4; x.beginPath(); x.arc(115, 105, 60, 0, Math.PI * 2); x.stroke(); nameX = 195;
    }
    x.fillStyle = MAROON; x.textAlign = 'left'; x.textBaseline = 'middle';
    fitFont(x, school.name || 'Our School', W - nameX - 50, 50, '700', F_EN, 26); x.fillText(school.name || 'Our School', nameX, 105);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = MAROON; x.font = '700 100px ' + F_HEAD; x.fillText('Congratulations!', W / 2, 292);
    x.fillStyle = GOLD_DARK; fitFont(x, 'வாழ்த்துகள்! எங்கள் சாதனையாளர்கள்', 820, 44, '700', F_TA, 28); x.fillText('வாழ்த்துகள்! எங்கள் சாதனையாளர்கள்', W / 2, 356);
    const rib = 'Our Toppers · ' + cls + ' · ' + examName;
    const rs = fitFont(x, rib, 860, 34, '700', F_EN, 20), rw = x.measureText(rib).width;
    x.fillStyle = MAROON; roundRect(x, W / 2 - rw / 2 - 30, 384, rw + 60, rs + 26, 26); x.fill();
    x.fillStyle = '#fff'; x.fillText(rib, W / 2, 384 + rs + 6);
    // places
    const n = kids.length, P = [];
    if (n === 1) P.push([540, 740, 200]);
    else if (n === 2) P.push([310, 740, 165], [770, 740, 165]);
    else if (n === 3) P.push([540, 690, 165], [215, 800, 128], [865, 800, 128]);
    else if (n === 4) P.push([320, 585, 112], [760, 585, 112], [320, 940, 112], [760, 940, 112]);
    else { const xs = [195, 540, 885], r = 104; for (let i = 0; i < n; i++) P.push([n === 5 && i >= 3 ? [360, 720][i - 3] : xs[i % 3], i < 3 ? 585 : 940, r]); }
    for (let i = 0; i < n; i++) {
      const st = kids[i], [cx, cy, r] = P[i], m = MEDAL[st.rank] || MEDAL[3];
      if (n === 3 && i === 0) { laurel(x, cx, cy, r + 40, false); laurel(x, cx, cy, r + 40, true); }
      const img = await photoOf(st);
      x.save(); x.shadowColor = 'rgba(62,13,13,.25)'; x.shadowBlur = 24; x.shadowOffsetY = 8; x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, r + 12, 0, Math.PI * 2); x.fill(); x.restore();
      x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.clip();
      if (img) { const s = Math.max((2 * r) / img.width, (2 * r) / img.height), w = img.width * s, h = img.height * s; x.drawImage(img, cx - w / 2, cy - h / 2 + (h > w ? h * 0.08 : 0), w, h); }
      else { const g = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, MAROON); g.addColorStop(1, MAROON_DARK); x.fillStyle = g; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
        x.fillStyle = SANDAL; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 ' + Math.round(r * 0.75) + 'px ' + F_HEAD; x.fillText(initials(st.name), cx, cy + 4); }
      x.restore();
      x.strokeStyle = m[0]; x.lineWidth = 9; x.beginPath(); x.arc(cx, cy, r + 4, 0, Math.PI * 2); x.stroke();
      // medal
      const mr = Math.max(34, r * 0.3), mx = cx + r * 0.72, my = cy - r * 0.72;
      x.save(); x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 8;
      const mg = x.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, 2, mx, my, mr); mg.addColorStop(0, '#fff'); mg.addColorStop(0.35, m[0]); mg.addColorStop(1, m[1]);
      x.fillStyle = mg; x.beginPath(); x.arc(mx, my, mr, 0, Math.PI * 2); x.fill(); x.restore();
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 ' + Math.round(mr * 0.62) + 'px ' + F_EN; x.fillText(m[2], mx, my + 2);
      // name, section, percentage
      x.textBaseline = 'alphabetic';
      const nm = st.name.toUpperCase();
      const fs = fitFont(x, nm, (n >= 3 ? 300 : 440) - 24, n <= 2 ? 44 : (n === 3 && i === 0 ? 40 : 32), '700', F_EN, 18);
      const tw = x.measureText(nm).width, ry = cy + r + 22;
      x.fillStyle = MAROON; roundRect(x, cx - tw / 2 - 18, ry, tw + 36, fs + 22, 12); x.fill();
      x.fillStyle = '#fff'; x.fillText(nm, cx, ry + fs + 4);
      const sub = [st.section ? 'Section ' + st.section : '', showPct && st.pct ? st.pct + '%' : ''].filter(Boolean).join('  ·  ');
      if (sub) { x.fillStyle = MAROON; x.font = '700 ' + Math.round(fs * 0.75) + 'px ' + F_EN; x.fillText(sub, cx, ry + fs + 22 + Math.round(fs * 0.9)); }
    }
    x.fillStyle = MAROON_DARK; x.textAlign = 'center';
    fitFont(x, 'Proud of you! Keep shining.', 900, 38, 'italic 600', F_EN, 24); x.fillText('Proud of you! Keep shining.', W / 2, 1222);
    x.fillStyle = MAROON; x.fillRect(0, 1262, W, 88); x.fillStyle = GOLD; x.fillRect(0, 1262, W, 5);
    x.fillStyle = SANDAL; x.textBaseline = 'middle';
    const foot = [school.name, school.phone ? '☎ ' + school.phone : ''].filter(Boolean).join('   ·   ');
    fitFont(x, foot, W - 80, 30, '600', F_EN, 18); x.fillText(foot, W / 2, 1310);
  }

  // ════════ Notices ════════
  const NT = {
    holiday: ['🏖', 'Holiday', 'HOLIDAY NOTICE', 'விடுமுறை அறிவிப்பு'], ptm: ['👨‍👩‍👧', 'PTM', 'PARENT–TEACHER MEETING', 'பெற்றோர்–ஆசிரியர் சந்திப்பு'],
    sports: ['🏃', 'Sports Day', 'SPORTS DAY', 'விளையாட்டு விழா'], exam: ['📝', 'Exam', 'EXAM NOTICE', 'தேர்வு அறிவிப்பு'],
    event: ['🎉', 'Event', 'SCHOOL EVENT', 'பள்ளி நிகழ்ச்சி'], other: ['📢', 'Other', 'NOTICE', 'அறிவிப்பு']
  };
  const nt = { type: 'holiday', text: null, art: null, artUrl: '', variant: 1, max: 4, busy: false, rows: [] };
  function wrapLines(x, text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean), lines = []; let line = '';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines;
  }
  function fmtDate(d, long) { return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', long ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short' }); }
  function fmtTime(t) { if (!t) return ''; const [h, m] = t.split(':').map(Number); return ((h % 12) || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); }
  async function drawNotice(c, s) {
    const W = 1080, H = 1350; c.width = W; c.height = H;
    const x = c.getContext('2d'), logo = await getLogo(), school = cfg.school || {}, T = NT[s.type] || NT.other;
    x.fillStyle = '#FFFBF3'; x.fillRect(0, 0, W, H);
    const PH = 720;
    if (s.art) {
      const im = s.art, sc = Math.max(W / im.width, PH / im.height), w = im.width * sc, h = im.height * sc;
      x.save(); x.beginPath(); x.rect(0, 0, W, PH); x.clip();
      x.drawImage(im, (W - w) / 2, (PH - h) * 0.4, w, h); x.restore();
    } else { const g = x.createLinearGradient(0, 0, 0, PH); g.addColorStop(0, MAROON); g.addColorStop(1, MAROON_DARK); x.fillStyle = g; x.fillRect(0, 0, W, PH); }
    const fade = x.createLinearGradient(0, PH - 230, 0, PH); fade.addColorStop(0, 'rgba(255,251,243,0)'); fade.addColorStop(1, 'rgba(255,251,243,1)');
    x.fillStyle = fade; x.fillRect(0, PH - 230, W, 230);
    // header band
    x.fillStyle = 'rgba(255,255,255,.88)'; x.fillRect(0, 0, W, 150); x.fillStyle = MAROON; x.fillRect(0, 0, W, 8);
    let nameX = 50;
    if (logo) { x.save(); x.beginPath(); x.arc(100, 78, 52, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.clip(); x.drawImage(logo, 48, 26, 104, 104); x.restore();
      x.strokeStyle = GOLD; x.lineWidth = 4; x.beginPath(); x.arc(100, 78, 52, 0, Math.PI * 2); x.stroke(); nameX = 170; }
    x.fillStyle = MAROON; x.textAlign = 'left'; x.textBaseline = 'middle';
    fitFont(x, school.name || 'Our School', W - nameX - 40, 46, '700', F_EN, 24); x.fillText(school.name || 'Our School', nameX, 80);
    // kind chip
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const chip = T[2] + '  ·  ' + T[3];
    const cs = fitFont(x, chip, 880, 30, '700', F_EN + ',' + F_TA, 20), cw = x.measureText(chip).width;
    x.fillStyle = MAROON; roundRect(x, W / 2 - cw / 2 - 30, PH - 62, cw + 60, cs + 30, 28); x.fill();
    x.fillStyle = '#fff'; x.fillText(chip, W / 2, PH - 62 + cs + 8);
    // titles
    let y = PH + 72;
    x.fillStyle = MAROON; fitFont(x, s.text.title_ta || '', 960, 62, '700', F_TA, 34); x.fillText(s.text.title_ta || '', W / 2, y);
    y += 62; x.fillStyle = GOLD_DARK; fitFont(x, s.text.title_en || '', 960, 46, '700', F_HEAD, 28); x.fillText(s.text.title_en || '', W / 2, y);
    // date box
    y += 34;
    const dateTxt = fmtDate(s.date, true) + (s.dateTo && s.dateTo > s.date ? '  –  ' + fmtDate(s.dateTo, true) : '');
    const timeTxt = s.time ? '🕘 ' + fmtTime(s.time) : '';
    x.fillStyle = '#fff'; x.strokeStyle = GOLD; x.lineWidth = 4; roundRect(x, 90, y, W - 180, timeTxt ? 120 : 84, 18); x.fill(); x.stroke();
    x.fillStyle = MAROON; fitFont(x, '📅 ' + dateTxt, W - 240, 40, '700', F_EN, 22); x.fillText('📅 ' + dateTxt, W / 2, y + 56);
    if (timeTxt) { x.fillStyle = MAROON_DARK; x.font = '600 32px ' + F_EN; x.fillText(timeTxt, W / 2, y + 100); }
    y += (timeTxt ? 120 : 84) + 52;
    // message lines
    x.fillStyle = '#2B1A12'; x.font = '600 36px ' + F_TA;
    let ls = wrapLines(x, s.text.line_ta || '', 920); if (ls.length > 2) { x.font = '600 30px ' + F_TA; ls = wrapLines(x, s.text.line_ta || '', 920).slice(0, 3); }
    ls.forEach(l => { x.fillText(l, W / 2, y); y += 46; });
    x.fillStyle = MAROON_DARK; x.font = 'italic 500 30px ' + F_EN;
    wrapLines(x, s.text.line_en || '', 920).slice(0, 2).forEach(l => { x.fillText(l, W / 2, y + 6); y += 40; });
    // footer
    x.fillStyle = MAROON; x.fillRect(0, 1262, W, 88); x.fillStyle = GOLD; x.fillRect(0, 1262, W, 5);
    x.fillStyle = SANDAL; x.textBaseline = 'middle';
    const foot = [school.name, school.phone ? '☎ ' + school.phone : ''].filter(Boolean).join('   ·   ');
    fitFont(x, foot, W - 80, 30, '600', F_EN, 18); x.fillText(foot, W / 2, 1310);
  }
  function noticeHtml() {
    return '<div class="card" style="margin-bottom:16px"><div class="card-title">📢 Notices</div>'
      + '<div class="help" style="margin:4px 0 10px">Pick the kind of notice, the date and one line for parents. The AI writes it in Tamil and English with a matching picture. Check the words, then approve — it posts by itself the evening before.</div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;align-items:start"><div>'
      + '<div id="spo-nt-types" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">'
      +   Object.keys(NT).map(k => '<button class="btn btn-sm ' + (k === nt.type ? 'btn-primary' : 'btn-secondary') + '" data-nt="' + k + '">' + NT[k][0] + ' ' + NT[k][1] + '</button>').join('') + '</div>'
      + '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">'
      +   '<label style="font-size:12px">Date<input type="date" id="spo-nt-date" class="form-control"></label>'
      +   '<label style="font-size:12px">To (optional)<input type="date" id="spo-nt-to" class="form-control"></label>'
      +   '<label style="font-size:12px">Time (optional)<input type="time" id="spo-nt-time" class="form-control"></label></div>'
      + '<label style="font-size:12px;display:block;margin-top:8px">What to tell parents (one or two lines, any language)'
      +   '<textarea id="spo-nt-details" class="form-control" rows="2" maxlength="300" placeholder="e.g. Pongal holidays. School reopens on 19 January."></textarea></label>'
      + '<button class="btn btn-primary btn-sm" id="spo-nt-make" style="margin-top:8px">✨ Make poster</button>'
      + '<div id="spo-nt-edit" class="hidden" style="margin-top:12px">'
      +   '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'
      +     '<label style="font-size:12px">Title (Tamil)<input id="spo-nt-tta" class="form-control" maxlength="80"></label>'
      +     '<label style="font-size:12px">Title (English)<input id="spo-nt-ten" class="form-control" maxlength="60"></label></div>'
      +   '<label style="font-size:12px;display:block;margin-top:6px">Message (Tamil)<input id="spo-nt-lta" class="form-control" maxlength="180"></label>'
      +   '<label style="font-size:12px;display:block;margin-top:6px">Message (English)<input id="spo-nt-len" class="form-control" maxlength="140"></label>'
      +   '<div class="actions" style="margin-top:10px;flex-wrap:wrap;gap:6px"><button class="btn btn-secondary btn-sm" id="spo-nt-art">🖼 Another picture</button>'
      +   '<button class="btn btn-primary btn-sm" id="spo-nt-go">✅ Approve</button></div>'
      +   '<div class="help" id="spo-nt-when" style="margin-top:6px"></div></div>'
      + '<div class="help" id="spo-nt-status" style="margin-top:8px"></div>'
      + '</div><div style="text-align:center"><canvas id="spo-nt-c" style="width:100%;max-width:360px;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.15);background:' + SANDAL + '"></canvas></div></div>'
      + '<div id="spo-nt-list" style="margin-top:14px"></div></div>';
  }
  function ntState() {
    return { type: nt.type, date: $('spo-nt-date').value, dateTo: $('spo-nt-to').value, time: $('spo-nt-time').value, art: nt.art,
      text: nt.text || { title_ta: NT[nt.type][3], title_en: NT[nt.type][1], line_ta: '', line_en: '' } };
  }
  function ntAt() {
    const d = $('spo-nt-date').value; if (!d || !canSchedule()) return null;
    const hm = (SP.postTime() || '19:00').split(':').map(Number), p = d.split('-').map(Number);
    const at = new Date(p[0], p[1] - 1, p[2] - 1, hm[0], hm[1], 0, 0);                 // the evening before
    if (at.getTime() > Date.now() + 20 * 60000) return at;
    const now = new Date(); if (now.getHours() >= 21) return null;
    const soon = new Date(Date.now() + 30 * 60000); soon.setMinutes(Math.ceil(soon.getMinutes() / 5) * 5, 0, 0);
    return soon.getTime() < new Date(p[0], p[1] - 1, p[2], 21).getTime() ? soon : null;
  }
  async function ntRedraw() {
    if (nt.text) { nt.text.title_ta = $('spo-nt-tta').value; nt.text.title_en = $('spo-nt-ten').value; nt.text.line_ta = $('spo-nt-lta').value; nt.text.line_en = $('spo-nt-len').value; }
    await fontsReady(); await drawNotice($('spo-nt-c'), ntState());
    const at = ntAt();
    $('spo-nt-go').textContent = at ? '✅ Approve — posts ' + niceWhen(at) : '✅ Add to Ready to Post';
    $('spo-nt-when').textContent = at ? 'It goes to Facebook and Instagram by itself the evening before, at your usual time.' : '';
  }
  async function ntArt(v) {
    try { const d = await call('notice_art', { type: nt.type, variant: v }); nt.art = await loadImg(d.url); nt.variant = d.variant; nt.max = d.max; }
    catch (e) { nt.art = null; $('spo-nt-status').innerHTML = '⚠️ Picture: ' + esc(e.message); }
  }
  async function ntMake() {
    if (nt.busy) return;
    const date = $('spo-nt-date').value, details = $('spo-nt-details').value.trim();
    if (!date) { toast('⚠️ Please choose the date.', 'error'); return; }
    if (details.length < 3) { toast('⚠️ Please type what to tell parents.', 'error'); return; }
    nt.busy = true; $('spo-nt-make').disabled = true;
    $('spo-nt-status').textContent = '✍️ Writing the notice and getting the picture… (the first picture of each kind takes about a minute)';
    try {
      const [w] = await Promise.all([
        call('notice_write', { type: nt.type, date, date_to: $('spo-nt-to').value, time: $('spo-nt-time').value, details }),
        ntArt(nt.variant || 1)
      ]);
      nt.text = w.text;
      $('spo-nt-tta').value = nt.text.title_ta; $('spo-nt-ten').value = nt.text.title_en; $('spo-nt-lta').value = nt.text.line_ta; $('spo-nt-len').value = nt.text.line_en;
      $('spo-nt-edit').classList.remove('hidden');
      if (!$('spo-nt-status').innerHTML.startsWith('⚠️')) $('spo-nt-status').textContent = 'Read the Tamil once — change any word in the boxes above, the poster updates as you type.';
      await ntRedraw();
    } catch (e) { $('spo-nt-status').innerHTML = '⚠️ ' + esc(e.message); }
    nt.busy = false; $('spo-nt-make').disabled = false;
  }
  async function ntApprove() {
    if (nt.busy || !nt.text) return;
    const at = ntAt(), date = $('spo-nt-date').value;
    if (at && !window.confirm('Approve this notice? It will post by itself ' + niceWhen(at) + ' to Facebook and Instagram.')) return;
    nt.busy = true; $('spo-nt-go').disabled = true;
    if (typeof showLoading === 'function') showLoading('Saving the notice…');
    try {
      await ntRedraw();
      let url; try { url = toJpeg($('spo-nt-c')); } catch (e) { throw new Error('Could not make the picture. Please press Another picture and try again.'); }
      const t = nt.text, s = ntState();
      const when = fmtDate(date, true) + (s.dateTo && s.dateTo > date ? ' – ' + fmtDate(s.dateTo, true) : '') + (s.time ? ', ' + fmtTime(s.time) : '');
      const d = await call('post', { kind: 'notice', date, data_url: url, title: (NT[nt.type][1] + ' · ' + (t.title_en || '')).slice(0, 80),
        // the caption is always built from the lines on the poster + the date, so later edits are never out of step
        caption_en: [t.title_en, t.line_en].filter(Boolean).join(' — ') + '\n📅 ' + when,
        caption_ta: [t.title_ta, t.line_ta].filter(Boolean).join(' — ') + '\n📅 ' + when, hashtags: t.hashtags || '' });
      if (at && d.row) { try { await SP.schedule(d.row.id, at, (d.row.photos || [])[0]); } catch (e) { throw new Error('Saved in Ready to Post, but it could not be scheduled: ' + e.message); } }
      if (typeof hideLoading === 'function') hideLoading();
      toast(at ? '✓ Approved. It will post by itself ' + niceWhen(at) + '.' : '✓ Added to "Ready to Post".');
      nt.text = null; $('spo-nt-edit').classList.add('hidden'); $('spo-nt-details').value = ''; $('spo-nt-status').textContent = '';
      if (typeof loadPosts === 'function') await loadPosts();
      await ntLoadList(); await ntRedraw();
    } catch (e) { if (typeof hideLoading === 'function') hideLoading(); toast('⚠️ ' + e.message, 'error'); }
    nt.busy = false; $('spo-nt-go').disabled = false;
  }
  async function ntLoadList() {
    try { nt.rows = (await call('notices')).rows || []; } catch (e) { nt.rows = []; }
    $('spo-nt-list').innerHTML = nt.rows.length ? '<div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:4px">Recent notices</div>'
      + nt.rows.map(r => '<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px"><span>' + esc(r.title) + '</span>'
        + (r.status === 'posted' ? '<span style="color:#1E7B34;font-weight:600">✓ Posted</span>' : r.scheduled_at ? '<span style="color:#8B5E00;font-weight:600">🕒 ' + esc(niceWhen(new Date(r.scheduled_at))) + '</span>' : '<span style="color:#1E7B34">In Ready to Post</span>') + '</div>').join('') : '';
  }
  function wireNotices() {
    $('spo-nt-types').onclick = async e => {
      const b = e.target.closest('button[data-nt]'); if (!b || nt.busy) return;
      const had = !!nt.text;
      nt.type = b.dataset.nt; nt.variant = 1; nt.art = null; nt.text = null;
      $('spo-nt-types').querySelectorAll('button').forEach(x => { x.className = 'btn btn-sm ' + (x.dataset.nt === nt.type ? 'btn-primary' : 'btn-secondary'); });
      $('spo-nt-edit').classList.add('hidden');
      $('spo-nt-status').textContent = had ? 'Kind changed — press ✨ Make poster again for new words.' : '';
      ntRedraw();
    };
    $('spo-nt-make').onclick = ntMake;
    $('spo-nt-go').onclick = ntApprove;
    $('spo-nt-art').onclick = async () => { if (nt.busy) return; nt.busy = true; $('spo-nt-status').textContent = '🖼 Getting another picture…'; await ntArt((nt.variant % nt.max) + 1); $('spo-nt-status').textContent = ''; nt.busy = false; ntRedraw(); };
    ['spo-nt-date', 'spo-nt-to', 'spo-nt-time', 'spo-nt-tta', 'spo-nt-ten', 'spo-nt-lta', 'spo-nt-len'].forEach(id => { $(id).addEventListener('input', () => ntRedraw()); });
    const tm = new Date(); tm.setDate(tm.getDate() + 3); $('spo-nt-date').value = tm.getFullYear() + '-' + String(tm.getMonth() + 1).padStart(2, '0') + '-' + String(tm.getDate()).padStart(2, '0');
    ntRedraw(); ntLoadList();
  }

  // ════════ Admission campaign ════════
  const ad = { d: null, imgs: {}, busy: false, qr: null };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function loadScript(src) { return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.appendChild(s); }); }
  async function qrCanvas(text) {
    if (ad.qr && ad.qr.text === text) return ad.qr.c;
    try {
      if (!window.QRCode) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js');
      const div = document.createElement('div'); div.style.cssText = 'position:absolute;left:-9999px'; document.body.appendChild(div);
      new QRCode(div, { text, width: 360, height: 360, correctLevel: QRCode.CorrectLevel.M });
      const c = div.querySelector('canvas'); div.remove();
      ad.qr = { text, c }; return c;
    } catch (e) { return null; }
  }
  async function drawAdmission(c, it, s, url) {
    const W = 1080, H = 1350; c.width = W; c.height = H;
    const x = c.getContext('2d'), logo = await getLogo(), school = cfg.school || {}, t = it.text || {};
    x.fillStyle = '#FFFBF3'; x.fillRect(0, 0, W, H);
    const PH = 660, art = ad.imgs[it.id];
    if (art) { const sc = Math.max(W / art.width, PH / art.height), w = art.width * sc, h = art.height * sc;
      x.save(); x.beginPath(); x.rect(0, 0, W, PH); x.clip(); x.drawImage(art, (W - w) / 2, (PH - h) * 0.4, w, h); x.restore(); }
    else { const g = x.createLinearGradient(0, 0, 0, PH); g.addColorStop(0, MAROON); g.addColorStop(1, MAROON_DARK); x.fillStyle = g; x.fillRect(0, 0, W, PH); }
    const fade = x.createLinearGradient(0, PH - 200, 0, PH); fade.addColorStop(0, 'rgba(255,251,243,0)'); fade.addColorStop(1, 'rgba(255,251,243,1)'); x.fillStyle = fade; x.fillRect(0, PH - 200, W, 200);
    x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(0, 0, W, 150); x.fillStyle = MAROON; x.fillRect(0, 0, W, 8);
    let nameX = 50;
    if (logo) { x.save(); x.beginPath(); x.arc(100, 78, 52, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.clip(); x.drawImage(logo, 48, 26, 104, 104); x.restore();
      x.strokeStyle = GOLD; x.lineWidth = 4; x.beginPath(); x.arc(100, 78, 52, 0, Math.PI * 2); x.stroke(); nameX = 170; }
    x.fillStyle = MAROON; x.textAlign = 'left'; x.textBaseline = 'middle';
    fitFont(x, school.name || 'Our School', W - nameX - 40, 46, '700', F_EN, 24); x.fillText(school.name || 'Our School', nameX, 80);
    // ribbon
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const rib = 'ADMISSIONS OPEN ' + (s.year || '') + '  ·  சேர்க்கை தொடங்கியது';
    const rs = fitFont(x, rib, 940, 34, '800', F_EN + ',' + F_TA, 20), rw = x.measureText(rib).width;
    const rg = x.createLinearGradient(W / 2 - rw / 2, 0, W / 2 + rw / 2, 0); rg.addColorStop(0, '#B8902E'); rg.addColorStop(0.5, '#E2C26A'); rg.addColorStop(1, '#B8902E');
    x.fillStyle = rg; roundRect(x, W / 2 - rw / 2 - 34, PH - 66, rw + 68, rs + 32, 30); x.fill();
    x.fillStyle = MAROON_DARK; x.fillText(rib, W / 2, PH - 66 + rs + 9);
    // hook
    let y = PH + 78;
    x.fillStyle = MAROON; fitFont(x, t.hook_ta || '', 980, 58, '700', F_TA, 32); x.fillText(t.hook_ta || '', W / 2, y);
    y += 52; x.fillStyle = GOLD_DARK; fitFont(x, t.hook_en || '', 980, 40, '700', F_HEAD, 24); x.fillText(t.hook_en || '', W / 2, y);
    // points (left) + QR (right)
    y += 56; const qx = 790, qy = y - 8, qs = 220;
    x.textAlign = 'left';
    (t.points_ta || []).slice(0, 3).forEach((pt, i) => {
      const py = y + i * 88;
      x.fillStyle = GOLD; x.beginPath(); x.arc(92, py - 12, 18, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff'; x.font = '800 22px ' + F_EN; x.textAlign = 'center'; x.fillText('✓', 92, py - 4); x.textAlign = 'left';
      x.fillStyle = '#2B1A12'; fitFont(x, pt, qx - 150, 34, '700', F_TA, 22); x.fillText(pt, 126, py);
      const en = (t.points_en || [])[i] || ''; x.fillStyle = '#6B5A4E'; fitFont(x, en, qx - 150, 24, '500', F_EN, 16); x.fillText(en, 126, py + 32);
    });
    const qr = url ? await qrCanvas(url) : null;
    x.fillStyle = '#fff'; x.strokeStyle = GOLD; x.lineWidth = 4; roundRect(x, qx - 14, qy - 14, qs + 28, qs + 86, 16); x.fill(); x.stroke();
    if (qr) x.drawImage(qr, qx, qy, qs, qs);
    x.textAlign = 'center'; x.fillStyle = MAROON; x.font = '700 22px ' + F_EN; x.fillText('Scan to enquire', qx + qs / 2, qy + qs + 30);
    x.font = '600 18px ' + F_TA; x.fillText('விசாரிக்க ஸ்கேன் செய்யவும்', qx + qs / 2, qy + qs + 56);
    // classes line
    x.fillStyle = MAROON_DARK; fitFont(x, s.classes || '', 640, 30, '700', F_EN, 20); x.textAlign = 'left'; x.fillText('🎒 ' + (s.classes || ''), 80, 1218);
    x.fillStyle = MAROON; x.fillRect(0, 1262, W, 88); x.fillStyle = GOLD; x.fillRect(0, 1262, W, 5);
    x.fillStyle = SANDAL; x.textAlign = 'center'; x.textBaseline = 'middle';
    const foot = [school.name, school.phone ? '☎ ' + school.phone : ''].filter(Boolean).join('   ·   ');
    fitFont(x, foot, W - 80, 30, '600', F_EN, 18); x.fillText(foot, W / 2, 1310);
  }
  function admHtml() {
    return '<div class="card" style="margin-bottom:16px">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div class="card-title">🎓 Admission campaign</div>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary btn-sm hidden" id="spo-ad-all">✅ Approve both</button>'
      + '<button class="btn btn-secondary btn-sm hidden" id="spo-ad-again">🔄 Make a fresh set</button></div></div>'
      + '<div class="help" id="spo-ad-status" style="margin-top:6px">Loading…</div>'
      + '<div id="spo-ad-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px;margin-top:12px"></div>'
      + '<details id="spo-ad-setup" style="margin-top:14px"><summary style="cursor:pointer;font-weight:600;color:var(--maroon)">⚙️ Campaign settings</summary><div style="margin-top:10px">'
      +   '<label class="tick"><input type="checkbox" id="spo-ad-on"> Make 2 admission posters for us every Monday in the admission season</label>'
      +   '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:8px">'
      +     '<label style="font-size:12px">Season from<select id="spo-ad-from" class="form-control">' + MONTHS.map((m, i) => '<option value="' + (i + 1) + '">' + m + '</option>').join('') + '</select></label>'
      +     '<label style="font-size:12px">to<select id="spo-ad-to" class="form-control">' + MONTHS.map((m, i) => '<option value="' + (i + 1) + '">' + m + '</option>').join('') + '</select></label>'
      +     '<label style="font-size:12px">Admission year<input id="spo-ad-year" class="form-control" maxlength="12" placeholder="2027–28"></label>'
      +     '<label style="font-size:12px">Classes<input id="spo-ad-classes" class="form-control" maxlength="60"></label></div>'
      +   '<div style="font-size:12px;margin-top:10px;font-weight:600">What to highlight (each poster is about one of these, in turn)</div>'
      +   '<div id="spo-ad-hl" style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:4px"></div>'
      +   '<label style="font-size:12px;display:block;margin-top:8px">Our own special point (optional)<input id="spo-ad-custom" class="form-control" maxlength="80" placeholder="e.g. Horse riding club, Abacus classes"></label>'
      +   '<button class="btn btn-primary btn-sm" id="spo-ad-save" style="margin-top:10px">💾 Save settings</button></div></details></div>';
  }
  function admTimes() {
    const out = {}, w = ad.d && ad.d.week; if (!w || !canSchedule()) return out;
    const hm = (SP.postTime() || '19:00').split(':').map(Number), p = w.week.split('-').map(Number);
    let prev = null;
    w.items.forEach((it, i) => {
      const c = new Date(p[0], p[1] - 1, p[2] + [1, 5][Math.min(i, 1)], hm[0], hm[1], 0, 0);      // Tuesday, Saturday
      const day = z => new Date(z.getFullYear(), z.getMonth(), z.getDate()).getTime();
      while (c.getTime() < Date.now() + 20 * 60000) c.setDate(c.getDate() + 1);
      while (prev && day(c) <= day(prev)) c.setDate(c.getDate() + 1);
      out[it.id] = c; prev = c;
    });
    return out;
  }
  async function admLoad() {
    try { ad.d = await call('adm_get'); } catch (e) { $('spo-ad-status').innerHTML = '⚠️ ' + esc(e.message); return; }
    const s = ad.d.settings;
    $('spo-ad-on').checked = s.enabled; $('spo-ad-from').value = s.from_month; $('spo-ad-to').value = s.to_month;
    $('spo-ad-year').value = s.year; $('spo-ad-classes').value = s.classes; $('spo-ad-custom').value = s.custom || '';
    $('spo-ad-hl').innerHTML = (ad.d.options || []).map(o => '<label style="font-size:13px;cursor:pointer"><input type="checkbox" value="' + esc(o.key) + '"' + (s.highlights.indexOf(o.key) !== -1 ? ' checked' : '') + '> ' + esc(o.name) + '</label>').join('');
    await admRender();
  }
  async function admRender() {
    const d = ad.d, w = d.week, s = d.settings, times = admTimes();
    $('spo-ad-again').classList.toggle('hidden', !w);
    const waiting = w ? w.items.filter(i => i.status === 'ready' && i.url) : [];
    $('spo-ad-all').classList.toggle('hidden', waiting.length < 2 || !canSchedule());
    if (!w) {
      $('spo-ad-list').innerHTML = '';
      $('spo-ad-status').innerHTML = (d.in_season ? 'Admission season (' + MONTHS[s.from_month - 1] + '–' + MONTHS[s.to_month - 1] + '). ' : 'Your admission season is ' + MONTHS[s.from_month - 1] + '–' + MONTHS[s.to_month - 1] + ' — set it in ⚙️ Campaign settings. ')
        + (s.enabled ? 'Two posters are made every Monday in the season. ' : 'Tick "Make 2 admission posters for us every Monday" in settings to get them by themselves. ')
        + '<br><button class="btn btn-primary btn-sm" id="spo-ad-make" style="margin-top:8px">✨ Make this week\'s 2 posters now</button>';
      $('spo-ad-make').onclick = () => admPrepare(false);
      return;
    }
    $('spo-ad-status').innerHTML = 'This week\'s admission posters. Each has a QR code that opens your enquiry form — those enquiries show in 📊 Results. '
      + (canSchedule() ? 'Press <b>✅ Approve</b>: they post by themselves on Tuesday and Saturday.' : '');
    $('spo-ad-list').innerHTML = w.items.map(it => {
      const at = times[it.id], sch = it.row_id && window.SP ? (SP.posts() || []).find(p => p.id === it.row_id) : null;
      const st = sch ? (sch.status === 'posted' ? '<span style="color:#1E7B34;font-weight:700">✓ Posted</span>' : sch.scheduled_at ? '<span style="color:#8B5E00;font-weight:700">🕒 ' + esc(niceWhen(new Date(sch.scheduled_at))) + '</span>' : '<span style="color:#1E7B34;font-weight:700">✓ In Ready to Post</span>')
        : it.status === 'added' ? '<span style="color:#1E7B34;font-weight:700">✓ Added</span>' : it.status === 'skipped' ? '<span style="color:#888">Skipped</span>' : '';
      const t = it.text || {};
      return '<div style="border:1px solid var(--border);border-radius:12px;padding:10px;background:#FDF8F0' + (it.status === 'skipped' ? ';opacity:.6' : '') + '">'
        + '<div style="display:flex;justify-content:space-between;gap:6px;font-size:12.5px;margin-bottom:6px"><b>' + esc(it.name) + '</b>' + st + '</div>'
        + '<canvas id="spo-ad-c-' + esc(it.id) + '" style="width:100%;border-radius:8px;background:' + SANDAL + '"></canvas>'
        + (it.error ? '<div class="help" style="color:#B3261E">Picture not ready: ' + esc(it.error) + ' Press 🖼 Another picture.</div>' : '')
        + (it.status === 'ready' ? '<div class="spo-ad-edit hidden" data-id="' + esc(it.id) + '" style="margin-top:8px">'
          + '<input class="form-control" data-f="hook_ta" value="' + esc(t.hook_ta) + '" style="margin-bottom:4px"><input class="form-control" data-f="hook_en" value="' + esc(t.hook_en) + '" style="margin-bottom:4px">'
          + [0, 1, 2].map(i => '<input class="form-control" data-f="pta' + i + '" value="' + esc((t.points_ta || [])[i] || '') + '" style="margin-bottom:4px"><input class="form-control" data-f="pen' + i + '" value="' + esc((t.points_en || [])[i] || '') + '" style="margin-bottom:6px;font-size:12px">').join('')
          + '<button class="btn btn-secondary btn-sm" data-ad="save" data-id="' + esc(it.id) + '">💾 Save words</button></div>'
          + '<div class="actions" style="margin-top:8px;flex-wrap:wrap;gap:6px">'
          + '<button class="btn btn-primary btn-sm" data-ad="go" data-id="' + esc(it.id) + '"' + (it.url ? '' : ' disabled') + '>' + (at ? '✅ Approve — ' + esc(niceWhen(at)) : '✅ Add') + '</button>'
          + '<button class="btn btn-secondary btn-sm" data-ad="edit" data-id="' + esc(it.id) + '">✏️ Words</button>'
          + '<button class="btn btn-secondary btn-sm" data-ad="art" data-id="' + esc(it.id) + '">🖼</button>'
          + '<button class="btn btn-secondary btn-sm" data-ad="skip" data-id="' + esc(it.id) + '">Skip</button></div>' : '')
        + '</div>';
    }).join('');
    await fontsReady();
    for (const it of w.items) {
      if (it.url && !ad.imgs[it.id]) { try { ad.imgs[it.id] = await loadImg(it.url); } catch (e) {} }
      const cv = $('spo-ad-c-' + it.id); if (cv) await drawAdmission(cv, it, d.settings, d.enquiry_url);
    }
  }
  async function admPrepare(again) {
    if (ad.busy) return;
    if (again && !window.confirm('Make 2 new admission posters for this week? The current ones not yet approved will be replaced.')) return;
    ad.busy = true;
    $('spo-ad-status').textContent = '✍️ AI is writing 2 admission posters and getting the pictures… (about 1–2 minutes the first time). Please keep this page open.';
    try { const r = await call('adm_prepare', { again: !!again }); ad.d.week = r.week; ad.imgs = {}; await admRender(); }
    catch (e) { $('spo-ad-status').innerHTML = '⚠️ ' + esc(e.message); }
    ad.busy = false;
  }
  function admItem(id) { return ad.d.week && ad.d.week.items.find(x => x.id === id); }
  async function admApprove(list) {
    if (ad.busy || !list.length) return;
    ad.busy = true;
    if (typeof showLoading === 'function') showLoading('Saving the admission posters…');
    const times = admTimes(), errs = []; let last = null;
    for (const it of list) {
      try {
        const cv = $('spo-ad-c-' + it.id); let url;
        try { url = toJpeg(cv); } catch (e) { throw new Error('Could not make the picture. Press 🖼 and try again.'); }
        const t = it.text || {}, link = ad.d.enquiry_url;
        const d = await call('post', { kind: 'admission', week: ad.d.week.week, item: it.id, data_url: url, title: 'Admissions open · ' + it.name,
          caption_en: (t.caption_en || t.hook_en) + '\n📝 Enquire: ' + link, caption_ta: t.caption_ta || t.hook_ta, hashtags: t.hashtags || '#AdmissionsOpen' });
        const u = await call('adm_update', { id: it.id, status: 'added', row_id: d.row && d.row.id });
        Object.assign(it, u.item);
        const at = times[it.id];
        if (at && d.row && canSchedule() && !d.row.scheduled_at) { try { await SP.schedule(d.row.id, at, (d.row.photos || [])[0]); last = at; } catch (e) { throw new Error('Saved in Ready to Post, but it could not be scheduled: ' + e.message); } }
      } catch (e) { errs.push(it.name + ': ' + e.message); }
    }
    if (typeof hideLoading === 'function') hideLoading();
    if (typeof loadPosts === 'function') await loadPosts();
    ad.busy = false; await admRender();
    if (errs.length) toast('⚠️ ' + errs.join(' · '), 'error');
    else toast(last ? '✓ Approved. They will post by themselves.' : '✓ Added to "Ready to Post".');
  }
  function wireAdmission() {
    $('spo-ad-again').onclick = () => admPrepare(true);
    $('spo-ad-all').onclick = () => {
      const list = ad.d.week.items.filter(i => i.status === 'ready' && i.url), times = admTimes();
      if (!window.confirm('Approve both admission posters? They post by themselves:\n\n' + list.map(i => '• ' + i.name + ' — ' + niceWhen(times[i.id])).join('\n'))) return;
      admApprove(list);
    };
    $('spo-ad-save').onclick = async () => {
      const settings = { enabled: $('spo-ad-on').checked, from_month: $('spo-ad-from').value, to_month: $('spo-ad-to').value, year: $('spo-ad-year').value,
        classes: $('spo-ad-classes').value, custom: $('spo-ad-custom').value, highlights: [...$('spo-ad-hl').querySelectorAll('input:checked')].map(i => i.value) };
      try { const r = await call('adm_save', { settings }); ad.d.settings = r.settings; ad.d.in_season = r.in_season; toast('✓ Saved.'); await admRender(); }
      catch (e) { toast('⚠️ ' + e.message, 'error'); }
    };
    $('spo-ad-list').onclick = async e => {
      const b = e.target.closest('button[data-ad]'); if (!b || ad.busy) return;
      const it = admItem(b.dataset.id); if (!it) return;
      const act = b.dataset.ad;
      if (act === 'go') return admApprove([it]);
      if (act === 'edit') { const box = document.querySelector('.spo-ad-edit[data-id="' + it.id + '"]'); if (box) box.classList.toggle('hidden'); return; }
      if (act === 'save') {
        const box = document.querySelector('.spo-ad-edit[data-id="' + it.id + '"]'), v = f => box.querySelector('[data-f="' + f + '"]').value.trim();
        const text = { hook_ta: v('hook_ta'), hook_en: v('hook_en'), points_ta: [v('pta0'), v('pta1'), v('pta2')], points_en: [v('pen0'), v('pen1'), v('pen2')] };
        try { const r = await call('adm_update', { id: it.id, text }); Object.assign(it, r.item); await admRender(); toast('✓ Saved.'); } catch (er) { toast('⚠️ ' + er.message, 'error'); }
        return;
      }
      if (act === 'art') {
        ad.busy = true; b.disabled = true;
        try { const r = await call('adm_update', { id: it.id, variant: (it.variant % 4) + 1 }); Object.assign(it, r.item); delete ad.imgs[it.id]; } catch (er) { toast('⚠️ ' + er.message, 'error'); }
        ad.busy = false; await admRender(); return;
      }
      if (act === 'skip') { try { const r = await call('adm_update', { id: it.id, status: 'skipped' }); Object.assign(it, r.item); await admRender(); } catch (er) { toast('⚠️ ' + er.message, 'error'); } }
    };
    admLoad();
  }

  // ════════ The Toppers section ════════
  const tp = { exams: [], examId: '', data: null, off: {}, busy: false };
  function showPct() { try { return localStorage.getItem('spo_pct') === '1'; } catch (e) { return false; } }
  async function loadExams() {
    try { tp.exams = (await call('exams')).exams || []; } catch (e) { $('spo-tp-status').innerHTML = '⚠️ ' + esc(e.message); return; }
    const sel = $('spo-tp-exam');
    if (!tp.exams.length) { sel.innerHTML = ''; sel.style.display = 'none'; $('spo-tp-status').textContent = 'No exam results are published to parents yet. Publish results in Exams & Marks, then come back here.'; return; }
    sel.style.display = ''; sel.innerHTML = tp.exams.map(e => '<option value="' + esc(e.id) + '">' + esc(e.name) + '</option>').join('');
    if (!tp.examId || !tp.exams.find(e => e.id === tp.examId)) tp.examId = tp.exams[0].id;
    sel.value = tp.examId;
    await loadToppers();
  }
  async function loadToppers() {
    $('spo-tp-status').textContent = 'Loading…'; $('spo-tp-list').innerHTML = '';
    try { tp.data = await call('toppers', { exam_id: tp.examId }); } catch (e) { $('spo-tp-status').innerHTML = '⚠️ ' + esc(e.message); return; }
    renderToppers();
  }
  function pickedKids(cl) { return cl.toppers.filter(t => !tp.off[tp.examId + ':' + cl.class + ':' + t.id]); }
  // One class a day at the school's usual time, starting with the next good slot
  function toppersTimes() {
    const out = {}; if (!tp.data || !canSchedule()) return out;
    const hm = (SP.postTime() || '19:00').split(':').map(Number);
    const c0 = new Date(); c0.setHours(hm[0], hm[1], 0, 0);
    if (c0.getTime() < Date.now() + 20 * 60000) c0.setDate(c0.getDate() + 1);
    let i = 0;
    tp.data.classes.forEach(cl => { if (!cl.posts.length) { const d = new Date(c0); d.setDate(d.getDate() + i++); out[cl.class] = d; } });
    return out;
  }
  function tpStatus(cl) {
    const p = cl.posts[0]; if (!p) return '';
    if (p.status === 'posted') return '<span style="color:#1E7B34;font-weight:700">✓ Posted</span>';
    if (p.scheduled_at) return '<span style="color:#8B5E00;font-weight:700">🕒 Will post ' + esc(niceWhen(new Date(p.scheduled_at))) + '</span>';
    return '<span style="color:#1E7B34;font-weight:700">✓ In Ready to Post</span>';
  }
  async function renderToppers() {
    const d = tp.data, times = toppersTimes(), waiting = d.classes.filter(cl => !cl.posts.length && pickedKids(cl).length);
    $('spo-tp-status').innerHTML = !d.classes.length ? 'No ranked students in this exam yet (only students present and passed in every subject get a rank).'
      : 'Top 3 of each class by total marks (same rank as the report card; ties share a rank). Untick anyone you do not want on the poster, then '
        + (canSchedule() ? '<b>✅ Approve</b> — one class posts by itself each day at your usual time.' : '<b>✅ Add</b>.');
    $('spo-tp-all').classList.toggle('hidden', waiting.length < 2);
    $('spo-tp-all').textContent = (canSchedule() ? '✅ Approve all ' : '✅ Add all ') + waiting.length + ' classes';
    $('spo-tp-list').innerHTML = d.classes.map(cl => {
      const at = times[cl.class], done = cl.posts.length > 0;
      return '<div style="border:1px solid var(--border);border-radius:12px;padding:10px;background:#FDF8F0">'
        + '<div style="display:flex;justify-content:space-between;gap:6px;font-size:13px;margin-bottom:6px"><b>' + esc(cl.class) + '</b>' + tpStatus(cl) + '</div>'
        + (done ? '' : '<div style="font-size:12.5px;margin-bottom:6px">' + cl.toppers.map(t => '<label style="display:block;cursor:pointer"><input type="checkbox" data-tp="' + esc(cl.class) + '|' + esc(t.id) + '"'
            + (tp.off[tp.examId + ':' + cl.class + ':' + t.id] ? '' : ' checked') + '> ' + ['', '🥇', '🥈', '🥉'][t.rank] + ' ' + esc(t.name) + (t.section ? ' (' + esc(t.section) + ')' : '') + ' — ' + t.pct + '%</label>').join('') + '</div>')
        + '<canvas id="spo-tc-' + esc(cl.class.replace(/[^A-Za-z0-9]/g, '_')) + '" style="width:100%;border-radius:8px;background:' + SANDAL + '"></canvas>'
        + (done ? '' : '<div class="actions" style="margin-top:8px"><button class="btn btn-primary btn-sm" data-tpgo="' + esc(cl.class) + '"' + (pickedKids(cl).length ? '' : ' disabled') + '>'
          + (at ? '✅ Approve — posts ' + esc(niceWhen(at)) : '✅ Add to Ready to Post') + '</button></div>')
        + '</div>';
    }).join('');
    await fontsReady();
    for (const cl of d.classes) await drawClass(cl);
  }
  async function drawClass(cl) {
    const cv = $('spo-tc-' + cl.class.replace(/[^A-Za-z0-9]/g, '_')); if (!cv) return;
    const kids = pickedKids(cl);
    if (!kids.length) { cv.width = 1080; cv.height = 1350; const x = cv.getContext('2d'); x.fillStyle = SANDAL; x.fillRect(0, 0, 1080, 1350); return; }
    await drawToppers(cv, tp.data.exam.name, cl.class, kids, showPct());
  }
  function tpCaptions(cl, kids) {
    const school = (cfg.school && cfg.school.name) || 'our school';
    const line = kids.map(k => ['', '🥇', '🥈', '🥉'][k.rank] + ' ' + k.name + (showPct() ? ' (' + k.pct + '%)' : '')).join('\n');
    const tag = '#' + String(school).replace(/[^A-Za-z0-9]/g, '');
    return {
      title: 'Toppers · ' + cl.class + ' · ' + tp.data.exam.name,
      caption_en: '🏆 Congratulations to our ' + cl.class + ' toppers in the ' + tp.data.exam.name + '!\n' + line + '\nProud of you — keep shining! — ' + school,
      caption_ta: '🏆 ' + tp.data.exam.name + ' தேர்வில் ' + cl.class + ' வகுப்பில் சிறப்பிடம் பெற்ற மாணவர்களுக்கு எங்கள் இனிய வாழ்த்துகள்!',
      hashtags: '#Toppers #ProudMoment #Congratulations ' + (tag.length > 1 ? tag : '')
    };
  }
  async function approveClasses(list) {
    if (tp.busy || !list.length) return;
    tp.busy = true;
    const times = toppersTimes(), errs = []; let last = null;
    if (typeof showLoading === 'function') showLoading('Saving the toppers posters…');
    for (const cl of list) {
      try {
        const kids = pickedKids(cl); if (!kids.length) continue;
        await drawClass(cl);
        const cv = $('spo-tc-' + cl.class.replace(/[^A-Za-z0-9]/g, '_'));
        let url; try { url = toJpeg(cv); } catch (e) { throw new Error('Could not make the picture (a photo did not allow it). Please reload and try again.'); }
        const d = await call('post', Object.assign({ kind: 'toppers', exam_id: tp.examId, class: cl.class, data_url: url }, tpCaptions(cl, kids)));
        const at = times[cl.class];
        if (d.row && at && canSchedule() && !d.row.scheduled_at && d.row.status === 'approved') {
          try { await SP.schedule(d.row.id, at, (d.row.photos || [])[0]); last = at; } catch (e) { throw new Error('Saved in Ready to Post, but it could not be scheduled: ' + e.message); }
        }
      } catch (e) { errs.push(cl.class + ': ' + e.message); }
    }
    if (typeof hideLoading === 'function') hideLoading();
    if (typeof loadPosts === 'function') await loadPosts();
    tp.busy = false;
    await loadToppers();
    if (errs.length) toast('⚠️ ' + errs.join(' · '), 'error');
    else toast(last ? (list.length > 1 ? '✓ All approved. One class posts by itself each day.' : '✓ Approved. It will post by itself ' + niceWhen(last) + '.') : '✓ Added to "Ready to Post".');
  }

  // ════════ 🎬 Ready reels (Dec 2026) ════════
  // Three short Reels made from what is already here — the week's birthday posters, the chosen exam's toppers posters,
  // and the School Website's facility photos — by SD.highlights on this phone / computer (no AI cost).
  // They are made by themselves when this tab opens (one after another); the principal watches and approves,
  // then each posts by itself: birthday and toppers at the next usual posting time, admission on Thursday.
  const rl = { d: null, made: {}, err: {}, busy: '', prog: '', seq: 0, tried: {} };
  const RL = {
    birthday: { icon: '🎂', name: 'Birthday stars of the week', music: 'happy-morning' },
    toppers: { icon: '🏆', name: 'Toppers reel', music: 'proud-moments' },
    admission: { icon: '🎓', name: 'Admissions reel', music: 'proud-moments' }
  };
  function reelsHtml() {
    return '<div class="card" style="margin-bottom:16px">'
      + '<div class="card-title">🎬 Ready reels</div>'
      + '<div class="help" style="margin-top:6px">Short Reels made by themselves from your posters and website photos. Watch each one, then approve — it posts by itself. '
      + 'A reel takes about half a minute to make — please keep this page open meanwhile.</div>'
      + '<div id="spo-rl-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px;margin-top:12px"></div></div>';
  }
  function exName() { const e = (tp.exams || []).find(x => x.id === tp.examId); return e ? e.name : ''; }
  function rlParts(kind) {                         // what goes into the reel (and a key that changes when it changes)
    if (kind === 'birthday') { const l = tiles().slice(0, 10); return { n: l.length, key: (rl.d && rl.d.week) + '|' + l.map(t => t.key + ':' + t.kids.map(k => k.id || k.name).join(',')).join(';') }; }
    if (kind === 'toppers') {
      const cls = tp.data ? tp.data.classes.filter(cl => pickedKids(cl).length).slice(0, 10) : [];
      return { n: cls.length, key: tp.examId + '|' + showPct() + '|' + cls.map(cl => cl.class + ':' + pickedKids(cl).map(k => k.id).join(',')).join(';') };
    }
    const sc = (rl.d && rl.d.scenes) || [];
    return { n: sc.length, key: (rl.d && rl.d.week) + '|' + sc.map(s => s.url + '#' + s.line).join(';') };
  }
  function rlWhy(kind) {                            // why a reel cannot be made yet ('' = it can)
    if (!window.SD || !SD.highlights) return 'The reel maker did not load. Please reload the page.';
    const n = rlParts(kind).n;
    if (kind === 'birthday' && !n) return 'No birthdays in the next 7 days.';
    if (kind === 'toppers' && !tp.examId) return 'No exam results are published to parents yet.';
    if (kind === 'toppers' && !n) return 'No toppers to show for this exam.';
    if (kind === 'admission' && n < 2) return 'Add at least 2 facility photos in 🌐 School Website (Grow) — they become this reel.';
    return '';
  }
  async function rlScenes(kind) {
    await fontsReady();
    const out = [];
    if (kind === 'birthday') {
      for (const t of tiles().slice(0, 10)) {
        const c = document.createElement('canvas'); await drawBirthday(c, t.date, t.kids, t.part, t.parts);
        out.push({ kind: 'photo', src: toJpeg(c), line: 'Happy Birthday! 🎂 ' + dayLabel(t.date) });
      }
    } else if (kind === 'toppers') {
      for (const cl of tp.data.classes) {
        const kids = pickedKids(cl); if (!kids.length) continue;
        const c = document.createElement('canvas'); await drawToppers(c, exName(), cl.class, kids, showPct());
        out.push({ kind: 'photo', src: toJpeg(c), line: cl.class + ' toppers 🏆' });
        if (out.length >= 10) break;
      }
    } else {
      (rl.d.scenes || []).forEach(s => out.push({ kind: 'photo', src: s.url, line: s.line }));
    }
    return out;
  }
  // The cover picture saved with the post (the list and Facebook show it before the reel plays)
  async function rlCover(src) {
    const img = await loadImg(src);
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
    const x = c.getContext('2d'), s = Math.max(1080 / img.width, 1350 / img.height);
    x.fillStyle = SANDAL; x.fillRect(0, 0, 1080, 1350);
    x.drawImage(img, (1080 - img.width * s) / 2, (1350 - img.height * s) / 2, img.width * s, img.height * s);
    return toJpeg(c);
  }
  function rlWhen(kind) {
    if (!canSchedule()) return null;
    const hm = (SP.postTime() || '19:00').split(':').map(Number);
    const c = new Date(); c.setHours(hm[0], hm[1], 0, 0);
    if (kind === 'admission') { while (c.getDay() !== 4) c.setDate(c.getDate() + 1); }       // Thursday, between the Tue / Sat posters
    while (c.getTime() < Date.now() + 20 * 60000) c.setDate(c.getDate() + (kind === 'admission' ? 7 : 1));
    return c;
  }
  function rlCaptions(kind) {
    const school = (cfg.school && cfg.school.name) || 'our school';
    const tag = '#' + String(school).replace(/[^A-Za-z0-9]/g, ''), tg = tag.length > 1 ? ' ' + tag : '';
    if (kind === 'birthday') {
      const names = [];
      tiles().forEach(t => t.kids.forEach(k => names.push(firstName(k.name) + ' (' + classLine(k) + ')')));
      return { title: '🎬 Birthday stars of the week',
        caption_en: '🎂 Happy Birthday to our stars of the week! ' + names.join(', ') + ' — wishing you a year full of joy, learning and success. — Everyone at ' + school,
        caption_ta: '🎂 இந்த வாரம் பிறந்தநாள் கொண்டாடும் எங்கள் செல்லக் குழந்தைகளுக்கு இனிய பிறந்தநாள் வாழ்த்துகள்!',
        hashtags: '#HappyBirthday #BirthdayWishes' + tg };
    }
    if (kind === 'toppers') {
      const lines = tp.data.classes.filter(cl => pickedKids(cl).length).slice(0, 10)
        .map(cl => cl.class + ': ' + pickedKids(cl).map(k => ['', '🥇', '🥈', '🥉'][k.rank] + ' ' + k.name).join(', '));
      return { title: '🎬 Toppers · ' + exName(),
        caption_en: '🏆 Congratulations to our toppers in the ' + exName() + '!\n' + lines.join('\n') + '\nProud of you — keep shining! — ' + school,
        caption_ta: '🏆 ' + exName() + ' தேர்வில் சிறப்பிடம் பெற்ற எங்கள் மாணவர்களுக்கு இனிய வாழ்த்துகள்!',
        hashtags: '#Toppers #ProudMoment #Congratulations' + tg };
    }
    const a = rl.d.adm || {};
    return { title: '🎬 Admissions open ' + (a.year || ''),
      caption_en: '🎓 Admissions open for ' + (a.year || 'the new year') + ' at ' + school + '! Take a look around our school.'
        + (a.classes ? '\n🎒 ' + a.classes : '') + '\n📝 Enquire: ' + rl.d.enquiry_url,
      caption_ta: '🎓 ' + (a.year || '') + ' கல்வியாண்டுக்கான சேர்க்கை தொடங்கியது! எங்கள் பள்ளியைப் பாருங்கள் — இன்றே விசாரியுங்கள்.',
      hashtags: '#AdmissionsOpen #SchoolAdmissions' + tg };
  }
  function rlState(p) {
    if (!p) return '';
    if (p.status === 'posted') return '<span style="color:#1E7B34;font-weight:700">✓ Posted</span>';
    if (p.scheduled_at) return '<span style="color:#8B5E00;font-weight:700">🕒 Will post ' + esc(niceWhen(new Date(p.scheduled_at))) + '</span>';
    return '<span style="color:#1E7B34;font-weight:700">✓ In Ready to Post</span>';
  }
  function rlRender() {
    const box = $('spo-rl-list'); if (!box || !rl.d) return;
    box.innerHTML = ['birthday', 'toppers', 'admission'].map(kind => {
      const R = RL[kind], saved = rl.d.saved && rl.d.saved[kind], m = rl.made[kind];
      if (m && m.key !== rlParts(kind).key) { URL.revokeObjectURL(m.url); delete rl.made[kind]; }
      const made = rl.made[kind], why = rlWhy(kind), at = rlWhen(kind);
      let body;
      if (saved) {
        body = (saved.own_video ? '<video class="vid" style="max-height:300px" controls playsinline preload="none" poster="' + esc((saved.photos || [])[0] || '') + '" src="' + esc(saved.own_video) + '"></video>' : '')
          + '<div class="help" style="margin-top:6px">' + (kind === 'toppers' ? 'Made for this exam.' : 'Made for this week.') + '</div>';
      } else if (rl.busy === kind) {
        body = '<div class="help" id="spo-rl-p-' + kind + '" style="padding:24px 0">' + esc(rl.prog || 'Working…') + '</div>';
      } else if (made) {
        body = '<video class="vid" style="max-height:300px" controls playsinline src="' + made.url + '"></video>'
          + '<div class="help" style="margin-top:4px">' + Math.round(made.seconds) + ' seconds · ' + made.n + ' scenes</div>'
          + '<div class="actions" style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">'
          + '<button class="btn btn-primary btn-sm" data-rl="go" data-k="' + kind + '">' + (at ? '✅ Approve — posts ' + esc(niceWhen(at)) : '✅ Add to Ready to Post') + '</button>'
          + '<button class="btn btn-secondary btn-sm" data-rl="make" data-k="' + kind + '">🔄 Make again</button></div>';
      } else if (why) {
        body = '<div class="help" style="padding:10px 0">' + esc(why) + '</div>';
      } else {
        body = (rl.err[kind] ? '<div class="help" style="color:#B3261E;margin-bottom:6px">⚠️ ' + esc(rl.err[kind]) + '</div>' : '')
          + '<div class="help" style="margin-bottom:8px">' + rlParts(kind).n + ' scene' + (rlParts(kind).n === 1 ? '' : 's') + ' ready'
          + (kind === 'admission' && rl.d.adm && !rl.d.adm.in_season ? ' (your admission season has not started — make it when you want)' : '') + '.</div>'
          + '<button class="btn btn-gold btn-sm" data-rl="make" data-k="' + kind + '"' + (rl.busy ? ' disabled' : '') + '>🎬 Make the reel</button>';
      }
      return '<div style="border:1px solid var(--border);border-radius:12px;padding:10px;background:#FDF8F0">'
        + '<div style="display:flex;justify-content:space-between;gap:6px;font-size:13px;margin-bottom:8px"><b>' + R.icon + ' ' + esc(R.name)
        + (kind === 'toppers' && exName() ? ' · ' + esc(exName()) : '') + '</b>' + rlState(saved) + '</div>' + body + '</div>';
    }).join('');
  }
  async function rlLoad() {
    const seq = ++rl.seq;
    if (!$('spo-rl-list')) return;
    try { const d = await call('reels', { exam_id: tp.examId || '' }); if (seq !== rl.seq) return; rl.d = d; }
    catch (e) { $('spo-rl-list').innerHTML = '<div class="help">⚠️ ' + esc(e.message) + '</div>'; return; }
    rlRender();
    rlAuto();
  }
  // Make, one after another, every reel that is due and not made yet (once per visit — "Make again" is by hand)
  function rlAuto() {
    if (rl.busy || !rl.d) return;
    for (const kind of ['birthday', 'toppers', 'admission']) {
      if (rl.d.saved[kind] || rl.made[kind] || rlWhy(kind)) continue;
      if (kind === 'admission' && !(rl.d.adm && rl.d.adm.in_season)) continue;
      const key = rlParts(kind).key;
      if (rl.tried[kind] === key) continue;
      rl.tried[kind] = key;
      rlMake(kind);
      return;
    }
  }
  async function rlMake(kind) {
    if (rl.busy) return;
    const why = rlWhy(kind); if (why) { toast('⚠️ ' + why, 'error'); return; }
    if (rl.made[kind]) { URL.revokeObjectURL(rl.made[kind].url); delete rl.made[kind]; }
    rl.busy = kind; rl.prog = 'Getting the pictures ready…'; delete rl.err[kind]; rlRender();
    try {
      const parts = rlParts(kind), scenes = await rlScenes(kind);
      if (!scenes.length) throw new Error('Nothing to put in this reel yet.');
      const a = rl.d.adm || {};
      const res = await SD.highlights(scenes, {
        title: kind === 'birthday' ? 'Birthday Stars of the Week' : kind === 'toppers' ? 'Our Toppers' + (exName() ? ' · ' + exName() : '') : 'Admissions Open ' + (a.year || ''),
        dateText: kind === 'admission' ? (a.classes || '') : new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
        end: kind === 'admission' || (kind === 'toppers' && a.in_season) ? 'admission' : 'name',
        music: '../assets/music/' + RL[kind].music + '.mp3', clipSound: false,
        onProgress: (pc, msg) => { rl.prog = msg; const e = $('spo-rl-p-' + kind); if (e) e.textContent = msg; }
      });
      rl.made[kind] = { key: parts.key, n: scenes.length, blob: res.blob, seconds: res.seconds, url: URL.createObjectURL(res.blob), cover: scenes[0].src };
    } catch (e) { rl.err[kind] = e.message; }
    rl.busy = ''; rlRender(); rlAuto();
  }
  function rlPut(url, blob, onPct) {
    if (typeof putFile === 'function') return putFile(url, blob, onPct);
    return fetch(url, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'x-upsert': 'true' }, body: blob })
      .then(r => { if (!r.ok) throw new Error('Could not upload the reel (' + r.status + ').'); });
  }
  async function rlApprove(kind) {
    const m = rl.made[kind]; if (!m || rl.busy) return;
    rl.busy = kind; rl.prog = 'Uploading the reel… 0%'; rlRender();
    const prog = msg => { rl.prog = msg; const e = $('spo-rl-p-' + kind); if (e) e.textContent = msg; };
    try {
      const u = await call('reel_url');
      await rlPut(u.upload_url, m.blob, pc => prog('Uploading the reel… ' + pc + '%'));
      prog('Saving…');
      let cover; try { cover = await rlCover(m.cover); } catch (e) { throw new Error('Could not make the cover picture. Press 🔄 Make again.'); }
      const d = await call('post', Object.assign({ kind: 'reel_' + kind, video: u.public_url, video_seconds: m.seconds, data_url: cover, exam_id: tp.examId || '' }, rlCaptions(kind)));
      const at = rlWhen(kind);
      let when = null;
      if (d.row && at && canSchedule() && !d.row.scheduled_at && d.row.status === 'approved') {
        try { await SP.schedule(d.row.id, at, null, d.row.own_video); when = at; }
        catch (e) { throw new Error('Saved in Ready to Post, but it could not be scheduled: ' + e.message); }
      }
      URL.revokeObjectURL(m.url); delete rl.made[kind];
      toast(when ? '✓ Approved. It will post by itself ' + niceWhen(when) + '.' : '✓ Added to "Ready to Post".');
    } catch (e) { toast('⚠️ ' + e.message, 'error'); }
    rl.busy = '';
    if (typeof loadPosts === 'function') await loadPosts();
    await rlLoad();
  }
  function wireReels() {
    $('spo-rl-list').onclick = e => {
      const b = e.target.closest('button[data-rl]'); if (!b) return;
      if (b.dataset.rl === 'make') return rlMake(b.dataset.k);
      if (b.dataset.rl === 'go') return rlApprove(b.dataset.k);
    };
  }

  // ════════ The Birthdays section ════════
  function build() {
    const box = $('tab-sposters'); if (!box || built) return;
    built = true;
    box.innerHTML =
      reelsHtml()
      + '<div class="card" style="margin-bottom:16px">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">'
      +   '<div class="card-title">🎂 Birthday posters — next 7 days</div>'
      +   '<button class="btn btn-primary btn-sm hidden" id="spo-bd-all">✅ Approve all</button></div>'
      + '<div class="help" id="spo-bd-status" style="margin-top:6px">Loading…</div>'
      + '<div id="spo-bd-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px;margin-top:12px"></div>'
      + '<div class="help" id="spo-bd-none" style="margin-top:10px"></div>'
      + '</div>'
      + '<div class="card" style="margin-bottom:16px">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">'
      +   '<div class="card-title">🏆 Toppers</div>'
      +   '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><select id="spo-tp-exam" class="form-control" style="width:auto;min-width:200px"></select>'
      +   '<label class="tick" style="margin:0;font-weight:500"><input type="checkbox" id="spo-tp-pct"> Show percentage</label>'
      +   '<button class="btn btn-primary btn-sm hidden" id="spo-tp-all">✅ Approve all</button></div></div>'
      + '<div class="help" id="spo-tp-status" style="margin-top:6px">Loading…</div>'
      + '<div id="spo-tp-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px;margin-top:12px"></div>'
      + '</div>'
      + noticeHtml()
      + admHtml();
    wireNotices();
    wireAdmission();
    wireReels();
    $('spo-tp-pct').checked = showPct();
    $('spo-tp-pct').onchange = async e => { try { localStorage.setItem('spo_pct', e.target.checked ? '1' : '0'); } catch (er) {} if (tp.data) for (const cl of tp.data.classes) await drawClass(cl); };
    $('spo-tp-exam').onchange = e => { tp.examId = e.target.value; loadToppers().then(() => rlLoad()); };
    $('spo-tp-all').onclick = () => {
      const list = tp.data.classes.filter(cl => !cl.posts.length && pickedKids(cl).length), times = toppersTimes();
      if (canSchedule() && !window.confirm('Approve the toppers posters for ' + list.length + ' classes? One class posts by itself each day:\n\n'
        + list.map(cl => '• ' + cl.class + ' — ' + (times[cl.class] ? niceWhen(times[cl.class]) : 'Ready to Post')).join('\n'))) return;
      approveClasses(list);
    };
    $('spo-tp-list').onclick = e => { const b = e.target.closest('button[data-tpgo]'); if (b) approveClasses(tp.data.classes.filter(cl => cl.class === b.dataset.tpgo)); };
    $('spo-tp-list').onchange = async e => {
      const t = e.target.closest('input[data-tp]'); if (!t) return;
      const [cls, id] = t.dataset.tp.split('|'), k = tp.examId + ':' + cls + ':' + id;
      if (t.checked) delete tp.off[k]; else tp.off[k] = true;
      const cl = tp.data.classes.find(x => x.class === cls); await drawClass(cl);
      if (rl.d) rlRender();                      // the toppers reel follows the ticks (made again by hand)
      const b = document.querySelector('button[data-tpgo="' + CSS.escape(cls) + '"]'); if (b) b.disabled = !pickedKids(cl).length;
    };
    $('spo-bd-all').onclick = () => approveAll();
    $('spo-bd-list').onclick = e => {
      const b = e.target.closest('button[data-bd]'); if (!b) return;
      const t = tiles().find(t => t.key === b.dataset.bd); if (t) approve([t]);
    };
  }
  // Each tile = one poster: a day's children, split into groups of 6
  function tiles() {
    const out = [];
    (data && data.days || []).forEach(d => {
      if (!d.students.length) return;
      const parts = Math.ceil(d.students.length / PER_POSTER);
      for (let p = 1; p <= parts; p++) {
        const kids = d.students.slice((p - 1) * PER_POSTER, p * PER_POSTER);
        const post = (d.posts || []).find(x => x.part === p) || null;
        out.push({ key: d.date + '#' + p, date: d.date, part: p, parts, kids, post });
      }
    });
    return out;
  }
  function atFor(date) {
    const p = date.split('-').map(Number);
    const at = new Date(p[0], p[1] - 1, p[2], BDAY_HOUR, 0, 0, 0);
    if (at.getTime() > Date.now() + 20 * 60000) return at;
    const now = new Date();
    if (now.toDateString() !== at.toDateString() || now.getHours() >= 21) return null;
    const soon = new Date(Date.now() + 30 * 60000); soon.setMinutes(Math.ceil(soon.getMinutes() / 5) * 5, 0, 0);
    return soon;                                                       // birthday is today: in 30 minutes
  }
  function statusOf(t) {
    const p = t.post; if (!p) return '';
    if (p.status === 'posted') return '<span style="color:#1E7B34;font-weight:700">✓ Posted</span>';
    if (p.scheduled_at) return '<span style="color:#8B5E00;font-weight:700">🕒 Will post ' + esc(niceWhen(new Date(p.scheduled_at))) + '</span>';
    return '<span style="color:#1E7B34;font-weight:700">✓ In Ready to Post</span>';
  }
  async function load() {
    $('spo-bd-status').textContent = 'Loading…';
    try { data = await call('birthdays', { days: 7 }); } catch (e) { $('spo-bd-status').innerHTML = '⚠️ ' + esc(e.message); return; }
    render();
  }
  async function render() {
    const list = tiles(), waiting = list.filter(t => !t.post);
    const total = (data.days || []).reduce((a, d) => a + d.students.length, 0);
    $('spo-bd-status').innerHTML = !total
      ? 'No birthdays in the next 7 days. (Birthdays come from the date of birth in each student\'s record.)'
      : total + ' birthday' + (total > 1 ? 's' : '') + ' this week. Check the names and photos once, then '
        + (canSchedule() ? 'press <b>✅ Approve</b> — each poster posts by itself at 8 AM on the birthday.' : 'press <b>✅ Add</b>. (Connect Facebook in Settings to let them post by themselves.)')
        + ' Children on the "No photos" list, or without an I-card photo, show their initials instead of a photo.';
    $('spo-bd-all').classList.toggle('hidden', waiting.length < 2);
    $('spo-bd-all').textContent = canSchedule() ? '✅ Approve all ' + waiting.length + ' — they post by themselves' : '✅ Add all ' + waiting.length;
    const none = (data.days || []).filter(d => !d.students.length).map(d => dayLabel(d.date));
    $('spo-bd-none').textContent = none.length && total ? 'No birthdays on: ' + none.join(', ') + '.' : '';
    $('spo-bd-list').innerHTML = list.map(t => {
      const at = atFor(t.date);
      return '<div style="border:1px solid var(--border);border-radius:12px;padding:10px;background:#FDF8F0">'
        + '<div style="display:flex;justify-content:space-between;gap:6px;font-size:12px;margin-bottom:6px"><b>' + esc(dayLabel(t.date))
        + (t.parts > 1 ? ' · poster ' + t.part + ' of ' + t.parts : '') + '</b>' + statusOf(t) + '</div>'
        + '<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">' + esc(t.kids.map(k => firstName(k.name) + ' (' + classLine(k) + ')').join(', ')) + '</div>'
        + '<canvas id="spo-c-' + esc(t.key.replace('#', '-')) + '" style="width:100%;border-radius:8px;background:' + SANDAL + '"></canvas>'
        + (t.post ? '' : '<div class="actions" style="margin-top:8px"><button class="btn btn-primary btn-sm" data-bd="' + esc(t.key) + '">'
          + (canSchedule() && at ? '✅ Approve — posts ' + esc(niceWhen(at)) : '✅ Add to Ready to Post') + '</button></div>')
        + '</div>';
    }).join('');
    await fontsReady();
    for (const t of list) { const c = $('spo-c-' + t.key.replace('#', '-')); if (c) await drawBirthday(c, t.date, t.kids, t.part, t.parts); }
  }
  function captions(t) {
    const school = (cfg.school && cfg.school.name) || 'our school';
    const names = t.kids.map(k => firstName(k.name) + ' (' + classLine(k) + ')');
    const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    const tag = '#' + String(school).replace(/[^A-Za-z0-9]/g, '');
    return {
      title: 'Birthday wishes · ' + dayLabel(t.date) + (t.parts > 1 ? ' (' + t.part + ')' : ''),
      caption_en: '🎂 Happy Birthday to our little star' + (names.length > 1 ? 's ' : ' ') + list + '! Wishing you a year full of joy, learning and success. — Everyone at ' + school,
      caption_ta: '🎂 இனிய பிறந்தநாள் வாழ்த்துகள்! ' + list + ' — மகிழ்ச்சியும் வெற்றியும் நிறைந்த ஆண்டாக அமையட்டும்!',
      hashtags: '#HappyBirthday #BirthdayWishes ' + (tag.length > 1 ? tag : '')
    };
  }
  async function saveOne(t) {
    const c = $('spo-c-' + t.key.replace('#', '-'));
    let url; try { url = toJpeg(c); } catch (e) { throw new Error('Could not make the picture (a photo did not allow it). Please reload and try again.'); }
    const d = await call('post', Object.assign({ kind: 'birthday', date: t.date, part: t.part, data_url: url }, captions(t)));
    const at = atFor(t.date);
    if (d.row && canSchedule() && at && !d.row.scheduled_at && d.row.status === 'approved') {
      try { await SP.schedule(d.row.id, at, (d.row.photos || [])[0]); }
      catch (e) { throw new Error('Saved in Ready to Post, but it could not be scheduled: ' + e.message); }
      return at;
    }
    return null;
  }
  async function approve(list) {
    if (busy || !list.length) return;
    busy = true;
    if (typeof showLoading === 'function') showLoading(list.length > 1 ? 'Approving the birthday posters…' : 'Saving the poster…');
    const errs = []; let last = null;
    for (const t of list) { try { last = await saveOne(t) || last; } catch (e) { errs.push(dayLabel(t.date) + ': ' + e.message); } }
    if (typeof hideLoading === 'function') hideLoading();
    if (typeof loadPosts === 'function') await loadPosts();
    busy = false;
    await load();
    if (errs.length) toast('⚠️ ' + errs.join(' · '), 'error');
    else toast(last ? (list.length > 1 ? '✓ All approved. Each birthday poster posts by itself at 8 AM on the day.' : '✓ Approved. It will post by itself ' + niceWhen(last) + '.') : '✓ Added to "Ready to Post".');
  }
  async function approveAll() {
    const waiting = tiles().filter(t => !t.post);
    if (!waiting.length) return;
    if (canSchedule() && !window.confirm('Approve ' + waiting.length + ' birthday poster' + (waiting.length > 1 ? 's' : '') + '? Each posts by itself to Facebook and Instagram:\n\n'
      + waiting.map(t => '• ' + dayLabel(t.date) + ' — ' + t.kids.map(k => firstName(k.name)).join(', ')).join('\n'))) return;
    await approve(waiting);
  }

  window.SPo = {
    drawBirthday,
    init(o) { cfg = Object.assign(cfg, o || {}); cfg.school = Object.assign({ name: '', phone: '' }, (o && o.school) || {}); logoImg = null; },
    drawToppers, drawNotice, drawAdmission,
    async open() { if (!built) build(); await load(); await loadExams(); await rlLoad(); }
  };
})();
