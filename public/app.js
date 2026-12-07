(() => {
  "use strict";

  // ---------- helpers ----------
  const $ = (s) => document.querySelector(s);
  const W = 720, H = 1280;                      // recorded video size (9:16)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const flag = (code) => String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
  const easeOutBack = (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const DISPLAY = '"Lilita One", "Arial Black", Impact, sans-serif';
  const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  const byId = Object.fromEntries(COUNTRIES.map((c) => [c.id, c]));

  function toast(msg, ms = 2600) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), ms);
  }
  function show(id) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
    window.scrollTo(0, 0);
  }

  // ---------- saved preferences & stats ----------
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const prefs = Object.assign(
    { mode: "tap", duration: 5, record: true, mic: true, shuffle: true, selected: ["nigeria", "ghana", "kenya", "south-africa", "egypt", "uganda", "rwanda", "tanzania", "zambia", "senegal"] },
    store.get("sor_prefs", {})
  );
  const savePrefs = () => store.set("sor_prefs", prefs);
  let selected = new Set(prefs.selected.filter((id) => byId[id]));

  // ---------- HOME: country picker ----------
  const REGIONS = ["All", "West", "East", "North", "Central", "Southern"];
  let region = "All", query = "";

  function renderChips() {
    $("#regionChips").innerHTML = REGIONS.map((r) => `<button class="${r === region ? "on" : ""}" data-r="${r}">${r === "All" ? "All Africa" : r}</button>`).join("");
  }
  function visibleCountries() {
    const q = query.trim().toLowerCase();
    return COUNTRIES.filter((c) => (region === "All" || c.region === region) && (!q || c.name.toLowerCase().includes(q)));
  }
  function renderGrid() {
    $("#grid").innerHTML = visibleCountries().map((c) => `
      <button class="card ${selected.has(c.id) ? "on" : ""}" data-id="${c.id}" aria-pressed="${selected.has(c.id)}">
        <img src="img/${c.id}.jpg" alt="" loading="lazy" />
        <span class="tick"></span>
        <span class="lbl"><span class="flag">${flag(c.code)}</span>${c.name}</span>
      </button>`).join("");
    updateCount();
  }
  function updateCount() {
    const n = selected.size;
    $("#selCount").textContent = `${n} selected`;
    $("#startBtn").disabled = n === 0;
    $("#startBtn").textContent = n ? `Start — ${n} president${n > 1 ? "s" : ""} ▶` : "Pick at least one country";
    prefs.selected = [...selected];
    savePrefs();
  }
  $("#regionChips").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    region = b.dataset.r; renderChips(); renderGrid();
  });
  $("#search").addEventListener("input", (e) => { query = e.target.value; renderGrid(); });
  $("#grid").addEventListener("click", (e) => {
    const b = e.target.closest(".card"); if (!b) return;
    const id = b.dataset.id;
    selected.has(id) ? selected.delete(id) : selected.add(id);
    b.classList.toggle("on", selected.has(id));
    b.setAttribute("aria-pressed", selected.has(id));
    updateCount();
  });
  $("#selAll").onclick = () => { visibleCountries().forEach((c) => selected.add(c.id)); renderGrid(); };
  $("#selClear").onclick = () => { selected.clear(); renderGrid(); };
  $("#selRandom").onclick = () => {
    const pool = visibleCountries().slice().sort(() => Math.random() - 0.5);
    selected = new Set(pool.slice(0, 10).map((c) => c.id));
    renderGrid();
  };

  function bindSeg(el, key, parse = (v) => v) {
    const sync = () => el.querySelectorAll("button").forEach((b) => b.classList.toggle("on", parse(b.dataset.v) === prefs[key]));
    el.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; prefs[key] = parse(b.dataset.v); savePrefs(); sync(); });
    sync();
  }
  bindSeg($("#durSeg"), "duration", Number);
  for (const [id, key] of [["#optRecord", "record"], ["#optMic", "mic"], ["#optShuffle", "shuffle"]]) {
    $(id).checked = prefs[key];
    $(id).onchange = (e) => { prefs[key] = e.target.checked; savePrefs(); };
  }

  // all-time stats (this phone only)
  function renderHall() {
    const stats = store.get("sor_stats", {});
    const rows = Object.entries(stats).filter(([id]) => byId[id]);
    if (!rows.length) { $("#hallPanel").hidden = true; return; }
    $("#hallPanel").hidden = false;
    const list = (key, unit) => rows.filter(([, s]) => s[key] > 0).sort((a, b) => b[1][key] - a[1][key]).slice(0, 5)
      .map(([id, s]) => `<li>${flag(byId[id].code)} ${byId[id].name} — ${s[key]} ${unit}</li>`).join("") || "<li>None yet</li>";
    $("#hallShame").innerHTML = list("s", "slaps");
    $("#hallFame").innerHTML = list("r", "👍");
  }

  renderChips(); renderGrid(); renderHall();

  // ---------- SOUND (made in code, no files) ----------
  let actx = null, master = null, recDest = null, micSource = null;
  function initAudio() {
    if (actx) { actx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    actx = new AC();
    master = actx.createGain(); master.gain.value = 0.9;
    master.connect(actx.destination);
    if (actx.createMediaStreamDestination) {
      recDest = actx.createMediaStreamDestination();
      master.connect(recDest);               // game sounds go into the recording too
    }
  }
  function noiseBuf(dur) {
    const b = actx.createBuffer(1, Math.floor(actx.sampleRate * dur), actx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    return b;
  }
  function tone(freq, start, dur, type = "sine", vol = 0.3, slideTo) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, start);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(master); o.start(start); o.stop(start + dur + 0.05);
  }
  const sfx = {
    slap(n) {
      if (!actx) return;
      const t = actx.currentTime;
      const src = actx.createBufferSource(); src.buffer = noiseBuf(0.22);
      const bp = actx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = rand(1700, 2600); bp.Q.value = 0.8;
      const g = actx.createGain(); g.gain.value = 1.6;
      src.connect(bp).connect(g).connect(master); src.start(t);
      tone(140, t, 0.12, "sine", 0.7, 60);                     // thump
      if (n >= 3) tone(900 + n * 40, t + 0.05, 0.18, "square", 0.06, 300); // cartoon "boing" on combos
    },
    respect() {
      if (!actx) return;
      const t = actx.currentTime;
      [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.08, 0.35, "triangle", 0.22));
    },
    pop() { if (actx) tone(300, actx.currentTime, 0.18, "sine", 0.25, 900); },
    beep(hi) { if (actx) tone(hi ? 1320 : 660, actx.currentTime, 0.15, "square", 0.12); },
    fanfare() {
      if (!actx) return;
      const t = actx.currentTime;
      [392, 523, 659, 784, 659, 784].forEach((f, i) => tone(f, t + i * 0.11, i === 5 ? 0.6 : 0.2, "triangle", 0.2));
    },
  };

  // ---------- CAMERA ----------
  const video = document.createElement("video");
  video.playsInline = true; video.muted = true; video.autoplay = true;
  video.setAttribute("playsinline", "");
  let camStream = null, camReady = false;

  async function startCamera(wantMic) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("no-camera-api");
    const vid = { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } };
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({ video: vid, audio: wantMic }); }
    catch (e) {
      if (!wantMic) throw e;
      s = await navigator.mediaDevices.getUserMedia({ video: vid, audio: false });   // mic refused → camera only
      toast("Microphone blocked — recording without your voice");
    }
    camStream = s;
    video.srcObject = s;
    await video.play().catch(() => {});
    await new Promise((r) => (video.readyState >= 2 ? r() : video.addEventListener("loadeddata", r, { once: true })));
    camReady = true;
  }
  function stopCamera() {
    camStream?.getTracks().forEach((t) => t.stop());
    camStream = null; camReady = false; video.srcObject = null;
    micSource?.disconnect(); micSource = null;
  }
  function drawCamera(c, w, h) {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw) return;
    const s = Math.max(w / vw, h / vh), dw = vw * s, dh = vh * s;
    c.save(); c.translate(w, 0); c.scale(-1, 1);              // mirror, like a selfie
    c.drawImage(video, (w - dw) / 2, (h - dh) / 2, dw, dh);
    c.restore();
  }

  // ---------- HAND TRACKING (MediaPipe, runs on the phone) ----------
  // Slap  = swing your hand fast across the president's picture. Every swing counts.
  // Respect = hold a thumbs-up 👍 for a moment.
  const MP_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
  const MP_MODEL = "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task";
  let recognizer = null, recognizerP = null;
  function loadRecognizer() {
    return recognizerP ||= (async () => {
      const { FilesetResolver, GestureRecognizer } = await import(`${MP_BASE}/vision_bundle.mjs`);
      const files = await FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
      const opts = (delegate) => ({
        baseOptions: { modelAssetPath: MP_MODEL, delegate }, runningMode: "VIDEO", numHands: 2,
        minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.4,
      });
      try { recognizer = await GestureRecognizer.createFromOptions(files, opts("GPU")); }
      catch { recognizer = await GestureRecognizer.createFromOptions(files, opts("CPU")); }
      return recognizer;
    })().catch((e) => { recognizerP = null; throw e; });
  }

  // camera point (0..1) → spot on the mirrored 720x1280 stage
  function toStage(p) {
    const vw = video.videoWidth, vh = video.videoHeight;
    const s = Math.max(W / vw, H / vh), dw = vw * s, dh = vh * s;
    return { x: W - ((W - dw) / 2 + p.x * dw), y: (H - dh) / 2 + p.y * dh };
  }
  // where a swing counts as a slap: the picture plus some room above and beside it
  const ZONE = { x0: 90, x1: W - 90, y0: H - 880, y1: H };
  const inZone = (p) => p.x > ZONE.x0 && p.x < ZONE.x1 && p.y > ZONE.y0 && p.y < ZONE.y1;
  const SLAP_SPEED = 1.3;            // stage pixels per millisecond
  const SLAP_GAP = 260;              // ms between two slaps
  const THUMB_FRAMES = 5;            // frames a thumbs-up must be held

  let hands = [], lastVideoTime = -1, thumbFrames = 0, lastSlapT = 0, handSeenT = 0;
  // backup for very fast swings: the hand blurs and the tracker loses it, so also watch for
  // a burst of movement over the picture right after a hand was seen
  const MW = 72, MH = 128;
  const mcan = document.createElement("canvas"); mcan.width = MW; mcan.height = MH;
  const mctx = mcan.getContext("2d", { willReadFrequently: true });
  let prevGray = null;

  function resetTracking() { hands = []; lastVideoTime = -1; thumbFrames = 0; lastSlapT = 0; handSeenT = 0; prevGray = null; }

  function trackHands(now) {
    if (!recognizer || !camReady || video.readyState < 2) return;
    if (video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
    let res;
    try { res = recognizer.recognizeForVideo(video, now); } catch { return; }

    const prev = hands; hands = [];
    let thumb = false;
    (res.landmarks || []).forEach((lm, i) => {
      const pc = [0, 5, 9, 13, 17].reduce((a, k) => ({ x: a.x + lm[k].x / 5, y: a.y + lm[k].y / 5 }), { x: 0, y: 0 });
      const p = toStage(pc);
      const g = res.gestures?.[i]?.[0];
      const isThumb = !!g && g.categoryName === "Thumb_Up" && g.score > 0.55;
      if (isThumb) thumb = true;
      let best = null, bd = 1e9;
      for (const h of prev) { const d = Math.hypot(h.x - p.x, h.y - p.y); if (d < bd) { bd = d; best = h; } }
      const h = { x: p.x, y: p.y, t: now, vx: 0, vy: 0, speed: 0, trail: [], thumb: isThumb };
      if (best && bd < 480) {
        const dt = Math.max(16, now - best.t);
        h.vx = (p.x - best.x) / dt; h.vy = (p.y - best.y) / dt; h.speed = Math.hypot(h.vx, h.vy);
        h.trail = best.trail.concat([{ x: best.x, y: best.y }]).slice(-8);
        if (!isThumb && h.speed > SLAP_SPEED && (inZone(p) || inZone(best)) && now - lastSlapT > SLAP_GAP) {
          lastSlapT = now;
          slap(Math.sign(h.vx) || 1, h.speed);
        }
      }
      hands.push(h);
    });
    if (hands.length) handSeenT = now;

    thumbFrames = thumb ? thumbFrames + 1 : Math.max(0, thumbFrames - 1);
    if (thumbFrames >= THUMB_FRAMES) { thumbFrames = 0; respect(); }

    // blur backup
    drawCamera(mctx, MW, MH);
    const d = mctx.getImageData(0, 0, MW, MH).data;
    const gray = new Uint8Array(MW * MH);
    for (let k = 0; k < gray.length; k++) gray[k] = (d[k * 4] * 77 + d[k * 4 + 1] * 150 + d[k * 4 + 2] * 29) >> 8;
    if (prevGray && !thumb && now - handSeenT < 700 && now - lastSlapT > SLAP_GAP) {
      const x0 = Math.round(ZONE.x0 / W * MW), x1 = Math.round(ZONE.x1 / W * MW);
      const y0 = Math.round((H - 520) / H * MH), y1 = MH;
      let hit = 0, tot = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { tot++; if (Math.abs(gray[y * MW + x] - prevGray[y * MW + x]) > 30) hit++; }
      if (hit / tot > 0.3) { lastSlapT = now; slap(Math.random() < 0.5 ? 1 : -1, 2); }
    }
    prevGray = gray;
  }

  // ---------- GAME STATE ----------
  const canvas = $("#stage");
  const ctx = canvas.getContext("2d");
  const imgCache = {};
  // cut-out (no background) first, the normal photo if there is none
  const getImg = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  const loadImg = (id) => imgCache[id] || (imgCache[id] = (async () => {
    const cut = await getImg(`cut/${id}.png`);
    return cut ? { im: cut, cut: true } : { im: await getImg(`img/${id}.jpg`), cut: false };
  })());

  let game = null, fx = [], shake = 0, flash = 0, flashColor = "#fff";
  let recorder = null, chunks = [], lastResult = null;

  async function startGame() {
    initAudio();
    show("game");
    $("#loading").hidden = false;
    $("#loadingText").textContent = "Starting camera…";

    if (!camReady) {
      try { await startCamera(prefs.mic && prefs.record); }
      catch (e) { toast("Camera not available — playing without it 📷", 3500); }
    }
    if (camStream && actx && recDest && !micSource && camStream.getAudioTracks().length) {
      micSource = actx.createMediaStreamSource(new MediaStream(camStream.getAudioTracks()));
      micSource.connect(recDest);            // voice goes to the recording only (no echo in speakers)
    }

    let tracking = false;
    if (camReady) {
      $("#loadingText").textContent = "Loading hand tracking… (first time takes a few seconds)";
      try { await loadRecognizer(); tracking = true; }
      catch (e) { console.warn(e); toast("Hand tracking couldn't load — use the buttons instead", 4000); }
    }
    $("#tapControls").classList.toggle("hidden", tracking);   // buttons only as a fallback

    $("#loadingText").textContent = "Loading presidents…";
    let ids = [...selected];
    if (prefs.shuffle) ids.sort(() => Math.random() - 0.5);
    else ids.sort((a, b) => byId[a].name.localeCompare(byId[b].name));
    const imgs = await Promise.all(ids.map(loadImg));
    try { await document.fonts.load(`64px ${DISPLAY}`); } catch {}
    $("#loading").hidden = true;

    game = {
      queue: ids.map((id, i) => ({ c: byId[id], img: imgs[i].im, cut: imgs[i].cut })),
      idx: -1, phase: "countdown", t0: performance.now(), cur: null, results: [], lastBeep: 4, tracking,
    };
    fx = []; resetTracking();
    if (prefs.record) startRecording();
    $("#recDot").hidden = !recorder;
  }

  function nextPresident(now) {
    game.idx++;
    if (game.idx >= game.queue.length) { startOutro(now); return; }
    const q = game.queue[game.idx];
    game.cur = { ...q, appear: now, end: now + prefs.duration * 1000, leave: 0, slaps: 0, respected: false, hitT: -1e9, hitDir: 1, marks: [] };
    game.phase = "show";
    sfx.pop();
  }
  function finishCurrent(now) {
    const c = game.cur;
    if (!c || c.leave) return;
    c.leave = now;
    game.results.push({ id: c.c.id, verdict: c.slaps ? "slap" : c.respected ? "respect" : "pass", slaps: c.slaps });
  }
  function startOutro(now) {
    game.phase = "outro"; game.t0 = now; game.cur = null;
    $("#tapControls").classList.add("hidden");
    sfx.fanfare();
    saveStats(game.results);
  }

  function slap(dir, power = 1.5) {
    if (!game || game.phase !== "show") return;
    const c = game.cur; const now = performance.now();
    if (!c || c.leave || c.respected) return;
    c.slaps++;
    c.hitT = now; c.hitDir = dir || (c.slaps % 2 ? 1 : -1);
    if (now > c.end - 900) c.end = now + 900;               // keep slapping? keep the card a bit longer
    shake = clamp(14 + power * 8, 18, 40); flash = 0.55; flashColor = "#ff2a2a";
    sfx.slap(c.slaps);
    navigator.vibrate?.(35);
    const cx = W / 2, cy = H - 260;
    fx.push({ type: "hand", t0: now, dur: 280, dir: c.hitDir });
    fx.push({ type: "word", t0: now, dur: 700, text: c.slaps >= 3 ? `x${c.slaps} COMBO!` : pick(["SLAP!", "POW!", "WHAM!", "KPAI!", "BOOM!"]), x: cx + rand(-120, 120), y: cy - 230 + rand(-30, 30), rot: rand(-0.3, 0.3), color: "#ffde3b", size: c.slaps >= 3 ? 76 : 92 });
    for (let i = 0; i < 9; i++) fx.push({ type: "emoji", t0: now, dur: 750, e: pick(["⭐", "💥", "✨", "💫"]), x: cx + rand(-60, 60), y: cy - 120, vx: rand(-9, 9), vy: rand(-14, -4), size: rand(30, 54) });
    if (c.slaps === 1 || c.slaps % 4 === 0) caption(pick(SLAP_LINES), "#e8323c", now);
    c.marks.push({ x: rand(-0.25, 0.25), y: rand(-0.32, -0.12), r: rand(-0.6, 0.6) });
    if (c.marks.length > 6) c.marks.shift();
    pressFx("#slapBtn");
  }
  function respect() {
    if (!game || game.phase !== "show") return;
    const c = game.cur; const now = performance.now();
    if (!c || c.leave || c.respected || c.slaps) return;
    c.respected = true;
    c.end = Math.min(c.end, now + 1300);
    flash = 0.35; flashColor = "#3dff8a";
    sfx.respect();
    navigator.vibrate?.(15);
    for (let i = 0; i < 16; i++) fx.push({ type: "emoji", t0: now + i * 30, dur: 1300, e: pick(["👍", "❤️", "💚", "⭐", "🫡"]), x: W / 2 + rand(-200, 200), y: H - 120, vx: rand(-2, 2), vy: rand(-16, -9), size: rand(34, 60), grav: 0.25 });
    fx.push({ type: "word", t0: now, dur: 1100, text: "RESPECT!", x: W / 2, y: H - 500, rot: rand(-0.1, 0.1), color: "#3dff8a", size: 92 });
    caption(pick(RESPECT_LINES), "#1fae5b", now);
    pressFx("#respectBtn");
  }
  function caption(text, color, now) {
    fx = fx.filter((f) => f.type !== "caption");
    fx.push({ type: "caption", t0: now, dur: 1800, text, color });
  }
  function pressFx(sel) { const b = $(sel); b.classList.add("hit"); setTimeout(() => b.classList.remove("hit"), 120); }

  function saveStats(results) {
    const stats = store.get("sor_stats", {});
    for (const r of results) {
      const s = (stats[r.id] ||= { s: 0, r: 0 });
      if (r.verdict === "slap") s.s += r.slaps;
      if (r.verdict === "respect") s.r += 1;
    }
    store.set("sor_stats", stats);
  }

  function endGame() {
    // played to the end, or quit early: wrap up whatever we have
    if (!game) return;
    if (game.cur && !game.cur.leave) finishCurrent(performance.now());
    if (game.phase !== "outro") startOutro(performance.now());
  }

  // ---------- DRAWING ----------
  function rrect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function outlined(text, x, y, size, fill, stroke = "#fff", lw = size * 0.16, maxW = 0) {
    ctx.font = `${size}px ${DISPLAY}`;
    if (maxW) { const m = ctx.measureText(text).width; if (m > maxW) { size *= maxW / m; ctx.font = `${size}px ${DISPLAY}`; lw = size * 0.16; } }
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.strokeText(text, x, y);
    ctx.fillStyle = fill; ctx.fillText(text, x, y);
  }
  function emoji(e, x, y, size) {
    ctx.font = `${size}px ${EMOJI}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(e, x, y);
  }

  function drawBackground(now) {
    if (camReady) { drawCamera(ctx, W, H); return; }
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#3b1a10"); g.addColorStop(0.5, "#1c1310"); g.addColorStop(1, "#0d2a1a");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.12; emoji("🌍", W / 2, 420 + Math.sin(now / 900) * 20, 300); ctx.globalAlpha = 1;
  }

  function drawBrand() {
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.45)"; rrect(ctx, W / 2 - 170, 26, 340, 54, 27); ctx.fill();
    ctx.font = `30px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const parts = [["SLAP", "#ff4d55"], [" or ", "#fff"], ["RESPECT", "#3ddc84"]];
    const total = parts.reduce((a, [t]) => a + ctx.measureText(t).width, 0);
    let x = W / 2 - total / 2;
    ctx.textAlign = "left";
    for (const [t, col] of parts) { ctx.fillStyle = col; ctx.fillText(t, x, 54); x += ctx.measureText(t).width; }
    ctx.restore();
  }

  function drawProgress() {
    const n = game.queue.length, i = Math.min(game.idx + 1, n);
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.45)"; rrect(ctx, W - 130, 96, 104, 44, 22); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = `26px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(`${i} / ${n}`, W - 78, 119);
    ctx.restore();
  }

  function drawHands(now) {
    if (!game.tracking) return;
    for (const h of hands) {
      ctx.save();
      if (h.trail.length > 1 && h.speed > 0.6) {
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(255,222,59,.75)"; ctx.lineWidth = 26;
        ctx.beginPath(); h.trail.forEach((t, i) => (i ? ctx.lineTo(t.x, t.y) : ctx.moveTo(t.x, t.y))); ctx.lineTo(h.x, h.y); ctx.stroke();
      }
      ctx.fillStyle = h.thumb ? "rgba(61,220,132,.9)" : "rgba(255,255,255,.85)";
      ctx.shadowColor = h.thumb ? "#3ddc84" : "#ffde3b"; ctx.shadowBlur = 24;
      ctx.beginPath(); ctx.arc(h.x, h.y, 16, 0, Math.PI * 2); ctx.fill();
      if (h.thumb && game.phase === "show" && game.cur && !game.cur.respected) {
        ctx.shadowBlur = 0; ctx.strokeStyle = "#3ddc84"; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(h.x, h.y, 48, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (thumbFrames / THUMB_FRAMES)); ctx.stroke();
      }
      ctx.restore();
    }
    if (game.phase === "show" && now - handSeenT > 1500) {
      outlined("Show your hands ✋", W / 2, 300, 50, "#fff", "#1a0a05", 9);
    }
  }

  // the president: background removed, standing at the bottom like in the viral videos
  const BOX_W = 330, BOX_H = 420;                          // max size on the 720x1280 stage
  const pcan = document.createElement("canvas"), pctx = pcan.getContext("2d");
  function drawCard(now) {
    const c = game.cur; if (!c) return;
    const im = c.img;
    const sc = im ? Math.min(BOX_W / im.width, BOX_H / im.height) : 1;
    const pw = im ? Math.round(im.width * sc) : BOX_W, ph = im ? Math.round(im.height * sc) : BOX_H;
    const age = now - c.appear;
    const s = easeOutBack(clamp(age / 420, 0, 1));
    let yOff = 0;
    if (c.leave) { const k = clamp((now - c.leave) / 320, 0, 1); yOff = k * k * 700; }
    const hitAge = now - c.hitT;
    let rot = 0, dx = 0;
    if (hitAge < 550) { const k = 1 - hitAge / 550; rot = c.hitDir * 0.28 * k * Math.cos(hitAge / 45); dx = c.hitDir * 60 * k * Math.cos(hitAge / 55); }
    const bottom = H - 20 + yOff;

    // paint the person + slap marks off-screen, so the marks stay on the person only
    if (pcan.width !== pw || pcan.height !== ph) { pcan.width = pw; pcan.height = ph; }
    pctx.clearRect(0, 0, pw, ph);
    if (im) {
      if (c.cut) pctx.drawImage(im, 0, 0, pw, ph);
      else { pctx.save(); rrect(pctx, 0, 0, pw, ph, 18); pctx.clip(); pctx.drawImage(im, 0, 0, pw, ph); pctx.restore(); }
    } else { pctx.fillStyle = "#333"; pctx.fillRect(0, 0, pw, ph); }
    pctx.save();
    pctx.globalCompositeOperation = "source-atop";
    for (const m of c.marks) {
      const r = pw * 0.2;
      pctx.save(); pctx.translate(pw / 2 + m.x * pw * 0.8, ph * (0.28 + m.y * 0.4)); pctx.rotate(m.r);
      const g = pctx.createRadialGradient(0, 0, 3, 0, 0, r);
      g.addColorStop(0, "rgba(255,30,40,.6)"); g.addColorStop(1, "rgba(255,30,40,0)");
      pctx.fillStyle = g; pctx.beginPath(); pctx.ellipse(0, 0, r, r * 0.85, 0, 0, Math.PI * 2); pctx.fill();
      pctx.globalAlpha = 0.5; pctx.font = `${Math.round(r)}px ${EMOJI}`; pctx.textAlign = "center"; pctx.textBaseline = "middle"; pctx.fillText("🖐️", 0, 0);
      pctx.restore();
    }
    if (c.respected) { pctx.fillStyle = "rgba(61,220,132,.16)"; pctx.fillRect(0, 0, pw, ph); }
    pctx.restore();

    ctx.save();
    ctx.translate(W / 2 + dx, bottom); ctx.rotate(rot); ctx.scale(s, s);
    ctx.shadowColor = c.slaps ? "rgba(255,40,40,.9)" : c.respected ? "rgba(61,220,132,.9)" : "rgba(0,0,0,.6)";
    ctx.shadowBlur = c.slaps || c.respected ? 28 : 22; ctx.shadowOffsetY = 6;
    ctx.drawImage(pcan, -pw / 2, -ph);
    ctx.shadowColor = "transparent";
    if (!c.cut && im) { ctx.lineWidth = 6; ctx.strokeStyle = "#fff"; rrect(ctx, -pw / 2, -ph, pw, ph, 18); ctx.stroke(); }

    outlined(c.c.name, 0, -112, 68, "#e21b3c", "#fff", 11, Math.max(pw, 300) - 10);
    emoji(flag(c.c.code), 0, -46, 58);

    // slap counter badge
    if (c.slaps) {
      ctx.save(); ctx.translate(pw / 2 - 6, -ph + 40); ctx.rotate(0.18);
      const pulse = 1 + Math.max(0, 1 - hitAge / 200) * 0.35; ctx.scale(pulse, pulse);
      ctx.fillStyle = "#e8323c"; ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = "#fff"; ctx.stroke();
      outlined(`👋${c.slaps}`, 0, 2, 30, "#fff", "#7a1016", 5);
      ctx.restore();
    }
    // stamp when respected
    if (c.respected) {
      const k = clamp((now - (c.end - 1300)) / 250, 0, 1);
      ctx.save(); ctx.translate(0, -ph * 0.6); ctx.rotate(-0.18); ctx.scale(2.2 - 1.2 * k, 2.2 - 1.2 * k); ctx.globalAlpha = k;
      emoji("👍", 0, 0, 130);
      ctx.restore();
    }
    // time bar above the head
    if (!c.leave) {
      const left = clamp((c.end - now) / (prefs.duration * 1000), 0, 1), bw = 240;
      ctx.fillStyle = "rgba(0,0,0,.5)"; rrect(ctx, -bw / 2, -ph - 30, bw, 12, 6); ctx.fill();
      ctx.fillStyle = left < 0.3 ? "#e8323c" : "#f6b81a"; rrect(ctx, -bw / 2, -ph - 30, Math.max(12, bw * left), 12, 6); ctx.fill();
    }
    ctx.restore();
  }

  function drawFx(now) {
    fx = fx.filter((f) => now < f.t0 + f.dur);
    for (const f of fx) {
      const t = now - f.t0; if (t < 0) continue;
      const k = t / f.dur;
      ctx.save();
      if (f.type === "word") {
        const sc = k < 0.15 ? easeOutBack(k / 0.15) : 1;
        ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
        ctx.translate(f.x, f.y - k * 40); ctx.rotate(f.rot); ctx.scale(sc, sc);
        outlined(f.text, 0, 0, f.size, f.color, "#1a0a05", f.size * 0.18);
      } else if (f.type === "emoji") {
        const tt = t / 16;
        ctx.globalAlpha = 1 - k;
        emoji(f.e, f.x + f.vx * tt, f.y + f.vy * tt + 0.5 * (f.grav ?? 0.6) * tt * tt, f.size);
      } else if (f.type === "hand") {
        // a giant hand swiping across the card
        const x = f.dir > 0 ? -150 + k * (W + 300) : W + 150 - k * (W + 300);
        ctx.translate(x, H - 340); ctx.rotate(f.dir * (-0.5 + k * 0.6)); if (f.dir < 0) ctx.scale(-1, 1);
        ctx.globalAlpha = Math.sin(k * Math.PI);
        emoji("🖐️", 0, 0, 200);
      } else if (f.type === "caption") {
        const a = k < 0.1 ? k / 0.1 : k > 0.85 ? (1 - k) / 0.15 : 1;
        ctx.globalAlpha = a;
        ctx.font = `44px ${DISPLAY}`;
        const tw = Math.min(W - 60, ctx.measureText(f.text).width + 60);
        ctx.fillStyle = f.color; rrect(ctx, W / 2 - tw / 2, 150, tw, 76, 38); ctx.fill();
        outlined(f.text, W / 2, 190, 44, "#fff", "rgba(0,0,0,.35)", 4, W - 110);
      }
      ctx.restore();
    }
  }

  function drawCountdown(now) {
    const t = (now - game.t0) / 1000;
    const n = 3 - Math.floor(t);
    if (n !== game.lastBeep && n >= 1) { game.lastBeep = n; sfx.beep(false); }
    if (t >= 3) { sfx.beep(true); nextPresident(now); return; }
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, 0, W, H);
    outlined("GET READY!", W / 2, H / 2 - 230, 80, "#f6b81a", "#1a0a05", 14);
    const frac = t % 1;
    ctx.save(); ctx.translate(W / 2, H / 2); const s = 1.6 - easeOutBack(Math.min(1, frac * 2.2)) * 0.6; ctx.scale(s, s);
    outlined(String(n), 0, 0, 260, "#fff", "#e8323c", 26);
    ctx.restore();
    if (game.tracking) {
      outlined("Swing at the picture = SLAP 👋", W / 2, H / 2 + 210, 44, "#fff", "#1a0a05", 8, W - 60);
      outlined("Thumbs up = RESPECT 👍", W / 2, H / 2 + 270, 44, "#fff", "#1a0a05", 8, W - 60);
    } else outlined("Tap 👋 to slap · 👍 to respect", W / 2, H / 2 + 240, 40, "#fff", "#1a0a05", 8, W - 60);
    outlined(`${game.queue.length} presidents`, W / 2, H / 2 + 340, 34, "#ffe08a", "#1a0a05", 7);
  }

  function drawOutro(now) {
    const t = now - game.t0;
    const a = clamp(t / 400, 0, 1);
    ctx.fillStyle = `rgba(10,6,4,${0.82 * a})`; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalAlpha = a;
    const r = game.results;
    const s = r.filter((x) => x.verdict === "slap"), p = r.filter((x) => x.verdict === "respect");
    outlined("MY VERDICT", W / 2, 260, 96, "#f6b81a", "#1a0a05", 16);
    outlined(`👋 ${s.length} slapped`, W / 2, 420, 70, "#ff4d55", "#1a0a05", 12);
    outlined(`👍 ${p.length} respected`, W / 2, 520, 70, "#3ddc84", "#1a0a05", 12);
    const row = (list, y) => {
      const fl = list.slice(0, 12).map((x) => flag(byId[x.id].code));
      const size = 54, per = 8;
      fl.forEach((f, i) => {
        const line = Math.floor(i / per), col = i % per, cnt = Math.min(per, fl.length - line * per);
        emoji(f, W / 2 - ((cnt - 1) * (size + 14)) / 2 + col * (size + 14), y + line * 70, size);
      });
    };
    if (s.length) { outlined("Slapped:", W / 2, 640, 40, "#fff", "#1a0a05", 6); row(s, 710); }
    if (p.length) { outlined("Respected:", W / 2, 880, 40, "#fff", "#1a0a05", 6); row(p, 950); }
    outlined("Who would YOU slap? 👀", W / 2, 1110, 46, "#fff", "#1a0a05", 8);
    outlined(location.host || "Slap or Respect", W / 2, 1180, 34, "#f6b81a", "#1a0a05", 6, W - 80);
    ctx.restore();
    if (t > 3200 && !game.done) { game.done = true; stopRecording(); }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!game) return;
    if (game.tracking) trackHands(now);

    if (game.phase === "show") {
      const c = game.cur;
      if (!c.leave && now >= c.end) finishCurrent(now);
      if (c.leave && now - c.leave > 360) nextPresident(now);
    }

    ctx.save();
    if (shake > 0.5) { ctx.translate(rand(-shake, shake), rand(-shake, shake)); shake *= 0.82; } else shake = 0;
    drawBackground(now);
    ctx.restore();
    if (game.phase === "countdown") drawCountdown(now);
    if (game.phase === "show") drawCard(now);
    if (game.phase !== "outro") drawHands(now);
    drawFx(now);
    if (flash > 0.02) { ctx.fillStyle = flashColor; ctx.globalAlpha = flash; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; flash *= 0.8; }
    drawBrand();
    if (game.phase !== "outro") drawProgress();
    if (game.phase === "outro") drawOutro(now);
  }
  requestAnimationFrame(frame);

  // ---------- RECORDING ----------
  function pickMime() {
    if (!window.MediaRecorder) return null;
    const opts = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    return opts.find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
  }
  function startRecording() {
    recorder = null; chunks = [];
    const mime = pickMime();
    if (mime === null || !canvas.captureStream) { toast("This browser can't record video — you can still play"); return; }
    const tracks = [...canvas.captureStream(30).getVideoTracks()];
    if (recDest) tracks.push(...recDest.stream.getAudioTracks());
    try {
      recorder = new MediaRecorder(new MediaStream(tracks), mime ? { mimeType: mime, videoBitsPerSecond: 5_000_000 } : undefined);
    } catch { recorder = new MediaRecorder(new MediaStream(tracks)); }
    recorder.ondataavailable = (e) => e.data?.size && chunks.push(e.data);
    recorder.onstop = () => showResults(new Blob(chunks, { type: recorder.mimeType || mime || "video/webm" }));
    recorder.start(1000);
  }
  function stopRecording() {
    if (recorder && recorder.state !== "inactive") recorder.stop();
    else showResults(null);
  }

  // ---------- RESULTS ----------
  let videoUrl = null, videoFile = null;
  function showResults(blob) {
    const r = game.results;
    lastResult = r;
    game = null; fx = [];
    $("#recDot").hidden = true;
    $("#resSlap").textContent = r.filter((x) => x.verdict === "slap").length;
    $("#resRespect").textContent = r.filter((x) => x.verdict === "respect").length;
    $("#resPass").textContent = r.filter((x) => x.verdict === "pass").length;
    $("#verdictList").innerHTML = r.map((x) => {
      const c = byId[x.id];
      const v = x.verdict === "slap" ? `👋 ${x.slaps} slap${x.slaps > 1 ? "s" : ""}` : x.verdict === "respect" ? "👍 Respect" : "😐 Skipped";
      return `<li><img src="img/${c.id}.jpg" alt="" /><span class="name">${flag(c.code)} ${c.name}</span><span class="v ${x.verdict}">${v}</span></li>`;
    }).join("") || "<li>No presidents rated.</li>";

    if (videoUrl) URL.revokeObjectURL(videoUrl);
    videoUrl = null; videoFile = null;
    if (blob && blob.size) {
      const ext = blob.type.includes("mp4") ? "mp4" : "webm";
      const name = `slap-or-respect-${new Date().toISOString().slice(0, 10)}.${ext}`;
      videoUrl = URL.createObjectURL(blob);
      videoFile = new File([blob], name, { type: blob.type });
      $("#resVideo").src = videoUrl;
      $("#dlBtn").href = videoUrl; $("#dlBtn").download = name;
      const canShare = !!(navigator.canShare && navigator.canShare({ files: [videoFile] }));
      $("#shareBtn").hidden = !canShare;
      $("#videoHint").textContent = ext === "webm"
        ? "Saved as .webm. TikTok & Instagram may need .mp4 — on iPhone/Safari the game saves .mp4 automatically."
        : canShare ? "Tap Share to post straight to TikTok, WhatsApp, Instagram…" : "Save the video, then post it on TikTok, WhatsApp, Instagram…";
      $("#videoBlock").hidden = false;
    } else $("#videoBlock").hidden = true;
    renderHall();
    show("results");
  }
  $("#shareBtn").onclick = async () => {
    if (!videoFile) return;
    try {
      await navigator.share({ files: [videoFile], title: "Slap or Respect 🌍", text: "I rated African presidents 👋👍 Who would you slap?" });
    } catch (e) { if (e.name !== "AbortError") toast("Sharing failed — use Save video instead"); }
  };

  // ---------- wiring ----------
  $("#startBtn").onclick = startGame;
  $("#againBtn").onclick = startGame;
  $("#homeBtn").onclick = () => { stopCamera(); renderGrid(); show("home"); };
  $("#quitBtn").onclick = () => endGame();
  const tapBtn = (sel, fn) => $(sel).addEventListener("pointerdown", (e) => { e.preventDefault(); fn(); });
  tapBtn("#slapBtn", slap);
  tapBtn("#respectBtn", respect);
  document.addEventListener("keydown", (e) => {
    if (!game) return;
    if (["ArrowLeft", "s", "S", " "].includes(e.key)) { e.preventDefault(); slap(); }   // keyboard: for testing on a computer
    else if (["ArrowRight", "r", "R", "Enter"].includes(e.key)) { e.preventDefault(); respect(); }
    else if (e.key === "Escape") endGame();
  });
})();
