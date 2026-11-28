// DigiSmart ERP — School Posters (a tab inside Social Media Posts, Nov 2026)
// Ready-made posters drawn in the browser with the school logo and name, then saved into
// "Ready to Post" and put on the schedule (they post by themselves).
//
// Step A — 🎂 Birthdays: the coming week's birthdays from the ERP's dates of birth.
//   One poster a day (up to 6 children each; more children → a second poster), with the I-card
//   photo, name and class. Children on the "No photos" list, or without a photo, get a name-only spot.
//   Approve → posts by itself at 8 AM on the birthday.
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

  // ════════ The Birthdays section ════════
  function build() {
    const box = $('tab-sposters'); if (!box || built) return;
    built = true;
    box.innerHTML =
      '<div class="card" style="margin-bottom:16px">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">'
      +   '<div class="card-title">🎂 Birthday posters — next 7 days</div>'
      +   '<button class="btn btn-primary btn-sm hidden" id="spo-bd-all">✅ Approve all</button></div>'
      + '<div class="help" id="spo-bd-status" style="margin-top:6px">Loading…</div>'
      + '<div id="spo-bd-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px;margin-top:12px"></div>'
      + '<div class="help" id="spo-bd-none" style="margin-top:10px"></div>'
      + '</div>'
      + '<div class="card"><div class="card-title">🏆 Toppers · 📢 Notices · 🎓 Admission campaign</div>'
      + '<div class="help" style="margin-top:6px">Coming next.</div></div>';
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
      try { await SP.schedule(d.row.id, at); }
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
    async open() { if (!built) build(); await load(); }
  };
})();
