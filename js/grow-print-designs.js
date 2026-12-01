// DigiSmart Grow — print designs (Dec 2026)
// Each design is a print document at its exact size: 1rem = 1% of the page width, so the same layout
// works for A5, A4 or a 10-foot flex. The browser's "Save as PDF" makes a sharp, print-ready file.
(function () {
  const MM = { A4: [210, 297], A5: [148, 210], flex63: [1829, 914], flex84: [2438, 1219], flex105: [3048, 1524], standee: [914, 1829] };
  const SIZE_LABEL = { A4: 'A4 (210 × 297 mm)', A5: 'A5 (148 × 210 mm)', flex63: '6 × 3 ft', flex84: '8 × 4 ft', flex105: '10 × 5 ft', standee: '3 × 6 ft roll-up' };
  const DESIGNS = {
    pamphlet:   { label: 'Admission pamphlet', icon: '📄', sizes: ['A4', 'A5'], pages: 2, note: 'Two sides — print front and back.' },
    flex:       { label: 'Flex banner', icon: '🪧', sizes: ['flex63', 'flex84', 'flex105'], pages: 1, note: 'For the school gate, the main road or events.' },
    prospectus: { label: 'Prospectus', icon: '📘', sizes: ['A4'], pages: 8, note: '8-page A4 booklet — the printer folds and staples it.' },
    standee:    { label: 'Gate standee', icon: '🧍', sizes: ['standee'], pages: 1, note: 'Roll-up standee for the gate or reception.' }
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function cut(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s\S*$/, '') + '…' : t; }
  function paras(t, n) { return String(t || '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean).slice(0, n || 3).map(p => '<p>' + esc(p) + '</p>').join(''); }
  function img(u, cls) { return u ? '<div class="ph ' + (cls || '') + '" style="background-image:url(\'' + esc(u) + '\')"></div>' : '<div class="ph none ' + (cls || '') + '"></div>'; }
  const FONTS = '<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Mukta:wght@400;500;600;700&family=Noto+Sans+Tamil:wght@400;500;600;700&display=swap" rel="stylesheet">';
  const BASE = `
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Mukta,"Noto Sans Tamil",Arial,sans-serif;color:#2B211C;background:#ddd}
.pg{position:relative;overflow:hidden;background:#FBF6EE;page-break-after:always;break-after:page}
.pg:last-child{page-break-after:auto;break-after:auto}
.ta{font-family:"Noto Sans Tamil",Mukta,sans-serif}
.serif{font-family:Fraunces,Georgia,serif}
.m{color:#6B1A1A}.g{color:#C9A14A}
.ph{background:#E8D9C2 center/cover no-repeat}
.ph.none{background:linear-gradient(135deg,#8E2C24,#6B1A1A)}
.fill{position:absolute;inset:0}
.pg>*{flex-shrink:0}
.pg>.grow{flex:1 1 auto;min-height:0;overflow:hidden}
.logo{border-radius:50%;background:#fff;object-fit:contain;border:.25rem solid #C9A14A}
.qr{background:#fff;padding:1rem;border-radius:1.4rem}
.qr img{display:block;width:100%;height:auto}
@media screen{.pg{margin:0 auto 6mm;box-shadow:0 2mm 6mm rgba(0,0,0,.2)}}`;

  function head(st, W, H) {
    return '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>' + esc(st.data.school.name + ' — ' + DESIGNS[st.design].label) + '</title>' + FONTS
      + '<style>@page{size:' + W + 'mm ' + H + 'mm;margin:0}html{font-size:' + (W / 100) + 'mm}' + BASE
      + '.pg{width:' + W + 'mm;height:' + H + 'mm}</style>';
  }
  function size(st) {
    const s = MM[st.size] || MM[DESIGNS[st.design].sizes[0]];
    const b = st.bleed && (st.design === 'pamphlet' || st.design === 'prospectus') ? 6 : 0;
    return [s[0] + b, s[1] + b];
  }
  function facts(st) {
    const s = st.data.school;
    return [s.board && ['📘', 'Curriculum', 'பாடத்திட்டம்', s.board], s.classes && ['🎒', 'Classes', 'வகுப்புகள்', s.classes],
      s.established && ['🏫', 'Since', 'தொடக்கம்', s.established], s.timings && ['🕘', 'Timings', 'நேரம்', s.timings]].filter(Boolean);
  }
  function brand(st, sz) {
    const s = st.data.school;
    return (s.logo ? '<img class="logo" src="' + esc(s.logo) + '" style="width:' + sz + 'rem;height:' + sz + 'rem">' : '')
      + '<div><div class="serif" style="font-size:' + (sz * 0.42) + 'rem;line-height:1.1">' + esc(s.name) + '</div>'
      + '<div style="font-size:' + (sz * 0.22) + 'rem;opacity:.85;margin-top:.3rem">' + esc([s.board, s.classes].filter(Boolean).join(' · ')) + '</div></div>';
  }
  function pts(st, n, fs) {
    return (st.points || []).slice(0, n).map(p => '<div style="display:flex;gap:' + (fs * 0.5) + 'rem;align-items:flex-start"><span style="flex:0 0 ' + (fs * 0.55) + 'rem;height:' + (fs * 0.55) + 'rem;margin-top:' + (fs * 0.35) + 'rem;border-radius:50%;background:#C9A14A"></span>'
      + '<div><div style="font-size:' + fs + 'rem;font-weight:700;line-height:1.2">' + esc(p.en) + '</div>' + (p.ta ? '<div class="ta" style="font-size:' + (fs * 0.72) + 'rem;color:#6E625A;line-height:1.35">' + esc(p.ta) + '</div>' : '') + '</div></div>').join('');
  }
  function qrBlock(st, w, fs, dark) {
    return '<div style="display:flex;gap:' + (fs) + 'rem;align-items:center"><div class="qr" style="width:' + w + 'rem;flex:0 0 ' + w + 'rem"><img src="' + st.qr + '"></div>'
      + '<div style="color:' + (dark ? '#fff' : '#2B211C') + '"><div style="font-size:' + fs + 'rem;font-weight:700;line-height:1.2">Scan to enquire</div>'
      + '<div class="ta" style="font-size:' + (fs * 0.75) + 'rem;opacity:.85">விசாரிக்க ஸ்கேன் செய்யவும்</div>'
      + (st.data.school.phone ? '<div style="white-space:nowrap;font-size:' + (fs * 1.25) + 'rem;font-weight:700;margin-top:' + (fs * 0.4) + 'rem;color:' + (dark ? '#E9D29A' : '#6B1A1A') + '">📞 ' + esc(st.data.school.phone) + '</div>' : '') + '</div></div>';
  }

  // ═══════ Pamphlet: front + back ═══════
  function pamphlet(st) {
    const [W, H] = size(st), d = st.data, s = d.school, ph = st.photos, R = H / W * 100;   // page height in rem
    const front = `<div class="pg" style="display:flex;flex-direction:column">
  <div style="background:#6B1A1A;color:#fff;padding:4rem 5rem 3rem;display:flex;gap:2.5rem;align-items:center">${brand(st, 11)}</div>
  <div style="position:relative;height:${R * 0.31}rem">${img(ph[0], 'fill')}
    <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(43,12,10,0) 55%,rgba(43,12,10,.55) 100%)"></div>
    <div style="position:absolute;left:5rem;bottom:3rem;background:#C9A14A;color:#3A1A0E;border-radius:99rem;padding:1.2rem 3rem;font-weight:700;font-size:3.4rem">Admissions open ${esc(st.year)}</div>
    </div>
  <div class="grow" style="padding:4rem 5rem 2rem">
    <div class="serif m" style="font-size:7rem;line-height:1.05">${esc(st.headline_en)}</div>
    ${st.headline_ta ? '<div class="ta m" style="font-size:4.2rem;margin-top:1rem;font-weight:600">' + esc(st.headline_ta) + '</div>' : ''}
    ${st.sub_en ? '<div style="font-size:3.4rem;color:#5C534B;margin-top:1.6rem">' + esc(st.sub_en) + '</div>' : ''}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:2.2rem 4rem;margin-top:3.4rem">${pts(st, 6, 3.3)}</div>
  </div>
  <div style="background:#F3E7D3;padding:3rem 5rem;display:flex;justify-content:space-between;align-items:center;gap:3rem">
    ${qrBlock(st, 20, 3.4)}
    <div style="text-align:right;font-size:3rem;color:#5C534B;max-width:36rem">${esc(cut(s.address, 90))}${s.website ? '<div class="m" style="font-weight:700;margin-top:.6rem">🌐 ' + esc(s.website) + '</div>' : ''}</div>
  </div></div>`;
    const fac = d.facilities.slice(0, 4), info = facts(st);
    const back = `<div class="pg" style="display:flex;flex-direction:column"><div class="grow" style="padding:5rem 5rem 2rem">
  <div class="serif m" style="font-size:6rem">About us <span class="ta" style="font-size:3.6rem;font-family:'Noto Sans Tamil'">· எங்களைப் பற்றி</span></div>
  <div style="font-size:3.1rem;line-height:1.5;margin-top:1.6rem;color:#43372F">${esc(cut(d.about_en || st.sub_en, 360))}</div>
  ${d.about_ta ? '<div class="ta" style="font-size:2.8rem;line-height:1.55;margin-top:1.2rem;color:#6E625A">' + esc(cut(d.about_ta, 240)) + '</div>' : ''}
  ${info.length ? '<div style="display:grid;grid-template-columns:repeat(' + info.length + ',1fr);gap:2rem;margin-top:3rem">' + info.map(f => '<div style="background:#6B1A1A;color:#fff;border-radius:2rem;padding:2rem"><div style="font-size:2.2rem;color:#E9D29A">' + f[0] + ' ' + f[1] + ' · <span class="ta">' + f[2] + '</span></div><div style="font-size:2.9rem;font-weight:700;margin-top:.5rem;line-height:1.2">' + esc(f[3]) + '</div></div>').join('') + '</div>' : ''}
  ${fac.length ? '<div class="serif m" style="font-size:4.4rem;margin-top:3.4rem">Our facilities <span class="ta" style="font-size:3rem;font-family:\'Noto Sans Tamil\'">· வசதிகள்</span></div><div style="display:grid;grid-template-columns:repeat(' + fac.length + ',1fr);gap:2rem;margin-top:2rem">'
      + fac.map(f => '<div style="background:#fff;border-radius:2rem;overflow:hidden;border:.2rem solid #EADBC6"><div class="ph' + (f.photo ? '' : ' none') + '" style="height:' + (fac.length > 3 ? 15 : 20) + 'rem;' + (f.photo ? 'background-image:url(\'' + esc(f.photo) + '\')' : '') + '"></div><div style="padding:1.4rem 1.6rem;font-size:' + (fac.length > 3 ? 2.6 : 3) + 'rem;font-weight:700;line-height:1.2" class="m">' + esc(f.title) + '</div></div>').join('') + '</div>'
    : (d.highlights.length ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:2rem;margin-top:4rem">' + pts({ points: d.highlights.map(h => ({ en: h })) }, 8, 3.4) + '</div>' : '')}
  </div>
  <div style="background:#6B1A1A;color:#F5E6C8;padding:3rem 5rem;display:flex;gap:4rem;align-items:center;justify-content:space-between">
    <div style="font-size:3rem;line-height:1.6;max-width:56rem">
      <div class="serif" style="font-size:4.4rem;color:#fff">${esc(st.cta_en || 'Visit us today')}</div>${st.cta_ta ? '<div class="ta" style="font-size:2.8rem;color:#E9D29A">' + esc(st.cta_ta) + '</div>' : ''}
      <div style="margin-top:1rem">📍 ${esc(cut(s.address, 110))}</div>${s.phone ? '<div>📞 ' + esc(s.phone) + (s.whatsapp && s.whatsapp !== s.phone ? ' · 💬 ' + esc(s.whatsapp) : '') + '</div>' : ''}${s.website ? '<div>🌐 ' + esc(s.website) + '</div>' : ''}
    </div>
    <div class="qr" style="width:19rem;flex:0 0 19rem"><img src="${st.qr}"></div>
  </div></div>`;
    return head(st, W, H) + '</head><body>' + front + back + '</body></html>';
  }

  // ═══════ Flex banner (landscape, 2 : 1) ═══════
  function flex(st) {
    const [W, H] = size(st), s = st.data.school, ph = st.photos;
    const body = `<div class="pg" style="display:flex">
  <div style="flex:0 0 56%;padding:3.4rem 3.6rem;display:flex;flex-direction:column;background:#FBF6EE">
    <div style="display:flex;gap:1.6rem;align-items:center" class="m">${brand(st, 8)}</div>
    <div style="display:inline-block;align-self:flex-start;background:#C9A14A;color:#3A1A0E;border-radius:99rem;padding:.8rem 2.2rem;font-weight:700;font-size:2.2rem;margin-top:2rem;white-space:nowrap">Admissions open ${esc(st.year)}</div>
    <div class="serif m" style="font-size:4.4rem;line-height:1.05;margin-top:1.6rem">${esc(st.headline_en)}</div>
    ${st.headline_ta ? '<div class="ta m" style="font-size:2.4rem;font-weight:600;margin-top:.6rem">' + esc(st.headline_ta) + '</div>' : ''}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.2rem 2.4rem;margin-top:2rem">${pts(st, 4, 1.9)}</div>
    <div style="flex:1"></div>
    ${s.phone ? '<div style="display:flex;gap:2rem;align-items:center"><div style="background:#6B1A1A;color:#fff;border-radius:1.6rem;padding:1rem 2.4rem;font-size:3.6rem;font-weight:700;white-space:nowrap">📞 ' + esc(s.phone) + '</div><div style="font-size:2rem;color:#5C534B;max-width:22rem">' + esc(cut(s.address, 70)) + '</div></div>' : ''}
  </div>
  <div style="flex:1;position:relative;display:grid;grid-template-rows:1.4fr 1fr;grid-template-columns:1fr 1fr;gap:.6rem;background:#6B1A1A;padding:.6rem">
    <div class="ph${ph[0] ? '' : ' none'}" style="grid-column:1/3;${ph[0] ? 'background-image:url(\'' + esc(ph[0]) + '\')' : ''}"></div>
    <div class="ph${ph[1] ? '' : ' none'}" style="${ph[1] ? 'background-image:url(\'' + esc(ph[1]) + '\')' : ''}"></div>
    <div class="ph${ph[2] ? '' : ' none'}" style="${ph[2] ? 'background-image:url(\'' + esc(ph[2]) + '\')' : ''}"></div>
    <div style="position:absolute;right:2rem;bottom:2rem;background:#fff;border-radius:2rem;padding:1.4rem;text-align:center;box-shadow:0 .5rem 2rem rgba(0,0,0,.3)">
      <img src="${st.qr}" style="width:13rem;display:block"><div style="font-size:1.6rem;font-weight:700;margin-top:.6rem" class="m">Scan to enquire</div><div class="ta" style="font-size:1.2rem;color:#6E625A">விசாரிக்க ஸ்கேன் செய்யவும்</div></div>
  </div></div>`;
    return head(st, W, H) + '</head><body>' + body + '</body></html>';
  }

  // ═══════ Gate standee (portrait, 1 : 2) ═══════
  function standee(st) {
    const [W, H] = size(st), s = st.data.school, ph = st.photos;
    const body = `<div class="pg" style="display:flex;flex-direction:column">
  <div style="background:#6B1A1A;color:#fff;padding:6rem 6rem 5rem;display:flex;gap:3rem;align-items:center">${brand(st, 15)}</div>
  <div style="position:relative;height:50rem">${img(ph[0], 'fill')}
    <div style="position:absolute;left:6rem;right:6rem;bottom:-5rem;background:#C9A14A;color:#3A1A0E;border-radius:3rem;padding:3rem 4rem;text-align:center">
      <div style="font-weight:700;font-size:6rem;line-height:1.1;white-space:nowrap">Admissions open ${esc(st.year)}</div><div class="ta" style="font-size:4.2rem;font-weight:600">சேர்க்கை நடைபெறுகிறது</div></div></div>
  <div style="padding:10rem 6rem 0;flex:1 1 auto;flex-shrink:1;overflow:hidden">
    <div class="serif m" style="font-size:8rem;line-height:1.05;text-align:center">${esc(st.headline_en)}</div>
    ${st.headline_ta ? '<div class="ta m" style="font-size:5rem;font-weight:600;text-align:center;margin-top:1.4rem">' + esc(st.headline_ta) + '</div>' : ''}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:3.4rem 3rem;margin-top:5rem">${pts(st, 6, 4.4)}</div>
  </div>
  <div style="background:#6B1A1A;padding:5rem 6rem;display:flex;justify-content:center">${qrBlock(st, 30, 4.6, true)}</div>
  ${s.website ? '<div style="background:#4A1010;color:#E9D29A;text-align:center;font-size:4rem;padding:2.4rem">🌐 ' + esc(s.website) + '</div>' : ''}
</div>`;
    return head(st, W, H) + '</head><body>' + body + '</body></html>';
  }

  // ═══════ Prospectus: 8 A4 pages ═══════
  function prospectus(st) {
    const [W, H] = size(st), d = st.data, s = d.school, ph = st.photos;
    const allPh = ph.concat(d.photos, d.post_photos).filter((u, i, a) => u && a.indexOf(u) === i);
    let n = 0;
    const foot = () => { n++; return '<div style="position:absolute;left:6rem;right:6rem;bottom:3.6rem;display:flex;justify-content:space-between;font-size:2.2rem;color:#8A7F76;border-top:.2rem solid #EADBC6;padding-top:1.4rem"><span>' + esc(s.name) + '</span><span>' + n + '</span></div>'; };
    const title = (en, ta) => '<div class="serif m" style="font-size:7rem;line-height:1.1">' + esc(en) + '</div>' + (ta ? '<div class="ta g" style="font-size:3.4rem;font-weight:600;margin-top:.6rem">' + esc(ta) + '</div>' : '') + '<div style="width:14rem;height:.8rem;background:#C9A14A;margin:2.4rem 0 3.4rem"></div>';
    const P = 'padding:9rem 6rem 12rem';
    const pages = [];
    // 1 — cover
    n++;
    pages.push(`<div class="pg" style="display:flex;flex-direction:column;background:#6B1A1A;color:#fff">
  <div style="position:relative;height:62%">${img(ph[0], 'fill')}<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(107,26,26,.1) 40%,#6B1A1A 100%)"></div></div>
  <div style="padding:0 7rem;margin-top:-14rem;position:relative">
    ${s.logo ? '<img class="logo" src="' + esc(s.logo) + '" style="width:22rem;height:22rem">' : ''}
    <div class="serif" style="font-size:9rem;line-height:1.05;margin-top:2.4rem">${esc(s.name)}</div>
    <div style="font-size:4rem;color:#E9D29A;margin-top:1.4rem">Prospectus ${esc(st.year)} · <span class="ta">விளக்கக் கையேடு</span></div>
    ${d.tagline ? '<div style="font-size:3.6rem;margin-top:2.4rem;color:#F5E6C8">' + esc(d.tagline) + '</div>' : ''}
  </div></div>`);
    // 2 — about
    pages.push(`<div class="pg" style="${P}">${title('Welcome', 'வரவேற்கிறோம்')}
  <div style="font-size:3.4rem;line-height:1.6;color:#43372F">${paras(cut(d.about_en || st.sub_en, 900), 3)}</div>
  ${d.about_ta ? '<div class="ta" style="font-size:3rem;line-height:1.65;color:#6E625A;margin-top:2.4rem">' + paras(cut(d.about_ta, 700), 2) + '</div>' : ''}
  ${allPh[1] ? '<div class="ph" style="height:58rem;border-radius:3rem;margin-top:4rem;background-image:url(\'' + esc(allPh[1]) + '\')"></div>' : ''}${foot()}</div>`);
    // 3 — principal, vision, mission
    const pr = d.principal;
    pages.push(`<div class="pg" style="${P}">${title('From the ' + (pr.role || 'Principal'), 'முதல்வரின் செய்தி')}
  <div style="display:flex;gap:4rem;align-items:flex-start">${pr.photo ? '<div class="ph" style="flex:0 0 30rem;height:38rem;border-radius:3rem;background-image:url(\'' + esc(pr.photo) + '\')"></div>' : ''}
    <div style="font-size:3.3rem;line-height:1.6;color:#43372F"><div class="serif g" style="font-size:12rem;line-height:.6;height:5rem">“</div>${paras(cut(pr.msg || d.about_en, 800), 3)}
      ${pr.name ? '<div style="margin-top:2rem"><b class="m" style="font-size:3.6rem">' + esc(pr.name) + '</b><div style="font-size:2.8rem;color:#8A7F76">' + esc(pr.role) + '</div></div>' : ''}</div></div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:3rem;margin-top:5rem">
    ${d.vision ? '<div style="background:#fff;border:.3rem solid #EADBC6;border-radius:3rem;padding:4rem"><div class="serif m" style="font-size:4.6rem">Our Vision</div><div class="ta g" style="font-size:2.6rem">எங்கள் நோக்கு</div><div style="font-size:3.2rem;line-height:1.55;margin-top:1.6rem">' + esc(cut(d.vision, 260)) + '</div></div>' : ''}
    ${d.mission ? '<div style="background:#fff;border:.3rem solid #EADBC6;border-radius:3rem;padding:4rem"><div class="serif m" style="font-size:4.6rem">Our Mission</div><div class="ta g" style="font-size:2.6rem">எங்கள் இலக்கு</div><div style="font-size:3.2rem;line-height:1.55;margin-top:1.6rem">' + esc(cut(d.mission, 260)) + '</div></div>' : ''}
  </div>${foot()}</div>`);
    // 4 — facilities
    const fac = d.facilities.slice(0, 6);
    pages.push(`<div class="pg" style="${P}">${title('Our facilities', 'எங்கள் வசதிகள்')}
  ${fac.length ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:3rem">' + fac.map(f => '<div style="background:#fff;border-radius:3rem;overflow:hidden;border:.3rem solid #EADBC6"><div class="ph' + (f.photo ? '' : ' none') + '" style="height:' + (fac.length > 4 ? 24 : 34) + 'rem;' + (f.photo ? 'background-image:url(\'' + esc(f.photo) + '\')' : '') + '"></div><div style="padding:2.4rem 2.8rem"><div class="m" style="font-size:3.8rem;font-weight:700">' + esc(f.title) + '</div>' + (f.text ? '<div style="font-size:2.8rem;color:#5C534B;line-height:1.4">' + esc(cut(f.text, 120)) + '</div>' : '') + '</div></div>').join('') + '</div>'
      : '<div style="display:grid;gap:3rem">' + pts(st, 6, 4) + '</div>'}${foot()}</div>`);
    // 5 — classes & learning
    const info = facts(st);
    pages.push(`<div class="pg" style="${P}">${title('Classes & learning', 'வகுப்புகளும் கற்றலும்')}
  ${info.length ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:3rem">' + info.map(f => '<div style="background:#6B1A1A;color:#fff;border-radius:3rem;padding:3.4rem"><div style="font-size:2.8rem;color:#E9D29A">' + f[0] + ' ' + f[1] + ' · <span class="ta">' + f[2] + '</span></div><div style="font-size:4rem;font-weight:700;margin-top:1rem;line-height:1.2">' + esc(f[3]) + '</div></div>').join('') + '</div>' : ''}
  <div class="serif m" style="font-size:5rem;margin-top:5rem">What makes us different</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:3rem 3rem;margin-top:3rem">${pts({ points: (st.points || []).length ? st.points : d.highlights.map(h => ({ en: h })) }, 6, 3.4)}</div>${foot()}</div>`);
    // 6 — achievements & parents' words
    const ach = d.achievements.slice(0, 4), w = d.words.slice(0, 3);
    pages.push(`<div class="pg" style="${P}">${title(ach.length ? 'Proud moments' : 'What parents say', ach.length ? 'பெருமைமிகு தருணங்கள்' : 'பெற்றோர் சொல்வது')}
  ${ach.length ? '<div style="display:grid;gap:2.4rem">' + ach.map(a => '<div style="display:flex;gap:2.4rem;align-items:flex-start"><div style="font-size:5rem">🏆</div><div><div class="m" style="font-size:3.8rem;font-weight:700">' + esc(a.title) + '</div>' + (a.text ? '<div style="font-size:3rem;color:#5C534B">' + esc(cut(a.text, 140)) + '</div>' : '') + '</div></div>').join('') + '</div>' : ''}
  ${w.length ? (ach.length ? '<div class="serif m" style="font-size:5rem;margin:6rem 0 3rem">What parents say</div>' : '') + '<div style="display:grid;gap:3rem">' + w.map(x => '<div style="background:#fff;border:.3rem solid #EADBC6;border-radius:3rem;padding:4rem 4rem 3.4rem"><div class="serif g" style="font-size:10rem;line-height:.5;height:4rem">“</div><div style="font-size:3.2rem;line-height:1.55">' + esc(cut(x.text, 260)) + '</div><div class="m" style="font-size:3rem;font-weight:700;margin-top:1.6rem">— ' + esc(x.name) + (x.cls ? '<span style="font-weight:400;color:#8A7F76">, parent (' + esc(x.cls) + ')</span>' : '') + '</div></div>').join('') + '</div>' : ''}
  ${!ach.length && !w.length ? '<div style="font-size:3.4rem;color:#8A7F76">Add achievements on the School Website page and approve parents\' words in Reviews — they appear here.</div>' : ''}${foot()}</div>`);
    // 7 — life at school (photos)
    const gal = allPh.slice(2, 8);
    pages.push(`<div class="pg" style="${P}">${title('Life at school', 'பள்ளி வாழ்க்கை')}
  <div style="display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:44rem;gap:2.4rem">${(gal.length ? gal : [null, null, null, null]).map(u => '<div class="ph' + (u ? '' : ' none') + '" style="border-radius:2.4rem;' + (u ? 'background-image:url(\'' + esc(u) + '\')' : '') + '"></div>').join('')}</div>${foot()}</div>`);
    // 8 — admission steps + contact (back cover)
    n++;
    pages.push(`<div class="pg" style="background:#6B1A1A;color:#F5E6C8;padding:9rem 7rem">
  <div class="serif" style="font-size:7rem;color:#fff">How to join</div><div class="ta" style="font-size:3.4rem;color:#E9D29A">சேர்க்கை முறை</div>
  <div style="display:grid;gap:3rem;margin-top:5rem">${[['Enquire', 'விசாரியுங்கள்', 'Scan the QR code or call us.'], ['Visit the school', 'பள்ளிக்கு வாருங்கள்', 'Meet our teachers and see the classrooms.'],
    ['Fill the form', 'விண்ணப்பம் நிரப்புங்கள்', 'Our office helps you with the form and documents.'], ['Join us', 'சேருங்கள்', 'Welcome to the family!']]
    .map((x, i) => '<div style="display:flex;gap:3rem;align-items:center"><div style="flex:0 0 11rem;height:11rem;border-radius:50%;background:#C9A14A;color:#3A1A0E;font-size:6rem;font-weight:700;display:flex;align-items:center;justify-content:center">' + (i + 1) + '</div><div><div style="font-size:4.4rem;font-weight:700;color:#fff">' + x[0] + ' <span class="ta" style="font-size:3rem;color:#E9D29A">· ' + x[1] + '</span></div><div style="font-size:3.2rem">' + x[2] + '</div></div></div>').join('')}</div>
  <div style="position:absolute;left:7rem;right:7rem;bottom:8rem;display:flex;gap:5rem;align-items:center">
    <div class="qr" style="width:34rem;flex:0 0 34rem"><img src="${st.qr}"></div>
    <div style="font-size:3.4rem;line-height:1.65"><div class="serif" style="font-size:5rem;color:#fff">${esc(s.name)}</div>📍 ${esc(cut(s.address, 120))}${s.phone ? '<br>📞 ' + esc(s.phone) : ''}${s.email ? '<br>✉️ ' + esc(s.email) : ''}${s.website ? '<br>🌐 ' + esc(s.website) : ''}</div>
  </div></div>`);
    return head(st, W, H) + '</head><body>' + pages.join('') + '</body></html>';
  }

  const BUILD = { pamphlet, flex, standee, prospectus };
  window.GP = { DESIGNS, MM, SIZE_LABEL, build: st => BUILD[st.design](st), size };
})();
