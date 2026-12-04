// DigiSmart ERP — Social Media Posts: 🗣 Parent's video (Dec 2026)
// New Post → "🗣 Parent's video" (principal / admin only).
// The office picks a parent's video (recorded in the office or sent on WhatsApp), drags to choose the part (✂️, up to 50 s),
// types the parent's name, the child's class and (optional) the best line. The Reel gets a "What our parents say" opening,
// the parent's name card, the best line in quotes, the school logo and an end screen; the parent's own voice, soft music under.
// The parent must have agreed to public posting (a tick). Made on this phone / computer (SD.highlights), then saved like a
// class video: the page's makeVideoPost() uploads it, the AI writes the post, and it waits in Check & Approve.
// Uses the page's globals: esc, showToast, shrinkImage, clipOut, makeVideoPost.

(function () {
  const MAX_PART = 50;
  let built = false, busy = false, file = null, dur = 0, thumb = '', bar = null, out = null, outUrl = '';
  const $ = id => document.getElementById(id);

  function build() {
    $('n-tr-row').innerHTML =
        '<label class="btn btn-secondary btn-sm" style="cursor:pointer;margin:0">🎥 Choose the parent\'s video<input type="file" id="tr-file" accept="video/*" style="display:none"></label>'
      + ' <span class="help" id="tr-fname"></span>'
      + '<div class="help" style="margin-top:6px">Record the parent in the office (phone held upright, quiet room), or use a video they sent on WhatsApp. '
      +   'Drag the gold handles to keep the best part — up to ' + MAX_PART + ' seconds.</div>'
      + '<div id="tr-trim" style="margin-top:8px"></div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-top:10px">'
      +   '<label style="font-size:12px;font-weight:600">Parent\'s name<input class="form-control" id="tr-name" maxlength="40" placeholder="e.g. Mrs. Priya Ravi" oninput="TR.changed()"></label>'
      +   '<label style="font-size:12px;font-weight:600">Child\'s class<input class="form-control" id="tr-class" maxlength="30" placeholder="e.g. Class 3" oninput="TR.changed()"></label>'
      + '</div>'
      + '<label style="font-size:12px;font-weight:600;display:block;margin-top:8px">Best line (optional — shown in quotes at the top)'
      +   '<input class="form-control" id="tr-quote" maxlength="70" placeholder="e.g. My son now speaks English with confidence!" oninput="TR.changed()"></label>'
      + '<div class="style-row" style="margin-top:8px">'
      +   '<span style="font-size:12px;font-weight:600">🏁 End screen</span>'
      +   '<select class="form-control" id="tr-end" style="display:inline-block;width:auto;padding:5px 8px" onchange="TR.changed()">'
      +     '<option value="admission">🎓 Admissions Open</option><option value="thanks">🙏 Thank you for watching</option><option value="name">🏫 School name only</option></select>'
      +   '<label class="tick" style="margin:0 0 0 6px;font-weight:500"><input type="checkbox" id="tr-music" checked onchange="TR.changed()"> Soft music under the voice</label>'
      + '</div>'
      + '<label class="tick" style="margin-top:8px"><input type="checkbox" id="tr-consent" onchange="TR.changed()"> The parent agreed to this video being posted on our Facebook and Instagram.</label>'
      + '<button class="btn btn-gold btn-sm" id="tr-make" style="margin-top:8px" onclick="TR.make()">🎬 Make the reel</button>'
      + '<div class="progress hidden" id="tr-bar"><span id="tr-fill"></span></div>'
      + '<div class="help" id="tr-status" style="margin-top:6px"></div>'
      + '<div id="tr-prev" style="margin-top:10px"></div>';
    $('tr-file').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) pick(f); });
    built = true;
  }
  function open() { if (!built) build(); }
  function active() { return !!document.querySelector('input[name="n-mode"][value="tr"]:checked'); }

  function changed() {
    if (!out) return;
    out = null;
    if (outUrl) { URL.revokeObjectURL(outUrl); outUrl = ''; }
    $('tr-prev').innerHTML = '';
    $('tr-status').textContent = 'Something changed — press 🎬 Make the reel again.';
  }

  async function pick(f) {
    if (busy) return;
    if (!/^video\//.test(f.type) && !/\.(mp4|mov|m4v|webm|3gp)$/i.test(f.name)) { showToast('⚠️ Please choose a video.', 'error'); return; }
    if (f.size > 700 * 1024 * 1024) { showToast('⚠️ That video is too big. Please trim it on the phone first.', 'error'); return; }
    busy = true;
    $('tr-status').textContent = 'Opening the video…';
    try {
      const p = await SD.probeVideo(f);
      if (p.duration > 600.5) throw new Error('This video is ' + Math.round(p.duration / 60) + ' minutes long. Please choose one under 10 minutes.');
      if (p.duration < 3) throw new Error('This video is too short.');
      if (bar) { bar.destroy(); bar = null; }
      file = f; dur = p.duration; thumb = await shrinkImage(p.thumb, 720, 0.8);
      $('tr-fname').textContent = f.name + ' · ' + Math.round(dur) + ' s';
      if (window.TB) {
        bar = TB.create(f, { duration: dur, start: 0, end: Math.min(dur, MAX_PART), maxLen: MAX_PART, minLen: 3, onChange: () => changed() });
        $('tr-trim').innerHTML = ''; $('tr-trim').appendChild(bar.el);
      } else if (dur > MAX_PART + 0.5) throw new Error('Please trim the video on the phone to under ' + MAX_PART + ' seconds first.');
      $('tr-status').textContent = '';
      changed();
    } catch (e) { $('tr-status').textContent = ''; showToast('⚠️ ' + e.message, 'error'); }
    busy = false;
  }

  async function make() {
    if (busy) { showToast('⚠️ Please wait — still working on the reel.', 'error'); return; }
    if (!file) { showToast('⚠️ Please choose the parent\'s video first.', 'error'); return; }
    const name = $('tr-name').value.trim(), cls = $('tr-class').value.trim(), quote = $('tr-quote').value.trim();
    if (!name) { showToast('⚠️ Please type the parent\'s name.', 'error'); $('tr-name').focus(); return; }
    if (!$('tr-consent').checked) { showToast('⚠️ Please tick that the parent agreed to this video being posted.', 'error'); return; }
    const part = bar ? bar.get() : { start: 0, end: Math.min(dur, MAX_PART) };
    busy = true;
    const btn = $('tr-make'), go = $('n-go'), pb = $('tr-bar'), fill = $('tr-fill'), st = $('tr-status');
    btn.disabled = true; go.disabled = true; pb.classList.remove('hidden'); fill.style.width = '0';
    if (outUrl) { URL.revokeObjectURL(outUrl); outUrl = ''; }
    out = null; $('tr-prev').innerHTML = '';
    try {
      const res = await SD.highlights([{ kind: 'clip', file, start: part.start, end: part.end, line: '',
          card: { name, sub: cls ? 'Parent · ' + cls : 'Parent' }, quote }], {
        title: 'What our parents say', dateText: '💬',
        end: $('tr-end').value, music: $('tr-music').checked ? '../assets/music/calm-learning.mp3' : null,
        clipSound: true, duck: 0.08,
        onProgress: (pc, msg) => { fill.style.width = pc + '%'; st.textContent = msg; }
      });
      out = { blob: res.blob, frames: [thumb], seconds: res.seconds, sound: res.sound, name, cls, quote };
      outUrl = URL.createObjectURL(res.blob);
      $('tr-prev').innerHTML = '<video class="vid" src="' + outUrl + '" controls playsinline></video>'
        + '<div class="help" style="margin-top:6px">' + Math.round(res.seconds) + ' seconds · ' + Math.round(res.blob.size / 104857.6) / 10 + ' MB</div>';
      st.textContent = '✓ Reel ready. Watch it, tick the check box below, then press ✨ Make the post.';
    } catch (e) { st.textContent = ''; showToast('⚠️ ' + e.message, 'error'); }
    finally { busy = false; btn.disabled = false; go.disabled = false; pb.classList.add('hidden'); }
  }

  // Called by the page's makePost() in this mode: hand the reel to the class-video saver
  async function makePost() {
    if (busy) { showToast('⚠️ Please wait — still working on the reel.', 'error'); return; }
    if (!out) { showToast('⚠️ Please press 🎬 Make the reel first, and watch it.', 'error'); return; }
    const note = $('n-note'), before = note.value;
    // what the AI needs to write the post (the "What happened?" box, if empty)
    if (!before.trim()) note.value = ('Parent testimonial video: ' + out.name + (out.cls ? ', parent of a ' + out.cls + ' student' : '') + (out.quote ? ' — "' + out.quote + '"' : '')).slice(0, 300);
    clipOut = out;
    try { await makeVideoPost(); }
    finally {
      const saved = clipOut === null;
      clipOut = null;
      if (saved) reset(); else note.value = before;
    }
  }
  function reset() {
    file = null; dur = 0; thumb = ''; out = null;
    if (bar) { bar.destroy(); bar = null; }
    if (outUrl) { URL.revokeObjectURL(outUrl); outUrl = ''; }
    if (!built) return;
    ['tr-name', 'tr-class', 'tr-quote'].forEach(id => { $(id).value = ''; });
    $('tr-consent').checked = false; $('tr-fname').textContent = ''; $('tr-trim').innerHTML = ''; $('tr-prev').innerHTML = ''; $('tr-status').textContent = '';
  }

  window.TR = { open, active, changed, make, makePost, isBusy: () => busy };
})();
