// DigiSmart ERP — Sidebar Component

// ── Top of the sidebar: this school's name (saved at login) and logo ──
function sbSchoolName() {
  var n = '';
  try { n = sessionStorage.getItem('school_name') || ''; } catch (e) {}
  return (n && n !== 'undefined' && n !== 'null') ? n : 'DigiSmart ERP';
}
function sbTagline() {
  var staff = (typeof STAFF_NAME !== 'undefined' && STAFF_NAME) ? STAFF_NAME : '';
  return staff ? 'Staff: ' + staff : 'DigiSmart ERP';
}
function sbInitials(name) {
  // a short capital first word is the school's own short name: "A.R.K. Global…" / "ARK Global…" -> ARK
  var first = String(name || '').trim().split(/\s+/)[0].replace(/\./g, '');
  if (/^[A-Z]{2,4}$/.test(first)) return first;
  return String(name || 'DS').replace(/[^A-Za-z\s]/g, ' ').trim().split(/\s+/)
    .filter(function (w) { return w.length > 0; }).slice(0, 2)
    .map(function (w) { return w[0]; }).join('').toUpperCase() || 'DS';
}
function sbEsc(t) {
  return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
// Re-mark the open item after a page changes its #tab (e.g. I-Card <-> Timetable)
function sbMarkCurrent() {
  document.querySelectorAll('#sidebar a.nav-item').forEach(function (a) {
    a.classList.toggle('active', sbIsCurrent(a.getAttribute('href')));
  });
}

// Is this menu item the page that is open? (by file name; the Timetable item is
// the I-Card page opened on its #timetable tab)
function sbIsCurrent(href) {
  var here = (location.pathname.split('/').pop() || '').toLowerCase();
  var parts = String(href).toLowerCase().split('#');
  if (parts[0] !== here) return false;
  var hash = (location.hash || '').replace('#', '').toLowerCase();
  return (parts[1] || '') === hash;
}

// The school logo saved in I-Card settings, if there is one
async function sbLoadLogo() {
  try {
    if (typeof supabase === 'undefined' || typeof SCHOOL_ID === 'undefined') return;
    var r = await supabase.from('icard_settings').select('logo_url').eq('school_id', SCHOOL_ID).limit(1);
    var url = r && r.data && r.data[0] && r.data[0].logo_url;
    var box = document.getElementById('brand-logo');
    if (url && box && /^(https:|data:image\/)/.test(url)) {
      box.innerHTML = '<img src="' + sbEsc(url) + '" alt="" style="width:100%;height:100%;object-fit:contain;border-radius:inherit;background:#fff">';
    }
  } catch (e) {}
}
// Call renderSidebar('admission') to highlight the correct nav item

// ══ DigiSmart Grow (Dec 2026) ══ — the school's marketing app, at grow.digismartschool.com.
// The same pages (Social Media Posts, School Website, Admission Enquiries) open with the Grow menu.
function sbIsGrow() {
  try { return /^grow\./.test(location.hostname) || sessionStorage.getItem('digismart_app') === 'grow'; } catch (e) { return false; }
}
var GROW_URL = 'https://grow.digismartschool.com';
// The ERP's "Open Grow" link carries the login, so the owner does not sign in twice
function sbGrowLink(go) {
  var q = function (k) { try { return encodeURIComponent(sessionStorage.getItem(k) || ''); } catch (e) { return ''; } };
  var t = q('digismart_session_token');
  return t ? GROW_URL + '/grow.html#t=' + t + '&sid=' + q('digismart_school_id') + '&code=' + q('digismart_school_code') + '&staff=' + q('digismart_staff_name') + (go ? '&go=' + encodeURIComponent(go) : '') : GROW_URL;
}
function renderGrowSidebar() {
  var staff = typeof USER_ROLE !== 'undefined' && USER_ROLE === 'staff';
  var lvl = typeof moduleLevel === 'function' ? moduleLevel('social') : 'full';
  var hasSocial = !staff || (typeof ALLOWED_MODULES !== 'undefined' && ALLOWED_MODULES.indexOf('social') !== -1);
  var hasEnq = !staff || (typeof ALLOWED_MODULES !== 'undefined' && ALLOWED_MODULES.indexOf('enquiry') !== -1);
  var full = hasSocial && (!staff || lvl !== 'upload');
  var erp = sessionStorage.getItem('digismart_has_erp') !== '0';
  var nav = [];
  if (full) nav.push({ group: 'Home', items: [{ icon: '🏠', label: 'Marketing desk', href: 'grow-home.html' }] });
  if (hasSocial) nav.push({ group: 'Social media', items: full ? [
    { icon: '➕', label: 'New post', href: 'social-posts.html#new' },
    { icon: '⏳', label: 'Check & approve', href: 'social-posts.html#wait' },
    { icon: '✅', label: 'Ready to post', href: 'social-posts.html#ready' },
    { icon: '📅', label: 'Calendar', href: 'social-posts.html#cal' },
    { icon: '💬', label: 'Inbox', href: 'social-posts.html#inbox' },
    { icon: '📊', label: 'Results', href: 'social-posts.html#results' },
    { icon: '📣', label: 'Paid ads', href: 'grow-ads.html' },
    { icon: '📚', label: 'Posted', href: 'social-posts.html#done' }
  ] : [{ icon: '📸', label: 'Send photos', href: 'social-posts.html' }] });
  if (full) nav.push({ group: 'Ready-made posters', items: [
    { icon: '🖨', label: 'Print designs', href: 'grow-print.html' },
    { icon: '🎉', label: 'School posters', href: 'social-posts.html#sposters' },
    { icon: '🗓', label: 'Daily posters', href: 'social-posts.html#daily' },
    { icon: '🪔', label: 'Festival wishes', href: 'social-posts.html#festival' }
  ] });
  if (hasEnq) nav.push({ group: 'Admissions', items: [{ icon: '📋', label: 'Admission enquiries', href: 'enquiries.html' },
    { icon: '💬', label: 'Follow-up & visits', href: 'grow-followup.html#msgs' }].concat(full ? [{ icon: '⭐', label: 'Reviews & parents\' words', href: 'grow-reviews.html#ask' }, { icon: '🤝', label: 'Parent referrals', href: 'grow-referrals.html#who' }] : []) });
  if (full) {
    var setup = [{ icon: '🌐', label: 'School website', href: 'school-website.html' }, { icon: '👩‍🏫', label: 'Careers (job applications)', href: 'grow-careers.html' }];
    if (!erp) setup.push({ icon: '👨‍🎓', label: 'Students (for birthdays)', href: 'grow-students.html' });
    setup.push({ icon: '⚙️', label: 'Connect & settings', href: 'social-posts.html#settings' });
    nav.push({ group: 'Setup', items: setup });
  }
  var html = '<div class="sidebar-brand"><div class="brand-logo" id="brand-logo">' + sbEsc(sbInitials(sbSchoolName())) + '</div>'
    + '<div class="brand-text"><div class="name" style="line-height:1.3">' + sbEsc(sbSchoolName()) + '</div><div class="tagline">✦ DigiSmart Grow</div></div></div>'
    + '<div style="margin:0 14px 12px;display:flex;gap:6px">'
    + '<a href="javascript:void(0)" onclick="erpLogout()" style="flex:1;display:flex;align-items:center;justify-content:center;gap:6px;padding:7px 10px;border:1px solid rgba(255,255,255,.2);border-radius:8px;color:#E8C99A;font-size:12px;font-weight:600;text-decoration:none">🚪 Logout</a>'
    + (erp && !staff ? '<a href="https://erp.digismartschool.com" target="_blank" rel="noopener" style="flex:1;display:flex;align-items:center;justify-content:center;gap:6px;padding:7px 10px;border:1px solid rgba(255,255,255,.2);border-radius:8px;color:#E8C99A;font-size:12px;font-weight:600;text-decoration:none">ERP ↗</a>' : '')
    + '</div>';
  if (staff && typeof STAFF_NAME !== 'undefined' && STAFF_NAME) {
    html += '<div style="margin:0 14px 10px;padding:8px 10px;background:rgba(255,255,255,.08);border-radius:8px;font-size:11px;color:#E8C99A">👤 ' + sbEsc(STAFF_NAME) + ' <span style="opacity:.7">· Staff</span></div>';
  }
  nav.forEach(function (g) {
    html += '<div class="nav-group"><div class="nav-group-label">' + g.group + '</div>';
    g.items.forEach(function (it) {
      html += '<a href="' + it.href + '" class="nav-item ' + (sbIsCurrent(it.href) ? 'active' : '') + '"><span class="icon">' + it.icon + '</span>' + it.label + '</a>';
    });
    html += '</div>';
  });
  document.getElementById('sidebar').innerHTML = html;
  sbLoadLogo();
  mountMobileMenu();
  if (!window.__sbHash) { window.__sbHash = true; window.addEventListener('hashchange', sbMarkCurrent); }
}

async function renderSidebar(activePage) {
  if (sbIsGrow()) { renderGrowSidebar(activePage); return; }
  // ── PAGE GUARD (Staff Logins feature) ──
  // If a staff member opens a page they don't have permission for
  // (even by typing the URL directly), send them back to Dashboard.
  if (typeof hasModuleAccess === 'function' && !hasModuleAccess(activePage)) {
    window.location.href = 'dashboard.html';
    return;
  }

  // Menu grouped the way the school office works through a day.
  // Only the menu is arranged here: every item keeps its module id, so each
  // staff login's permissions work exactly as before.
  const nav = [
    { group: 'Home', items: [
      { id: 'dashboard', icon: '🏠', label: 'Dashboard', href: 'dashboard.html' },
    ]},
    { group: 'Students', items: [
      { id: 'enquiry', icon: '📞', label: 'Admission Enquiries', href: 'enquiries.html' },
      { id: 'admission', icon: '📝', label: 'Admission', href: 'admission.html' },
      { id: 'student-att', icon: '✅', label: 'Student Attendance', href: 'student-attendance.html' },
      { id: 'icard', icon: '🪪', label: 'I-Card', href: 'icard.html' },
      { id: 'certificates', icon: '📜', label: 'Certificates', href: 'certificates.html' },
    ]},
    { group: 'Academics', items: [
      { id: 'exam', icon: '📄', label: 'Exams & Marks', href: 'exam.html' },
      { id: 'icard', icon: '🗓', label: 'Timetable', href: 'icard.html#timetable' },
      { id: 'defaulters', icon: '📋', label: 'HW, Test & Discipline', href: 'defaulters.html' },
      { id: 'library', icon: '📚', label: 'Library', href: 'library.html' },
    ]},
    { group: 'Fees & Accounts', items: [
      { id: 'fee', icon: '💰', label: 'Fee Management', href: 'fee.html' },
      { id: 'billing', icon: '🧾', label: 'Billing & Accounts', href: 'billing.html' },
      { id: 'store', icon: '🏪', label: 'Store & Stock', href: 'store.html' },
    ]},
    { group: 'Staff', items: [
      { id: 'face', icon: '🧑‍🏫', label: 'Staff Attendance', href: 'face-attendance.html' },
      { id: 'hrm', icon: '👥', label: 'HRM & Salary', href: 'hrm.html' },
    ]},
    { group: 'Parents', items: [
      { id: 'communication', icon: '📣', label: 'Parent Communication', href: 'communication.html' },
      { id: 'communication', icon: '📸', label: 'School Gallery', href: 'gallery.html' },
      { id: 'voice', icon: '🎙', label: 'Voice Messages', href: 'voice-notes.html' },
      { id: 'communication', icon: '🎯', label: 'Foundation Questions', href: 'foundation-questions.html' },
      { id: 'communication', icon: '🔒', label: 'Parent PINs', href: 'parent-pins.html' },
      { id: 'communication', icon: '👀', label: 'Parent App Use', href: 'app-use.html' },
    ]},
    { group: 'Office', items: [
      { id: 'frontoffice', icon: '🏢', label: 'Front Office', href: 'frontoffice.html' },
      { id: 'transport', icon: '🚌', label: 'Transport & GPS', href: 'transport.html' },
      { id: 'admission', icon: '🏛', label: 'Government Reports', href: 'gov-reports.html' },
    ]},
  ];

  // Nov 2026: Year-end Promotion — owner login only (it moves every child to the next class)
  if (typeof USER_ROLE === 'undefined' || USER_ROLE !== 'staff') {
    nav.find(g => g.group === 'Students').items.push({ id: 'admission', icon: '🎓', label: 'Year-end Promotion', href: 'promotion.html' });
  }

  // Feature-flagged: 5-Year Scheme only shows for schools with has_scheme = true
  try {
    const { data } = await supabase.from('schools').select('has_scheme').eq('school_id', SCHOOL_ID).single();
    if (data && data.has_scheme) {
      nav.find(g => g.group === 'Fees & Accounts').items.push({ id:'scheme', icon:'🎓', label:'5-Year Scheme', href:'scheme.html' });
    }
  } catch(e) { /* fails silently — menu just won't show if flag can't be checked */ }

  // Feature-flagged: Social Media Posts only shows for schools with has_social = true
  // (switched on per school by the super admin in Supabase, like 5-Year Scheme)
  try {
    const { data } = await supabase.from('schools').select('has_social').eq('school_id', SCHOOL_ID).single();
    if (data && data.has_social) {
      // Dec 2026: Social Media Posts, School Website and Admission Enquiries now live in DigiSmart Grow
      // (grow.digismartschool.com) — the ERP shows one link that opens Grow already signed in.
      const st = nav.find(g => g.group === 'Students');
      st.items = st.items.filter(it => it.href !== 'enquiries.html');
      nav.find(g => g.group === 'Home').items.push({ id:'social', icon:'✦', label:'DigiSmart Grow ↗', href: sbGrowLink(), ext: true });
      // An old bookmark to a page that moved → open it in Grow
      const here = (location.pathname.split('/').pop() || '').toLowerCase();
      if (['social-posts.html', 'school-website.html', 'enquiries.html', 'grow-home.html', 'grow-followup.html', 'grow-students.html', 'grow-reviews.html', 'grow-referrals.html', 'grow-print.html', 'grow-careers.html', 'grow-ads.html'].indexOf(here) !== -1) {
        window.location.replace(sbGrowLink(here + (location.hash || '')));
        return;
      }
      if (typeof hasModuleAccess === 'function' && !hasModuleAccess('social') && hasModuleAccess('enquiry')) {
        nav.find(g => g.group === 'Home').items.push({ id:'enquiry', icon:'✦', label:'Enquiries (Grow) ↗', href: sbGrowLink(), ext: true });
      }
    }
  } catch(e) { /* fails silently — menu just won't show if flag can't be checked */ }

  // Feature-flagged: TN Term Card only shows for schools with has_tn_card = true
  // (switched on per school by the super admin in Supabase, like 5-Year Scheme)
  try {
    const { data } = await supabase.from('schools').select('has_tn_card').eq('school_id', SCHOOL_ID).single();
    if (data && data.has_tn_card) {
      const ac = nav.find(g => g.group === 'Academics');
      const at = ac.items.findIndex(it => it.href === 'exam.html');
      ac.items.splice(at + 1, 0, { id: 'exam', icon: '📝', label: 'TN Term Card', href: 'tn-term-card.html' });
    }
  } catch(e) { /* fails silently — menu just won't show if flag can't be checked */ }

  // Staff with "Enter marks only" see Exams & Marks, not the TN Term Card
  if (typeof moduleLevel === 'function' && moduleLevel('exam') === 'marks') {
    const ac = nav.find(g => g.group === 'Academics');
    if (ac) ac.items = ac.items.filter(it => it.href !== 'tn-term-card.html');
  }

  // ── Owner-only: Staff Logins management page ──
  if (typeof USER_ROLE === 'undefined' || USER_ROLE !== 'staff') {
    nav.push({ group: 'Settings', items: [
      { id: 'staff-logins', icon: '🔐', label: 'Staff Logins', href: 'staff-logins.html' },
    ]});
  }

  // ── Filter menu by permissions (owner sees everything, staff sees ticked modules) ──
  const visibleNav = nav
    .map(group => ({
      group: group.group,
      items: group.items.filter(item => typeof hasModuleAccess !== 'function' || hasModuleAccess(item.id))
    }))
    .filter(group => group.items.length > 0);

  let html = `
    <div class="sidebar-brand">
      <div class="brand-logo" id="brand-logo">${sbEsc(sbInitials(sbSchoolName()))}</div>
      <div class="brand-text">
        <div class="name" style="line-height:1.3">${sbEsc(sbSchoolName())}</div>
        <div class="tagline">${sbEsc(sbTagline())}</div>
      </div>
    </div>
    <div style="margin:0 14px 12px">
      <a href="javascript:void(0)" onclick="erpLogout()" style="display:flex;align-items:center;justify-content:center;gap:6px;padding:7px 10px;border:1px solid rgba(255,255,255,.2);border-radius:8px;color:#E8C99A;font-size:12px;font-weight:600;text-decoration:none">
        🚪 Logout
      </a>
    </div>
  `;

  // Small badge showing who is logged in (staff only)
  if (typeof USER_ROLE !== 'undefined' && USER_ROLE === 'staff' && typeof STAFF_NAME !== 'undefined' && STAFF_NAME) {
    html += `<div style="margin:0 14px 10px;padding:8px 10px;background:rgba(255,255,255,.08);border-radius:8px;font-size:11px;color:#E8C99A">
      👤 ${STAFF_NAME} <span style="opacity:.7">· Staff</span>
    </div>`;
  }

  visibleNav.forEach(group => {
    html += `<div class="nav-group"><div class="nav-group-label">${group.group}</div>`;
    group.items.forEach(item => {
      const isActive = !item.ext && sbIsCurrent(item.href);
      html += `<a href="${sbEsc(item.href)}" class="nav-item ${isActive ? 'active' : ''}"${item.ext ? ' target="_blank" rel="noopener"' : ''}>
        <span class="icon">${item.icon}</span>${item.label}
      </a>`;
    });
    html += `</div>`;
  });

  document.getElementById('sidebar').innerHTML = html;
  sbLoadLogo();

  // Build the mobile menu button + overlay (phones only)
  mountMobileMenu();
}

// ══ MOBILE MENU ══
// On phones the sidebar slides off screen. This adds the ☰ button
// to the top bar and a dark overlay behind the open menu, then
// wires up open / close. On desktop both stay hidden by CSS,
// so nothing about the laptop view changes.
function mountMobileMenu() {
  var sidebar = document.getElementById('sidebar');
  if (!sidebar) return;

  // 1. Dark overlay behind the drawer (create once)
  var overlay = document.getElementById('sidebar-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'sidebar-overlay';
    overlay.className = 'sidebar-overlay';
    document.body.appendChild(overlay);
    overlay.addEventListener('click', closeSidebar);
  }

  // 2. The ☰ button, placed at the start of the top bar (create once)
  var bar = document.querySelector('.topbar-left');
  if (bar && !document.getElementById('mobile-menu-btn')) {
    var btn = document.createElement('button');
    btn.id = 'mobile-menu-btn';
    btn.className = 'mobile-menu-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open menu');
    btn.innerHTML = '\u2630';
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleSidebar();
    });
    bar.insertBefore(btn, bar.firstChild);
  }

  // 3. Tapping any menu link closes the drawer before navigating
  sidebar.addEventListener('click', function (e) {
    if (e.target.closest('.nav-item')) closeSidebar();
  });
}

function openSidebar() {
  var s = document.getElementById('sidebar');
  var o = document.getElementById('sidebar-overlay');
  if (s) s.classList.add('open');
  if (o) o.classList.add('show');
  document.body.style.overflow = 'hidden';
}

function closeSidebar() {
  var s = document.getElementById('sidebar');
  var o = document.getElementById('sidebar-overlay');
  if (s) s.classList.remove('open');
  if (o) o.classList.remove('show');
  document.body.style.overflow = '';
}

function toggleSidebar() {
  var s = document.getElementById('sidebar');
  if (s && s.classList.contains('open')) closeSidebar();
  else openSidebar();
}

// Back button on Android should close the menu, not leave the page
window.addEventListener('resize', function () {
  if (window.innerWidth > 768) closeSidebar();
});

// ── Logout: clears the session and returns to the login page ──
async function erpLogout() {
  try {
    if (typeof supabase !== 'undefined' && supabase.auth) {
      await supabase.auth.signOut();
    }
  } catch (e) { /* ignore — clearing session below is what matters */ }
  var grow = sbIsGrow();
  sessionStorage.clear();
  window.location.href = grow ? '../grow.html' : '../index.html';
}
