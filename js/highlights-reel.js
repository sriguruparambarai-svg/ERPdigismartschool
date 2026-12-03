// DigiSmart ERP — Social Media Posts: 🎬 Highlights Reel (Dec 2026)
// New Post → "🎬 Highlights reel" (principal / admin only).
// Mix up to 6 short video clips and 10 photos from one event into one Reel (max 60 seconds):
//   choose which seconds of each video to use · ▲▼ order · AI suggests the words on each scene (editable)
//   · end screen chosen per reel · music + the children's voices from the videos.
// The reel is made on this phone / computer (js/social-designer.js → SD.highlights), then saved like a
// class video: the page's own makeVideoPost() uploads it and the AI writes the post for Check & Approve.
// Uses the page's globals: call, esc, showToast, shrinkImage, fileToDataUrl, clipOut, makeVideoPost.

(function () {
  const MAX_CLIPS = 6, MAX_PHOTOS = 10, DEF_CLIP = 6, MIN_CLIP = 1.5, MAX_SOURCE_SECONDS = 180;
  let items = [];            // { id, kind:'clip'|'photo', thumb, src?, file?, dur?, start?, end?, line }
  let built = false, busy = false, out = null, outUrl = '', ownMusic = null, nextId = 1;
  const bars = new Map();     // ✂️ trim bar per clip (js/trim-bar.js), kept while the list is redrawn
  const $ = id => document.getElementById(id);
  const r1 = n => Math.round(n * 10) / 10;
  const maxSeconds = () => (window.SD && SD.HL_MAX) || 60;
  const seconds = () => (window.SD && SD.hlSeconds) ? SD.hlSeconds(items) : 0;

  function build() {
    const music = ((window.SD && SD.MUSIC) || []).map((m, i) =>
      '<option value="' + m.id + '"' + (m.id === 'proud-moments' ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('');
    $('n-hl-row').innerHTML =
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'
      +   '<label class="btn btn-secondary btn-sm" style="cursor:pointer;margin:0">🎥 Add video clips<input type="file" id="hl-vfile" accept="video/*" multiple style="display:none"></label>'
      +   '<label class="btn btn-secondary btn-sm" style="cursor:pointer;margin:0">📷 Add photos<input type="file" id="hl-pfile" accept="image/*" multiple style="display:none"></label>'
      +   '<button class="btn btn-secondary btn-sm" onclick="HL.clearAll()">Clear all</button>'
      +   '<span class="help" id="hl-count"></span>'
      + '</div>'
      + '<div class="help" style="margin-top:6px">Up to ' + MAX_CLIPS + ' video clips and ' + MAX_PHOTOS + ' photos from one event, in one reel of up to ' + maxSeconds() + ' seconds. '
      +   'For each video, drag the gold handles to choose the part to use — 4 to 8 seconds each looks best. Use ▲ ▼ to change the order.</div>'
      + '<div id="hl-list" style="margin-top:10px"></div>'
      + '<div class="style-row">'
      +   '<button class="btn btn-secondary btn-sm" id="hl-ai" onclick="HL.aiLines()">✨ AI: write the words</button>'
      +   '<span style="font-size:12px;font-weight:600;margin-left:6px">🏁 End screen</span>'
      +   '<select class="form-control" id="hl-end" style="display:inline-block;width:auto;padding:5px 8px" onchange="HL.endPick()">'
      +     '<option value="admission">🎓 Admissions Open</option><option value="thanks">🙏 Thank you for watching</option>'
      +     '<option value="festival">🪔 Happy … (festival)</option><option value="name">🏫 School name only</option></select>'
      +   '<input id="hl-fest" class="form-control hidden" maxlength="30" placeholder="Festival, e.g. Pongal" style="display:inline-block;width:170px;padding:5px 8px" oninput="HL.changed()">'
      + '</div>'
      + '<div class="style-row" style="margin-top:6px">'
      +   '<span style="font-size:12px;font-weight:600">🎵 Music</span>'
      +   '<select class="form-control" id="hl-music" style="display:inline-block;width:auto;padding:5px 8px" onchange="HL.musicPick(this.value)">'
      +     music + '<option value="own">📁 My own MP3…</option><option value="none">🔇 No music</option></select>'
      +   '<input type="file" id="hl-mfile" accept="audio/*" style="display:none">'
      +   '<label class="tick" style="margin:0 0 0 6px;font-weight:500"><input type="checkbox" id="hl-sound" checked onchange="HL.changed()"> Keep the children\'s voices from the videos (music goes softer)</label>'
      +   '<div class="help" style="width:100%">Use only music you have the right to use — film songs get muted by Instagram.</div>'
      + '</div>'
      + '<button class="btn btn-gold btn-sm" id="hl-make" style="margin-top:10px" onclick="HL.make()">🎬 Make the reel</button>'
      + '<div class="progress hidden" id="hl-bar"><span id="hl-fill"></span></div>'
      + '<div class="help" id="hl-status" style="margin-top:6px"></div>'
      + '<div id="hl-prev" style="margin-top:10px"></div>';
    document.addEventListener('change', (e) => {
      if (e.target.id === 'hl-vfile') { const f = Array.from(e.target.files || []); e.target.value = ''; addClips(f); }
      else if (e.target.id === 'hl-pfile') { const f = Array.from(e.target.files || []); e.target.value = ''; addPhotos(f); }
      else if (e.target.id === 'hl-mfile') { const f = e.target.files && e.target.files[0]; e.target.value = ''; ownMusicPicked(f); }
    });
    built = true;
  }

  function open() { if (!built) build(); render(); }

  function render() {
    if (!built) return;
    renderCount();
    renderList();
  }
  function renderCount() {
    const nC = items.filter(i => i.kind === 'clip').length, nP = items.length - nC;
    const s = seconds(), over = items.length && s > maxSeconds() + 0.5;
    $('hl-count').innerHTML = items.length
      ? nC + ' video' + (nC === 1 ? '' : 's') + ' · ' + nP + ' photo' + (nP === 1 ? '' : 's') + ' · '
        + '<b style="color:' + (over ? '#A32D2D' : 'inherit') + '">about ' + Math.round(s) + ' seconds</b>' + (over ? ' — too long (max ' + maxSeconds() + ')' : '')
      : 'Nothing added yet';
  }
  function renderList() {
    $('hl-list').innerHTML = items.map((it, i) => {
      const clip = it.kind === 'clip';
      return '<div style="display:flex;gap:10px;align-items:flex-start;padding:8px;border:1px solid var(--border);border-radius:10px;margin-bottom:8px;background:#fff">'
        + '<img src="' + it.thumb + '" alt="" style="width:62px;height:94px;object-fit:cover;border-radius:6px;flex:none;background:#F5F1EA">'
        + '<div style="flex:1;min-width:0">'
        +   '<div style="font-size:12px;font-weight:700;margin-bottom:4px">' + (i + 1) + '. ' + (clip ? '🎥 Video (' + Math.round(it.dur) + ' s long)' : '📷 Photo') + '</div>'
        +   (clip && window.TB ? '<div id="hl-tb-' + it.id + '" style="margin-bottom:8px"></div>' : '')
        +   (clip && !window.TB ? '<div class="help" style="margin-bottom:6px;display:flex;gap:5px;align-items:center;flex-wrap:wrap">Use from '
              + '<input type="number" class="form-control" style="width:72px;padding:4px 6px" step="0.5" min="0" max="' + r1(it.dur) + '" value="' + r1(it.start) + '" onchange="HL.setTime(' + it.id + ',\'start\',this.value)">'
              + ' to <input type="number" class="form-control" style="width:72px;padding:4px 6px" step="0.5" min="0" max="' + r1(it.dur) + '" value="' + r1(it.end) + '" onchange="HL.setTime(' + it.id + ',\'end\',this.value)">'
              + ' seconds → <b>' + r1(it.end - it.start) + ' s</b></div>' : '')
        +   '<input class="form-control" maxlength="45" placeholder="Words on this scene (optional), e.g. Our little champions 🏆" value="' + esc(it.line) + '" oninput="HL.setLine(' + it.id + ',this.value)">'
        + '</div>'
        + '<div style="display:flex;flex-direction:column;gap:4px">'
        +   '<button class="btn btn-secondary btn-sm" title="Move up" onclick="HL.move(' + it.id + ',-1)"' + (i === 0 ? ' disabled' : '') + '>▲</button>'
        +   '<button class="btn btn-secondary btn-sm" title="Move down" onclick="HL.move(' + it.id + ',1)"' + (i === items.length - 1 ? ' disabled' : '') + '>▼</button>'
        +   '<button class="btn btn-secondary btn-sm" title="Remove" onclick="HL.remove(' + it.id + ')">✕</button>'
        + '</div></div>';
    }).join('');
    // put each clip's trim bar back in its place (made once per clip)
    for (const it of items) {
      if (it.kind !== 'clip' || !window.TB) continue;
      const slot = $('hl-tb-' + it.id); if (!slot) continue;
      let b = bars.get(it.id);
      if (!b) {
        b = TB.create(it.file, { duration: it.dur, start: it.start, end: it.end, minLen: MIN_CLIP, maxLen: 30,
          onChange: (st, en) => { it.start = st; it.end = en; stale(); renderCount(); } });
        bars.set(it.id, b);
      }
      slot.appendChild(b.el);
    }
    for (const [id, b] of bars) if (!items.some(i => i.id === id)) { b.destroy(); bars.delete(id); }
  }

  // Anything changed after the reel was made → it must be made again
  function stale() {
    if (!out) return;
    out = null;
    if (outUrl) { URL.revokeObjectURL(outUrl); outUrl = ''; }
    $('hl-prev').innerHTML = '';
    $('hl-status').textContent = 'Something changed — press 🎬 Make the reel again.';
  }
  function changed() { stale(); render(); }
  function guard() { if (busy) { showToast('⚠️ Please wait — still working on the reel.', 'error'); return true; } return false; }
  const byId = id => items.find(i => i.id === id);

  async function addClips(files) {
    if (guard() || !files.length) return;
    busy = true;
    const st = $('hl-status');
    try {
      for (const f of files) {
        if (items.filter(i => i.kind === 'clip').length >= MAX_CLIPS) { showToast('⚠️ A reel can have ' + MAX_CLIPS + ' video clips.', 'error'); break; }
        if (!/^video\//.test(f.type) && !/\.(mp4|mov|m4v|webm|3gp)$/i.test(f.name)) { showToast('⚠️ ' + f.name + ' is not a video.', 'error'); continue; }
        if (f.size > 300 * 1024 * 1024) { showToast('⚠️ ' + f.name + ' is too big. Please trim it on the phone first (open the video → Edit → trim).', 'error'); continue; }
        st.textContent = 'Opening ' + f.name + '…';
        try {
          const p = await SD.probeVideo(f);
          if (p.duration > MAX_SOURCE_SECONDS + 0.5) { showToast('⚠️ ' + f.name + ' is ' + Math.round(p.duration / 60) + ' minutes long. Please trim it on the phone to under 3 minutes first.', 'error'); continue; }
          const thumb = await shrinkImage(p.thumb, 720, 0.8);
          const len = Math.min(p.duration, DEF_CLIP);
          items.push({ id: nextId++, kind: 'clip', file: f, dur: p.duration, start: 0, end: r1(len), thumb, line: '' });
        } catch (err) { showToast('⚠️ ' + f.name + ': ' + err.message, 'error'); }
      }
    } finally { busy = false; st.textContent = ''; changed(); }
  }
  async function addPhotos(files) {
    if (guard() || !files.length) return;
    busy = true;
    const st = $('hl-status');
    try {
      for (const f of files) {
        if (items.filter(i => i.kind === 'photo').length >= MAX_PHOTOS) { showToast('⚠️ A reel can have ' + MAX_PHOTOS + ' photos.', 'error'); break; }
        if (!/^image\//.test(f.type)) { showToast('⚠️ ' + f.name + ' is not a photo.', 'error'); continue; }
        st.textContent = 'Preparing photos…';
        try {
          const src = await shrinkImage(await fileToDataUrl(f), 1440, 0.82);
          items.push({ id: nextId++, kind: 'photo', src, thumb: await shrinkImage(src, 720, 0.8), line: '' });
        } catch (err) { showToast('⚠️ ' + err.message, 'error'); }
      }
    } finally { busy = false; st.textContent = ''; changed(); }
  }

  function setTime(id, which, val) {
    const it = byId(id); if (!it || guard()) return;
    let v = Number(val); if (!isFinite(v)) v = which === 'start' ? it.start : it.end;
    if (which === 'start') {
      it.start = r1(Math.max(0, Math.min(v, it.dur - MIN_CLIP)));
      if (it.end - it.start < MIN_CLIP) it.end = r1(Math.min(it.dur, it.start + MIN_CLIP));
    } else {
      it.end = r1(Math.max(MIN_CLIP, Math.min(v, it.dur)));
      if (it.end - it.start < MIN_CLIP) it.start = r1(Math.max(0, it.end - MIN_CLIP));
    }
    changed();
  }
  function setLine(id, v) {
    const it = byId(id); if (!it) return;
    it.line = String(v || '').slice(0, 45);
    stale();                          // no redraw while typing, so the cursor stays put
  }
  function move(id, d) {
    if (guard()) return;
    const i = items.findIndex(x => x.id === id), j = i + d;
    if (i < 0 || j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    changed();
  }
  function remove(id) { if (guard()) return; items = items.filter(x => x.id !== id); changed(); }
  function clearAll() {
    if (guard()) return;
    if (items.length && !confirmClear()) return;
    items = []; changed(); $('hl-status').textContent = '';
  }
  function confirmClear() { return window.confirm ? window.confirm('Remove all clips and photos from this reel?') : true; }
  function endPick() {
    $('hl-fest').classList.toggle('hidden', $('hl-end').value !== 'festival');
    changed();
  }
  function musicPick(v) {
    if (v === 'own' && !ownMusic) $('hl-mfile').click();
    changed();
  }
  async function ownMusicPicked(f) {
    if (!f) { if (!ownMusic) $('hl-music').value = 'proud-moments'; return; }
    if (f.size > 15 * 1024 * 1024) { showToast('⚠️ That music file is too big (max 15 MB).', 'error'); if (!ownMusic) $('hl-music').value = 'proud-moments'; return; }
    ownMusic = await f.arrayBuffer();
    $('hl-music').value = 'own';
    showToast('Music added: ' + f.name, 'success');
    changed();
  }
  function musicSource() {
    const m = $('hl-music').value;
    if (m === 'none') return null;
    if (m === 'own') { if (!ownMusic) throw new Error('Please choose your MP3 file, or pick another music.'); return ownMusic; }
    return '../assets/music/' + m + '.mp3';
  }

  async function aiLines() {
    if (guard()) return;
    if (!items.length) { showToast('⚠️ Add video clips or photos first.', 'error'); return; }
    busy = true;
    const btn = $('hl-ai'), st = $('hl-status');
    btn.disabled = true;
    st.textContent = '✨ AI is looking at each scene and writing the words… (about 10–20 seconds)';
    try {
      const images = [];
      for (const it of items) images.push(await shrinkImage(it.thumb, 512, 0.72));
      const res = await call('scene_lines', { images, kinds: items.map(i => i.kind),
        note: $('n-note').value.trim(), class_name: $('n-class').value });
      (res.lines || []).forEach((l, i) => { if (items[i] && l) items[i].line = l; });
      if (res.title && !$('n-note').value.trim()) $('n-note').value = res.title;
      st.textContent = '✓ Words written — change any you like, then press 🎬 Make the reel.';
    } catch (e) {
      st.textContent = '';
      showToast('⚠️ ' + e.message, 'error');
    } finally {
      busy = false; btn.disabled = false;
      if (out) { changed(); st.textContent = '✓ New words written — press 🎬 Make the reel again.'; } else render();
    }
  }

  async function make() {
    if (guard()) return;
    if (!items.length) { showToast('⚠️ Add video clips or photos first.', 'error'); return; }
    const s = seconds();
    if (s > maxSeconds() + 0.5) { showToast('⚠️ The reel is about ' + Math.round(s) + ' seconds — a reel can be at most ' + maxSeconds() + '. Use shorter parts of the videos, or fewer photos.', 'error'); return; }
    const end = $('hl-end').value, festival = $('hl-fest').value.trim();
    if (end === 'festival' && !festival) { showToast('⚠️ Please type the festival name for the end screen.', 'error'); $('hl-fest').focus(); return; }
    let music;
    try { music = musicSource(); } catch (e) { showToast('⚠️ ' + e.message, 'error'); return; }
    busy = true;
    const btn = $('hl-make'), go = $('n-go'), bar = $('hl-bar'), fill = $('hl-fill'), st = $('hl-status');
    btn.disabled = true; go.disabled = true; bar.classList.remove('hidden'); fill.style.width = '0';
    if (outUrl) { URL.revokeObjectURL(outUrl); outUrl = ''; }
    out = null; $('hl-prev').innerHTML = '';
    try {
      const res = await SD.highlights(items.map(it => it.kind === 'clip'
          ? { kind: 'clip', file: it.file, start: it.start, end: it.end, line: it.line.trim() }
          : { kind: 'photo', src: it.src, line: it.line.trim() }), {
        title: $('n-note').value.trim() || 'Highlights',
        dateText: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
        end, festival, music, clipSound: $('hl-sound').checked,
        onProgress: (pc, msg) => { fill.style.width = pc + '%'; st.textContent = msg; }
      });
      // 4 pictures for the AI that writes the post (and for the post list), spread across the reel
      const frames = [], n = items.length;
      const pick = n <= 4 ? items.map((_, i) => i) : [0, 1, 2, 3].map(k => Math.round(k * (n - 1) / 3));
      for (const i of pick) frames.push(items[i].thumb);
      out = { blob: res.blob, frames, seconds: res.seconds, sound: res.sound };
      outUrl = URL.createObjectURL(res.blob);
      $('hl-prev').innerHTML = '<video class="vid" src="' + outUrl + '" controls playsinline></video>'
        + '<div class="help" style="margin-top:6px">' + Math.round(res.seconds) + ' seconds · ' + r1(res.blob.size / 1048576) + ' MB'
        + (res.sound ? '' : ' · no sound') + '</div>';
      st.textContent = '✓ Reel ready. Watch it, tick the check box below, then press ✨ Make the post.';
    } catch (e) {
      st.textContent = '';
      showToast('⚠️ ' + e.message, 'error');
    } finally { busy = false; btn.disabled = false; go.disabled = false; bar.classList.add('hidden'); }
  }

  // Called by the page's makePost() in Highlights mode: hand the reel to the class-video saver
  async function makePost() {
    if (guard()) return;
    if (!out) { showToast('⚠️ Please press 🎬 Make the reel first, and watch it.', 'error'); return; }
    clipOut = out;
    try { await makeVideoPost(); }
    finally {
      const saved = clipOut === null;       // makeVideoPost clears it only when the post was saved
      clipOut = null;
      if (saved) reset();
    }
  }
  function reset() {
    items = []; out = null; ownMusic = null;
    if (outUrl) { URL.revokeObjectURL(outUrl); outUrl = ''; }
    if (built) { $('hl-prev').innerHTML = ''; $('hl-status').textContent = ''; $('hl-fest').value = ''; $('hl-end').value = 'admission'; $('hl-fest').classList.add('hidden'); if ($('hl-music').value === 'own') $('hl-music').value = 'proud-moments'; }
    render();
  }

  window.HL = { open, render, changed, addClips, addPhotos, setTime, setLine, move, remove, clearAll, endPick, musicPick,
    aiLines, make, makePost, isBusy: () => busy, count: () => items.length };
})();
