// DigiSmart Grow — parent referral links (Dec 2026). Files starting with "_" are not public endpoints.
// A family's link: erp.digismartschool.com/enquiry.html?s=<school>&src=referral&r=<code>
const crypto = require('crypto');
const ERP = 'https://erp.digismartschool.com';
function key() { return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
// The same family always gets the same code (school + mobile), so links never change
function codeFor(sid, mobile) {
  const h = crypto.createHmac('sha256', key()).update('ref:' + sid + ':' + mobile).digest();
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let c = 'r'; for (let i = 0; i < 7; i++) c += abc[h[i] % abc.length];
  return c;
}
function isCode(c) { return /^r[a-z2-9]{7}$/.test(String(c || '')); }
function link(sid, code) { return ERP + '/enquiry.html?s=' + encodeURIComponent(sid) + '&src=referral&r=' + code; }
// Make sure the family has a saved code (inserted once, never changed); returns it
async function ensure(_sb, sid, mobile, name, child) {
  const code = codeFor(sid, mobile);
  const r = await fetch('https://nkfxrbumhjztmdyepygt.supabase.co/rest/v1/referral_codes?on_conflict=code', {
    method: 'POST',
    headers: { apikey: key(), Authorization: 'Bearer ' + key(), 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify({ code, school_id: sid, mobile, name: name || null, child: child || null })
  });
  if (!r.ok) {
    const t = await r.text();
    if (/referral_codes/.test(t) && /does not exist|schema cache|not find/i.test(t)) throw new Error('Referrals are not set up yet. Please run step-grow-referrals.sql in Supabase once.');
    if (!/duplicate|23505/.test(t)) throw new Error('Could not make the referral link.');
  }
  return code;
}
function shareText(school, linkUrl, tamil) {
  const en = 'We are happy with ' + school + '. If you are looking for a good school for your child, have a look — admissions are open: ' + linkUrl;
  return tamil ? en + '\n\n' + 'எங்களுக்கு ' + school + ' மிகவும் பிடித்திருக்கிறது. உங்கள் குழந்தைக்கு நல்ல பள்ளியைத் தேடுகிறீர்கள் என்றால், இதைப் பாருங்கள் — சேர்க்கை நடைபெறுகிறது: ' + linkUrl : en;
}
module.exports = { codeFor, isCode, link, ensure, shareText };
