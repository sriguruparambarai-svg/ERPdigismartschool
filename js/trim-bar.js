// DigiSmart ERP — ✂️ Trim bar (Dec 2026): choose a part of a video by dragging, inside the app
// TB.create(file, { duration, start, end, maxLen, minLen, onChange(start, end, done) }) → { el, get(), set(s, e), destroy() }
//   A picture strip of the video, two handles to drag (finger or mouse), the middle can be dragged to slide the part,
//   a small preview that shows the frame under the handle, and "▶ Play this part".
// Used by Highlights reel clips (js/highlights-reel.js) and the single class-video upload (pages/social-posts.html).

(function () {
  const STRIP_PICS = 8;
  let cssDone = false;
  function css() {
    if (cssDone) return; cssDone = true;
    const s = document.createElement('style');
    s.textContent =
      '.tb{margin-top:6px}'
      + '.tb-top{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap}'
      + '.tb-v{max-height:170px;max-width:220px;border-radius:8px;background:#000;display:block}'
      + '.tb-track{position:relative;height:56px;margin:10px 14px 4px;border-radius:8px;background:#2A1515;touch-action:none;user-select:none;-webkit-user-select:none}'
      + '.tb-strip{position:absolute;inset:0;display:flex;overflow:hidden;border-radius:8px}'
      + '.tb-strip img{flex:1;min-width:0;height:100%;object-fit:cover;pointer-events:none}'
      + '.tb-shade{position:absolute;top:0;bottom:0;background:rgba(20,10,10,.62);pointer-events:none}'
      + '.tb-sel{position:absolute;top:-3px;bottom:-3px;border:3px solid #C9A84C;border-radius:8px;cursor:grab;box-sizing:border-box}'
      + '.tb-h{position:absolute;top:50%;width:26px;height:46px;margin-top:-23px;background:#C9A84C;border-radius:7px;cursor:ew-resize;'
      +   'display:flex;align-items:center;justify-content:center;color:#3E0D0D;font-weight:700;font-size:13px;box-shadow:0 1px 4px rgba(0,0,0,.4)}'
      + '.tb-h.l{left:-15px}.tb-h.r{right:-15px}'
      + '.tb-ph{position:absolute;top:-6px;bottom:-6px;width:2px;background:#fff;pointer-events:none;display:none}'
      + '.tb-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;font-size:12px}'
      + '.tb-lbl b{color:#6B1A1A}';
    document.head.appendChild(s);
  }
  const fmt = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
  const r1 = n => Math.round(n * 10) / 10;

  function create(file, o) {
    css();
    const dur = o.duration;
    const minLen = Math.min(o.minLen || 1.5, dur);
    const maxLen = Math.min(o.maxLen || dur, dur);
    let start = Math.max(0, Math.min(o.start || 0, dur - minLen));
    let end = Math.min(dur, o.end != null ? o.end : start + maxLen);
    if (end - start > maxLen) end = start + maxLen;
    if (end - start < minLen) end = Math.min(dur, start + minLen);
    const url = URL.createObjectURL(file);
    let alive = true, stopAt = null;

    const el = document.createElement('div');
    el.className = 'tb';
    el.innerHTML =
        '<div class="tb-top"><video class="tb-v" muted playsinline preload="auto"></video>'
      + '<div class="help" style="flex:1;min-width:160px">Drag the gold handles to choose the part to use. Drag the middle to slide it.</div></div>'
      + '<div class="tb-track"><div class="tb-strip"></div><div class="tb-shade l"></div><div class="tb-shade r"></div>'
      + '<div class="tb-sel"><span class="tb-h l">❮</span><span class="tb-h r">❯</span></div><div class="tb-ph"></div></div>'
      + '<div class="tb-row"><button type="button" class="btn btn-secondary btn-sm tb-play">▶ Play this part</button><span class="tb-lbl"></span></div>';
    const v = el.querySelector('.tb-v'), track = el.querySelector('.tb-track'), strip = el.querySelector('.tb-strip');
    const sel = el.querySelector('.tb-sel'), shL = el.querySelector('.tb-shade.l'), shR = el.querySelector('.tb-shade.r');
    const ph = el.querySelector('.tb-ph'), lbl = el.querySelector('.tb-lbl'), playBtn = el.querySelector('.tb-play');
    v.src = url;

    function draw() {
      const a = start / dur * 100, b = end / dur * 100;
      sel.style.left = a + '%'; sel.style.width = (b - a) + '%';
      shL.style.left = '0'; shL.style.width = a + '%';
      shR.style.left = b + '%'; shR.style.width = (100 - b) + '%';
      lbl.innerHTML = 'From <b>' + fmt(start) + '</b> to <b>' + fmt(end) + '</b> → <b>' + r1(end - start) + ' s</b>'
        + (o.maxLen && o.maxLen < dur ? ' <span style="color:var(--text-light)">(at most ' + Math.round(o.maxLen) + ' s)</span>' : '');
    }
    let seekBusy = false, seekWant = null;
    function show(t) {                                      // the frame under the handle, without flooding the phone
      seekWant = t;
      if (seekBusy) return;
      seekBusy = true;
      const go = () => { const w = seekWant; seekWant = null; v.currentTime = Math.max(0, Math.min(dur - 0.05, w)); };
      v.onseeked = () => { if (seekWant != null) go(); else seekBusy = false; };
      go();
      setTimeout(() => { seekBusy = false; }, 600);        // safety: some phones skip a "seeked"
    }
    function stopPlay() { if (!v.paused) v.pause(); stopAt = null; ph.style.display = 'none'; playBtn.textContent = '▶ Play this part'; }

    // ── dragging ──
    let drag = null;
    const timeAt = (clientX) => { const r = track.getBoundingClientRect(); return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * dur; };
    function down(e, kind) {
      e.preventDefault(); e.stopPropagation();
      stopPlay();
      drag = { kind, x0: timeAt(e.clientX), s0: start, e0: end };
      try { track.setPointerCapture(e.pointerId); } catch (er) {}
    }
    el.querySelector('.tb-h.l').addEventListener('pointerdown', e => down(e, 'l'));
    el.querySelector('.tb-h.r').addEventListener('pointerdown', e => down(e, 'r'));
    sel.addEventListener('pointerdown', e => { if (!e.target.classList.contains('tb-h')) down(e, 'm'); });
    track.addEventListener('pointerdown', e => {           // a tap on the strip moves the nearer handle there
      if (e.target !== track && !e.target.classList.contains('tb-strip') && !e.target.classList.contains('tb-shade') && e.target.tagName !== 'IMG') return;
      const t = timeAt(e.clientX);
      down(e, Math.abs(t - start) < Math.abs(t - end) ? 'l' : 'r');
      move(e);
    });
    function move(e) {
      if (!drag) return;
      const t = timeAt(e.clientX);
      if (drag.kind === 'l') {
        start = Math.max(0, Math.min(t, end - minLen));
        if (end - start > maxLen) end = start + maxLen;          // keep within the limit by pulling the other end along
        show(start);
      } else if (drag.kind === 'r') {
        end = Math.min(dur, Math.max(t, start + minLen));
        if (end - start > maxLen) start = end - maxLen;
        show(end);
      } else {
        const len = drag.e0 - drag.s0;
        start = Math.max(0, Math.min(dur - len, drag.s0 + (t - drag.x0)));
        end = start + len;
        show(start);
      }
      start = r1(start); end = r1(Math.min(dur, end));
      draw();
      if (o.onChange) o.onChange(start, end, false);
    }
    function up() {
      if (!drag) return;
      drag = null;
      if (o.onChange) o.onChange(start, end, true);
    }
    track.addEventListener('pointermove', move);
    track.addEventListener('pointerup', up);
    track.addEventListener('pointercancel', up);

    // ── play the chosen part (with sound) ──
    playBtn.addEventListener('click', () => {
      if (!v.paused) return stopPlay();
      v.muted = false;
      stopAt = end;
      v.currentTime = start;
      v.play().then(() => { playBtn.textContent = '⏸ Stop'; ph.style.display = 'block'; }).catch(() => { v.muted = true; v.play().catch(() => {}); });
    });
    v.addEventListener('timeupdate', () => {
      if (stopAt == null) return;
      ph.style.left = (v.currentTime / dur * 100) + '%';
      if (v.currentTime >= stopAt) { stopPlay(); }
    });
    v.addEventListener('ended', stopPlay);
    v.addEventListener('loadeddata', () => show(start), { once: true });

    // ── the picture strip (made once, in the background) ──
    (async function makeStrip() {
      const sv = document.createElement('video');
      sv.muted = true; sv.playsInline = true; sv.preload = 'auto';
      sv.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1';
      document.body.appendChild(sv);
      try {
        await new Promise((ok, bad) => { sv.onloadeddata = ok; sv.onerror = bad; sv.src = url; });
        const c = document.createElement('canvas');
        const h = 80, w = Math.max(40, Math.round(h * sv.videoWidth / sv.videoHeight));
        c.width = w; c.height = h;
        for (let i = 0; i < STRIP_PICS && alive; i++) {
          await new Promise(ok => { const tm = setTimeout(ok, 3000); sv.onseeked = () => { clearTimeout(tm); ok(); }; sv.currentTime = Math.min(dur - 0.05, (i + 0.5) / STRIP_PICS * dur); });
          c.getContext('2d').drawImage(sv, 0, 0, w, h);
          const img = new Image(); img.src = c.toDataURL('image/jpeg', 0.6); img.alt = '';
          strip.appendChild(img);
        }
      } catch (e) { /* no picture strip on this phone — the handles still work */ }
      finally { sv.removeAttribute('src'); try { sv.load(); } catch (e) {} sv.remove(); }
    })();

    draw();
    return {
      el,
      get: () => ({ start, end }),
      set(s, e) { start = s; end = e; draw(); },
      destroy() { alive = false; stopPlay(); v.removeAttribute('src'); try { v.load(); } catch (e) {} el.remove(); URL.revokeObjectURL(url); }
    };
  }

  window.TB = { create };
})();
