// DigiSmart Grow — enquiry follow-up messages + school visit times (Dec 2026)
// Shared by api/grow-followup.js, api/enquiry-data.js (visit link after the form) and api/grow.js (Marketing desk).
// Files starting with "_" are not public API endpoints on Vercel.

const crypto = require('crypto');
const ERP = 'https://erp.digismartschool.com';

function key() { return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }

// ── A parent's own visit link: the enquiry id + a short signature (no login needed) ──
function visitToken(id) { return String(id) + '.' + crypto.createHmac('sha256', key()).update('visit:' + id).digest('hex').slice(0, 16); }
function readVisitToken(t) {
  const m = String(t || '').match(/^([a-zA-Z0-9-]{1,64})\.([a-f0-9]{16})$/);
  if (!m) return null;
  return crypto.timingSafeEqual(Buffer.from(visitToken(m[1]).split('.')[1]), Buffer.from(m[2])) ? m[1] : null;
}
function visitLink(sid, id) { return ERP + '/visit.html?s=' + encodeURIComponent(sid) + (id ? '&e=' + encodeURIComponent(visitToken(id)) : ''); }

// ── India time helpers ──
function istNow() { return new Date(Date.now() + 330 * 60000); }
function istDay(add) { return new Date(Date.now() + 330 * 60000 + (add || 0) * 86400000).toISOString().slice(0, 10); }
function istOf(iso) { return new Date(Date.parse(iso) + 330 * 60000).toISOString(); }          // 'YYYY-MM-DDTHH:MM…' in India time
function utcFromIst(local) { return new Date(local + ':00+05:30').toISOString(); }             // '2026-12-06T10:30' → UTC ISO
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_TA = ['ஞாயிறு', 'திங்கள்', 'செவ்வாய்', 'புதன்', 'வியாழன்', 'வெள்ளி', 'சனி'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MON_TA = ['ஜன.', 'பிப்.', 'மார்.', 'ஏப்.', 'மே', 'ஜூன்', 'ஜூலை', 'ஆக.', 'செப்.', 'அக்.', 'நவ.', 'டிச.'];
function niceVisit(iso) {
  const l = istOf(iso), d = new Date(l.slice(0, 10) + 'T00:00:00Z'), h = +l.slice(11, 13), mi = l.slice(14, 16);
  return DAYS[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ', ' + ((h % 12) || 12) + ':' + mi + ' ' + (h < 12 ? 'AM' : 'PM');
}
function niceVisitTa(iso) {
  const l = istOf(iso), d = new Date(l.slice(0, 10) + 'T00:00:00Z'), h = +l.slice(11, 13), mi = l.slice(14, 16);
  const part = h < 12 ? 'காலை' : h < 16 ? 'மதியம்' : 'மாலை';
  return DAYS_TA[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + MON_TA[d.getUTCMonth()] + ', ' + part + ' ' + ((h % 12) || 12) + ':' + mi;
}

// ── Visit times ──
const VISIT_DEFAULT = { on: false, days: [1, 2, 3, 4, 5, 6], from: '10:00', to: '12:00', step: 30, per_slot: 3, ahead: 14, closed: [] };
function cleanVisit(v) {
  v = v && typeof v === 'object' ? v : {};
  const t = x => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(x || '')) ? String(x) : null;
  const o = {
    on: v.on === true,
    days: (Array.isArray(v.days) ? v.days : VISIT_DEFAULT.days).map(Number).filter(d => d >= 0 && d <= 6),
    from: t(v.from) || VISIT_DEFAULT.from, to: t(v.to) || VISIT_DEFAULT.to,
    step: [15, 20, 30, 45, 60].indexOf(+v.step) !== -1 ? +v.step : 30,
    per_slot: Math.min(20, Math.max(1, parseInt(v.per_slot, 10) || 3)),
    ahead: Math.min(60, Math.max(3, parseInt(v.ahead, 10) || 14)),
    closed: (Array.isArray(v.closed) ? v.closed : []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(String(d))).slice(0, 60)
  };
  if (o.to <= o.from) o.to = VISIT_DEFAULT.to > o.from ? VISIT_DEFAULT.to : o.from.replace(/^(\d\d)/, h => String(Math.min(23, +h + 2)).padStart(2, '0'));
  return o;
}
// Every free visit time from tomorrow to `ahead` days ahead (same day: from 2 hours later). booked = [visit_at ISO]
function slots(v, booked) {
  const count = {};
  (booked || []).forEach(b => { const k = istOf(b).slice(0, 16); count[k] = (count[k] || 0) + 1; });
  const out = [], now = istNow().toISOString().slice(0, 16), soonest = new Date(Date.now() + 330 * 60000 + 2 * 3600000).toISOString().slice(0, 16);
  for (let i = 0; i <= v.ahead; i++) {
    const day = istDay(i), dow = new Date(day + 'T00:00:00Z').getUTCDay();
    if (v.days.indexOf(dow) === -1 || v.closed.indexOf(day) !== -1) continue;
    const times = [];
    let [h, m] = v.from.split(':').map(Number);
    const [th, tm] = v.to.split(':').map(Number);
    while (h * 60 + m < th * 60 + tm) {
      const k = day + 'T' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
      if (k > now && k >= soonest) times.push({ at: k, free: Math.max(0, v.per_slot - (count[k] || 0)) });
      m += v.step; h += Math.floor(m / 60); m %= 60;
    }
    if (times.length) out.push({ day, label: DAYS[dow] + ', ' + new Date(day + 'T00:00:00Z').getUTCDate() + ' ' + MON[+day.slice(5, 7) - 1], times });
  }
  return out;
}
function isSlot(v, local, booked) {
  const s = slots(v, booked);
  for (const d of s) for (const t of d.times) if (t.at === local) return t.free > 0;
  return false;
}

// ── Messages (English + simple Tamil, written by hand) ──
const KINDS = {
  thanks:   { label: 'Thank you',            icon: '🙏' },
  invite:   { label: 'Visit invitation',     icon: '🏫' },
  reminder: { label: 'Visit reminder',       icon: '⏰' },
  after:    { label: 'After the visit',      icon: '🤝' },
  nudge:    { label: 'Gentle reminder',      icon: '👋' },
  welcome:  { label: 'Welcome',              icon: '🎉' }
};
const TEMPLATES = {
  thanks: { en: 'Dear {parent}, thank you for your interest in {school}. We will call you soon to tell you more about admission for {child}.',
            ta: 'வணக்கம் {parent_ta}, {school} மீது ஆர்வம் காட்டியதற்கு நன்றி. சேர்க்கை பற்றி விரைவில் உங்களை அழைக்கிறோம்.' },
  invite: { en: 'Dear {parent}, we would be happy to show you around {school}. Please choose a time that suits you for a school visit: {link}',
            ta: 'வணக்கம் {parent_ta}, எங்கள் பள்ளியை நேரில் வந்து பார்க்க உங்களை அன்புடன் அழைக்கிறோம். உங்களுக்கு வசதியான நேரத்தை இங்கே தேர்வு செய்யுங்கள்: {link}' },
  reminder: { en: 'Dear {parent}, a reminder of your visit to {school} tomorrow — {visit}. We look forward to meeting you. Directions: {map}',
              ta: 'வணக்கம் {parent_ta}, நாளை ({visit_ta}) {school} வருகைக்கான நினைவூட்டல். உங்களைச் சந்திக்க ஆவலுடன் காத்திருக்கிறோம்.' },
  after: { en: 'Dear {parent}, thank you for visiting {school}. If you have any questions about admission, fees or documents, please call us on {phone}. We would be glad to welcome {child} to our school.',
           ta: 'வணக்கம் {parent_ta}, {school} பள்ளிக்கு வருகை தந்ததற்கு நன்றி. சேர்க்கை, கட்டணம் அல்லது ஆவணங்கள் பற்றி ஏதேனும் சந்தேகம் இருந்தால் {phone} என்ற எண்ணில் அழையுங்கள்.' },
  nudge: { en: 'Dear {parent}, admissions are open at {school}. If you would like to see the school, you can choose a convenient visit time here: {link}',
           ta: 'வணக்கம் {parent_ta}, {school} சேர்க்கை நடைபெறுகிறது. பள்ளியைப் பார்வையிட விரும்பினால், வசதியான நேரத்தை இங்கே தேர்வு செய்யுங்கள்: {link}' },
  welcome: { en: 'Dear {parent}, welcome to the {school} family! We are happy that {child} is joining us. Our office will share the next steps with you.',
             ta: 'வணக்கம் {parent_ta}, {school} குடும்பத்திற்கு உங்களை அன்புடன் வரவேற்கிறோம்! உங்கள் குழந்தை எங்களுடன் சேர்வதில் மகிழ்ச்சி.' }
};
function cleanTemplates(t) {
  const out = {};
  t = t && typeof t === 'object' ? t : {};
  Object.keys(KINDS).forEach(k => {
    const x = t[k] || {};
    const en = String(x.en || '').trim().slice(0, 700), ta = String(x.ta || '').trim().slice(0, 900);
    if ((en && en !== TEMPLATES[k].en) || (ta && ta !== TEMPLATES[k].ta)) out[k] = { en: en || TEMPLATES[k].en, ta: ta || TEMPLATES[k].ta };
  });
  return out;
}
function fill(tpl, f) { return String(tpl).replace(/\{(\w+)\}/g, (m, k) => (f[k] != null && f[k] !== '' ? f[k] : '')).replace(/[ \t]+([.,])/g, '$1').replace(/ {2,}/g, ' ').trim(); }
function message(kind, e, ctx) {
  const t = Object.assign({}, TEMPLATES[kind] || {}, (ctx.templates || {})[kind] || {});
  const f = {
    parent: e.parent_name || 'Parent', parent_ta: e.parent_name || '',
    child: e.child_name || 'your child', class: e.class_wanted || '',
    school: ctx.school || 'our school', phone: ctx.phone || '', map: ctx.map || '',
    link: visitLink(ctx.sid, e.id),
    visit: e.visit_at ? niceVisit(e.visit_at) : '', visit_ta: e.visit_at ? niceVisitTa(e.visit_at) : ''
  };
  let en = fill(t.en, f);
  if (!f.map) en = en.replace(/\s*Directions:\s*$/, '');
  if (!f.phone) en = en.replace(/,? please call us on\s*\./, ', please call the school office.');
  let text = en;
  if (ctx.tamil && t.ta) {
    let ta = fill(t.ta, f).replace(/^வணக்கம் ,/, 'வணக்கம்,');
    if (!f.phone) ta = ta.replace(/\s*என்ற எண்ணில் அழையுங்கள்\./, ' பள்ளி அலுவலகத்தை அழையுங்கள்.');
    text = en + '\n\n' + ta;
  }
  return text;
}
function waLink(mobile, text) {
  const d = String(mobile || '').replace(/\D/g, '');
  return d ? 'https://wa.me/' + (d.length === 10 ? '91' + d : d) + '?text=' + encodeURIComponent(text) : '';
}

// ── Who needs which message today (most useful first) ──
function sentAt(e, k, v) {
  const list = Array.isArray(e.msgs) ? e.msgs : [];
  const hit = list.filter(m => m && m.k === k && (v === undefined || m.v === v));
  return hit.length ? hit[hit.length - 1].at : null;
}
function lastSent(e) {
  const list = Array.isArray(e.msgs) ? e.msgs : [];
  return list.length ? list.map(m => m.at).sort().pop() : null;
}
const DAY = 86400000;
function suggestions(rows) {
  const now = Date.now(), tomorrow = istDay(1), out = [];
  for (const e of rows || []) {
    if (!e.mobile) continue;
    const open = ['new', 'called'].indexOf(e.stage) !== -1;
    const age = now - Date.parse(e.created_at || 0);
    const booked = e.visit_status === 'booked' && e.visit_at;
    let k = null, why = '';
    if (booked && istOf(e.visit_at).slice(0, 10) === tomorrow && !sentAt(e, 'reminder', e.visit_at)) { k = 'reminder'; why = 'Visit tomorrow, ' + niceVisit(e.visit_at).replace(/^\w+, /, ''); }
    else if (e.stage === 'admitted' && !sentAt(e, 'welcome') && now - Date.parse(e.updated_at || e.created_at || 0) < 30 * DAY) { k = 'welcome'; why = 'Admitted'; }
    else if (e.visit_status === 'visited' && !sentAt(e, 'after') && ['lost', 'admitted'].indexOf(e.stage) === -1) { k = 'after'; why = 'Visited the school'; }
    else if (open && !booked && !lastSent(e) && age < 14 * DAY) { k = 'thanks'; why = 'New enquiry'; }
    else if (open && !booked && !sentAt(e, 'invite') && e.visit_status !== 'visited' && age < 45 * DAY
      && (sentAt(e, 'thanks') ? now - Date.parse(sentAt(e, 'thanks')) >= 0.5 * DAY : true)) { k = 'invite'; why = 'No visit booked yet'; }
    else if (open && !booked && e.visit_status !== 'visited' && age < 60 * DAY && lastSent(e) && now - Date.parse(lastSent(e)) >= 3 * DAY
      && (Array.isArray(e.msgs) ? e.msgs.filter(m => m.k === 'nudge').length : 0) < 2) { k = 'nudge'; why = 'No reply for 3 days'; }
    if (k) out.push({ id: e.id, kind: k, why, parent: e.parent_name || '', child: e.child_name || '', class: e.class_wanted || '', mobile: e.mobile, source: e.source || '' });
  }
  const order = { reminder: 0, thanks: 1, welcome: 2, after: 3, invite: 4, nudge: 5 };
  return out.sort((a, b) => order[a.kind] - order[b.kind]);
}

module.exports = { visitToken, readVisitToken, visitLink, istDay, istOf, utcFromIst, niceVisit, niceVisitTa,
  VISIT_DEFAULT, cleanVisit, slots, isSlot, KINDS, TEMPLATES, cleanTemplates, message, waLink, suggestions, sentAt };
