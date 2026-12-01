// DigiSmart Grow — Enquiry follow-up + school visit booking (Dec 2026)
//
// PARENTS (no login) — visit.html
//   POST { action: 'slots', school, e? }                    → { ok, school:{name,logo,phone,address,map}, on, days:[{day,label,times:[{at,free}]}], me? }
//   POST { action: 'book', school, at, e?, entry?, src?, website }  → { ok, visit, label }
//        e = the parent's own visit link (from the enquiry form or a message). Without it, entry = { parent_name, mobile, child_name, class_wanted }.
//        'website' is a hidden trap field for robots.
//
// SCHOOL (signed login: owner, or staff with Admission Enquiries)
//   POST { token, action: 'get' }                           → { ok, settings, templates, defaults, kinds, tamil, todo, visits, check, school }
//   POST { token, action: 'message', id, kind }             → { ok, text, wa }
//   POST { token, action: 'sent', id, kind }                → { ok }
//   POST { token, action: 'book', id, at }                  → { ok }     (office books any time, 'YYYY-MM-DDTHH:MM' India time)
//   POST { token, action: 'visit_mark', id, status }        → { ok }     (visited · no_show · cancelled)
//   POST { token, action: 'settings_save', visit, templates } → { ok }   (owner / principal only)

const crypto = require('crypto');
const F = require('./_followup');
const SUPABASE_URL = 'https://nkfxrbumhjztmdyepygt.supabase.co';
const T = 'admission_enquiries';
const PUBLIC_DAILY_CAP = 100;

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
function mayUse(s) {
  if (!s || s.role === 'parent') return false;
  if (s.role !== 'staff') return true;
  return (Array.isArray(s.mods) ? s.mods : []).some(m => String(m).split(':')[0] === 'enquiry');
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
    if (/grow_settings|visit_at|visit_status|msgs/.test(msg) && /does not exist|schema cache|not find|column/i.test(msg))
      throw new Error('Follow-up and visits are not set up yet. Please run step-grow-followup.sql in Supabase once.');
    throw new Error(msg);
  }
  return data;
}
const enc = encodeURIComponent;
function str(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); }
function isId(v) { return /^[a-zA-Z0-9-]{1,64}$/.test(String(v || '')); }
function isSchoolId(v) { return /^[a-zA-Z0-9_-]{2,64}$/.test(String(v || '')); }
function isLocal(v) { return /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '')); }
function cleanMobile(v) {
  let d = String(v == null ? '' : v).replace(/\D/g, '');
  if (d.length > 10 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : '';
}

async function findSchool(code) {
  if (!isSchoolId(code)) return null;
  let rows = (await sb('GET', 'schools?school_id=eq.' + enc(code) + '&select=*&limit=1').catch(() => [])) || [];
  if (!rows.length) rows = (await sb('GET', 'schools?school_code=eq.' + enc(code) + '&select=*&limit=1').catch(() => [])) || [];
  return rows[0] || null;
}
async function settingsOf(sid) {
  const r = ((await sb('GET', 'grow_settings?school_id=eq.' + enc(sid) + '&select=visit,templates&limit=1')) || [])[0] || {};
  return { visit: F.cleanVisit(r.visit || F.VISIT_DEFAULT), templates: F.cleanTemplates(r.templates) };
}
// The school's address, phone and map link — from its website settings when it has one
async function placeOf(sid, school) {
  const s = ((await sb('GET', 'school_sites?school_id=eq.' + enc(sid) + '&select=address,phone,map_url&limit=1').catch(() => [])) || [])[0] || {};
  const address = str(s.address, 300) || [school.city, school.district].filter(Boolean).join(', ');
  const map = /^https:\/\/[^\s"'<>]+$/.test(s.map_url || '') ? s.map_url
    : address ? 'https://www.google.com/maps/search/?api=1&query=' + enc((school.name || '') + ', ' + address) : '';
  return { address, phone: str(s.phone || school.phone, 20), map };
}
async function bookedTimes(sid, v) {
  const from = new Date().toISOString(), to = new Date(Date.now() + (v.ahead + 1) * 86400000).toISOString();
  const rows = (await sb('GET', T + '?school_id=eq.' + enc(sid) + '&visit_status=eq.booked&visit_at=gte.' + enc(from) + '&visit_at=lt.' + enc(to) + '&select=visit_at&limit=2000')) || [];
  return rows.map(r => r.visit_at);
}
async function logo(sid) {
  try { const u = (((await sb('GET', 'icard_settings?school_id=eq.' + enc(sid) + '&select=logo_url&limit=1')) || [])[0] || {}).logo_url; return /^https:\/\/[^\s"'<>]+$/.test(u || '') ? u : ''; } catch (e) { return ''; }
}
function hist(old, by, note, stage) {
  const h = Array.isArray(old.history) ? old.history.slice(-49) : [];
  h.push({ at: new Date().toISOString(), by, stage: stage || old.stage, note });
  return h;
}
// New booking → Owner App row + phone alert for owner and principal
async function tellBooking(sid, e, iso) {
  try {
    const P = require('./_push');
    const title = '🏫 New school visit booked';
    const body = [e.parent_name || 'A parent', e.child_name ? 'for ' + e.child_name + (e.class_wanted ? ' (' + e.class_wanted + ')' : '') : ''].filter(Boolean).join(' ') + ' · ' + F.niceVisit(iso);
    const ins = await sb('POST', 'owner_alerts?on_conflict=school_id,kind,alert_date', [{ school_id: sid, kind: 'visit:' + e.id + ':' + iso.slice(0, 16), alert_date: F.istDay(0), title, body, data: { url: 'https://grow.digismartschool.com/pages/grow-followup.html#visits' } }],
      { Prefer: 'return=representation,resolution=ignore-duplicates' }).catch(() => []);
    if (!Array.isArray(ins) || !ins.length || !P.pushReady()) return;
    const subs = [].concat(await P.ownerSubs(sid, 'owner').catch(() => []) || [], await P.ownerSubs(sid, 'principal').catch(() => []) || []);
    if (subs.length) await P.sendToSubs(subs, () => ({ title, body, tag: 'visit-' + e.id, url: 'https://grow.digismartschool.com/pages/grow-followup.html#visits' }), false).catch(() => null);
  } catch (err) {}
}

module.exports = async (req, res) => {
  if (!getServiceKey()) return res.status(500).json({ ok: false, error: 'Server key not configured.' });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); }
  catch (e) { return res.status(400).json({ ok: false, error: 'Invalid request.' }); }
  const action = String(body.action || '');

  try {
    // ════════ PARENTS: the visit booking page ════════
    if (action === 'slots' || (action === 'book' && !body.token)) {
      const school = await findSchool(body.school);
      if (!school || school.has_social !== true) return res.status(404).json({ ok: false, error: 'School not found.' });
      const sid = school.school_id;
      const st = await settingsOf(sid);
      const eid = body.e ? F.readVisitToken(body.e) : null;
      if (body.e && !eid) return res.status(400).json({ ok: false, error: 'This visit link is not complete. Please ask the school for a new link.' });
      let me = null;
      if (eid) me = ((await sb('GET', T + '?id=eq.' + enc(eid) + '&school_id=eq.' + enc(sid) + '&select=id,parent_name,child_name,class_wanted,mobile,stage,visit_at,visit_status,history&limit=1')) || [])[0] || null;
      if (eid && !me) return res.status(404).json({ ok: false, error: 'This visit link has expired. Please call the school.' });

      if (action === 'slots') {
        const place = await placeOf(sid, school);
        return res.status(200).json({ ok: true, on: st.visit.on,
          school: { name: str(school.name, 120), logo: await logo(sid), phone: place.phone, address: place.address, map: place.map },
          days: st.visit.on ? F.slots(st.visit, await bookedTimes(sid, st.visit)) : [],
          me: me ? { parent: me.parent_name || '', child: me.child_name || '', visit: me.visit_status === 'booked' && me.visit_at && Date.parse(me.visit_at) > Date.now() ? F.niceVisit(me.visit_at) : '' } : null });
      }

      // book (parent)
      if (str(body.website, 50)) return res.status(200).json({ ok: true });
      if (!st.visit.on) return res.status(400).json({ ok: false, error: 'Online visit booking is not open. Please call the school.' });
      const at = String(body.at || '');
      if (!isLocal(at) || !F.isSlot(st.visit, at, await bookedTimes(sid, st.visit))) return res.status(409).json({ ok: false, error: 'Sorry, that time was just taken. Please choose another time.' });
      const iso = F.utcFromIst(at);
      const today = F.istDay(0);
      const todays = (await sb('GET', T + '?school_id=eq.' + enc(sid) + '&visit_status=eq.booked&updated_at=gte.' + enc(today + 'T00:00:00+05:30') + '&select=id&limit=' + PUBLIC_DAILY_CAP)) || [];
      if (todays.length >= PUBLIC_DAILY_CAP) return res.status(429).json({ ok: false, error: 'Too many bookings today. Please call the school.' });

      if (!me) {   // from the website button: a new family, or one the school already knows by mobile
        const x = body.entry || {};
        const mobile = cleanMobile(x.mobile), parent = str(x.parent_name, 120);
        if (!mobile) return res.status(400).json({ ok: false, error: 'Please enter a correct 10-digit mobile number.' });
        if (!parent) return res.status(400).json({ ok: false, error: 'Please enter your name.' });
        me = ((await sb('GET', T + '?school_id=eq.' + enc(sid) + '&mobile=eq.' + mobile + '&stage=not.in.(admitted,lost)&select=id,parent_name,child_name,class_wanted,mobile,stage,visit_at,visit_status,history&order=created_at.desc&limit=1')) || [])[0] || null;
        if (!me) {
          const src = ['website', 'facebook', 'instagram', 'google', 'whatsapp', 'walk_in', 'referral', 'other'].indexOf(String(body.src)) !== -1 ? String(body.src) : 'website';
          me = ((await sb('POST', T, { school_id: sid, parent_name: parent, mobile, child_name: str(x.child_name, 120), class_wanted: str(x.class_wanted, 30),
            source: src, stage: 'new', next_call: today, created_by: 'Visit booking',
            history: [{ at: new Date().toISOString(), by: 'Parent', stage: 'new', note: 'Booked a school visit online' }] })) || [])[0];
          if (!me) throw new Error('Could not save. Please try again.');
        }
      }
      await sb('PATCH', T + '?id=eq.' + enc(me.id) + '&school_id=eq.' + enc(sid), {
        visit_at: iso, visit_status: 'booked', next_call: at.slice(0, 10), updated_at: new Date().toISOString(),
        history: hist(me, 'Parent', 'Booked a school visit: ' + F.niceVisit(iso)) });
      await tellBooking(sid, me, iso);
      return res.status(200).json({ ok: true, visit: iso, label: F.niceVisit(iso) });
    }

    // ════════ SCHOOL ════════
    const session = verifySessionToken(body.token);
    if (!session) return res.status(401).json({ ok: false, error: 'Session expired. Please log in again.' });
    if (!mayUse(session)) return res.status(403).json({ ok: false, error: 'You do not have permission for Admission Enquiries.' });
    const sid = String(session.sid || '');
    if (!isSchoolId(sid)) return res.status(401).json({ ok: false, error: 'Invalid session.' });
    const school = ((await sb('GET', 'schools?school_id=eq.' + enc(sid) + '&select=*&limit=1')) || [])[0];
    if (!school || school.has_social !== true) return res.status(403).json({ ok: false, error: 'DigiSmart Grow is not switched on for this school.' });
    const by = str(body.by, 60) || (session.role === 'staff' ? 'Staff' : 'Office');
    const st = await settingsOf(sid);
    const ctx = Object.assign({ sid, school: str(school.name, 120), tamil: school.has_tamil_msgs === true, templates: st.templates }, await placeOf(sid, school));
    const one = async id => {
      if (!isId(id)) throw Object.assign(new Error('Invalid enquiry.'), { code: 400 });
      const r = ((await sb('GET', T + '?id=eq.' + enc(id) + '&school_id=eq.' + enc(sid) + '&select=*&limit=1')) || [])[0];
      if (!r) throw Object.assign(new Error('Enquiry not found.'), { code: 404 });
      return r;
    };

    if (action === 'get') {
      const since = new Date(Date.now() - 120 * 86400000).toISOString();
      const rows = (await sb('GET', T + '?school_id=eq.' + enc(sid) + '&or=(' + enc('created_at.gte."' + since + '",visit_status.eq.booked,updated_at.gte."' + since + '"') + ')'
        + '&select=id,parent_name,child_name,class_wanted,mobile,stage,source,created_at,updated_at,visit_at,visit_status,msgs&order=created_at.desc&limit=3000')) || [];
      const today = F.istDay(0), now = Date.now();
      const pick = e => ({ id: e.id, parent: e.parent_name || '', child: e.child_name || '', class: e.class_wanted || '', mobile: e.mobile || '', stage: e.stage, visit_at: e.visit_at, label: e.visit_at ? F.niceVisit(e.visit_at) : '' });
      const booked = rows.filter(e => e.visit_status === 'booked' && e.visit_at);
      return res.status(200).json({ ok: true, school: ctx.school, tamil: ctx.tamil, can_settings: session.role !== 'staff',
        settings: st.visit, templates: st.templates, defaults: F.TEMPLATES, kinds: F.KINDS,
        visit_link: F.visitLink(sid, null),
        todo: F.suggestions(rows),
        visits: booked.filter(e => Date.parse(e.visit_at) >= now - 3600000).sort((a, b) => Date.parse(a.visit_at) - Date.parse(b.visit_at)).map(e => Object.assign(pick(e), { today: F.istOf(e.visit_at).slice(0, 10) === today })),
        check: booked.filter(e => Date.parse(e.visit_at) < now - 3600000).sort((a, b) => Date.parse(b.visit_at) - Date.parse(a.visit_at)).map(pick),
        enquiries: rows.filter(e => ['admitted', 'lost'].indexOf(e.stage) === -1).slice(0, 800).map(pick) });
    }

    if (action === 'message') {
      const kind = String(body.kind || '');
      if (!F.KINDS[kind]) return res.status(400).json({ ok: false, error: 'Unknown message.' });
      const e = await one(body.id);
      const text = F.message(kind, e, ctx);
      return res.status(200).json({ ok: true, text, wa: F.waLink(e.mobile, text) });
    }

    if (action === 'sent') {
      const kind = String(body.kind || '');
      if (!F.KINDS[kind]) return res.status(400).json({ ok: false, error: 'Unknown message.' });
      const e = await one(body.id);
      const msgs = (Array.isArray(e.msgs) ? e.msgs : []).slice(-29);
      msgs.push({ k: kind, at: new Date().toISOString(), v: kind === 'reminder' ? e.visit_at : undefined });
      const patch = { msgs, history: hist(e, by, 'WhatsApp: ' + F.KINDS[kind].label + ' sent'), updated_at: new Date().toISOString() };
      if (e.stage === 'new' && (kind === 'thanks' || kind === 'invite')) { patch.stage = 'called'; patch.history = hist(e, by, 'WhatsApp: ' + F.KINDS[kind].label + ' sent', 'called'); }
      await sb('PATCH', T + '?id=eq.' + enc(e.id) + '&school_id=eq.' + enc(sid), patch);
      return res.status(200).json({ ok: true });
    }

    if (action === 'book') {
      const e = await one(body.id);
      const at = String(body.at || '');
      if (!isLocal(at)) return res.status(400).json({ ok: false, error: 'Please choose the visit date and time.' });
      const iso = F.utcFromIst(at);
      if (Date.parse(iso) < Date.now() - 3600000 || Date.parse(iso) > Date.now() + 90 * 86400000) return res.status(400).json({ ok: false, error: 'Please choose a time in the next 3 months.' });
      await sb('PATCH', T + '?id=eq.' + enc(e.id) + '&school_id=eq.' + enc(sid), { visit_at: iso, visit_status: 'booked', next_call: at.slice(0, 10), updated_at: new Date().toISOString(),
        history: hist(e, by, 'School visit booked: ' + F.niceVisit(iso)) });
      return res.status(200).json({ ok: true, label: F.niceVisit(iso) });
    }

    if (action === 'visit_mark') {
      const status = String(body.status || '');
      if (['visited', 'no_show', 'cancelled'].indexOf(status) === -1) return res.status(400).json({ ok: false, error: 'Unknown choice.' });
      const e = await one(body.id);
      const words = { visited: 'Came for the school visit', no_show: 'Did not come for the visit', cancelled: 'Visit cancelled' }[status];
      const stage = status === 'visited' && ['new', 'called'].indexOf(e.stage) !== -1 ? 'visited' : e.stage;
      const patch = { visit_status: status, updated_at: new Date().toISOString(), history: hist(e, by, words, stage) };
      if (stage !== e.stage) patch.stage = stage;
      if (status === 'visited') patch.next_call = F.istDay(2);              // a call two days after the visit
      if (status === 'no_show') patch.next_call = F.istDay(0);              // call today to fix a new time
      await sb('PATCH', T + '?id=eq.' + enc(e.id) + '&school_id=eq.' + enc(sid), patch);
      return res.status(200).json({ ok: true });
    }

    if (action === 'settings_save') {
      if (session.role === 'staff') return res.status(403).json({ ok: false, error: 'Only the owner / principal can change these settings.' });
      const patch = { school_id: sid, updated_at: new Date().toISOString() };
      if (body.visit) patch.visit = F.cleanVisit(body.visit);
      if (body.templates) patch.templates = F.cleanTemplates(body.templates);
      await sb('POST', 'grow_settings?on_conflict=school_id', patch, { Prefer: 'resolution=merge-duplicates,return=minimal' });
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return res.status(err.code || 500).json({ ok: false, error: err.message || 'Server error.' });
  }
};
