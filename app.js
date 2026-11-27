/* 리듬 반주 만들기 — 공용 모듈 (소리, 악보, 재생, 저장) */
(function () {
  "use strict";

  const STEPS = 8; // 한 마디 = 8분음표 8칸
  const BARS = 4;

  // ───────── 악기 ─────────
  const INSTRUMENTS = {
    clap: { name: "손뼉", icon: "👏" },
    tambourine: { name: "탬버린", icon: "🔔" },
    castanets: { name: "캐스터네츠", icon: "🥢" },
    triangle: { name: "트라이앵글", icon: "🔺" },
  };

  // ───────── 소리 합성 (Web Audio) ─────────
  let ctx = null;
  let noiseBuf = null;
  function ac() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function noise() {
    const c = ac();
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource();
    s.buffer = noiseBuf;
    return s;
  }
  function env(g, t, peak, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  }
  function noiseHit(t, type, freq, q, peak, decay, out) {
    const c = ac();
    const n = noise(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    n.connect(f); f.connect(g); g.connect(out);
    env(g, t, peak, decay);
    n.start(t, Math.random() * 0.5); n.stop(t + decay + 0.05);
  }
  function tone(t, freq, peak, decay, out, type) {
    const c = ac();
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    o.connect(g); g.connect(out);
    env(g, t, peak, decay);
    o.start(t); o.stop(t + decay + 0.05);
  }
  let master = null;
  function out() {
    const c = ac();
    if (!master) {
      master = c.createGain();
      master.gain.value = 0.9;
      master.connect(c.destination);
    }
    return master;
  }
  function playInst(name, t, vol) {
    const c = ac();
    t = Math.max(t, c.currentTime);
    const v = vol == null ? 1 : vol;
    const o = out();
    switch (name) {
      case "clap":
        for (let k = 0; k < 3; k++) noiseHit(t + k * 0.011, "bandpass", 1300, 1.2, 0.9 * v, 0.03, o);
        noiseHit(t + 0.033, "bandpass", 1200, 1, 0.7 * v, 0.14, o);
        break;
      case "tambourine":
        noiseHit(t, "highpass", 6500, 0.8, 0.5 * v, 0.22, o);
        noiseHit(t + 0.01, "bandpass", 9500, 2, 0.35 * v, 0.18, o);
        tone(t, 5200, 0.05 * v, 0.12, o, "square");
        break;
      case "castanets":
        noiseHit(t, "bandpass", 3200, 4, 1.0 * v, 0.035, o);
        tone(t, 2100, 0.25 * v, 0.03, o);
        noiseHit(t + 0.018, "bandpass", 3600, 4, 0.6 * v, 0.03, o);
        break;
      case "triangle":
        tone(t, 1650, 0.22 * v, 1.2, o);
        tone(t, 4300, 0.08 * v, 0.9, o);
        tone(t, 6100, 0.04 * v, 0.6, o);
        break;
      case "drum": // 큰북 (도입 예시용)
        (function () {
          const osc = c.createOscillator(), g = c.createGain();
          osc.frequency.setValueAtTime(110, t);
          osc.frequency.exponentialRampToValueAtTime(45, t + 0.35);
          osc.connect(g); g.connect(o);
          env(g, t, 1.0 * v, 0.5);
          osc.start(t); osc.stop(t + 0.6);
          noiseHit(t, "lowpass", 400, 0.7, 0.4 * v, 0.15, o);
        })();
        break;
      case "click":
        tone(t, 1100, 0.25 * v, 0.04, o, "square");
        break;
      case "clickHi":
        tone(t, 1700, 0.3 * v, 0.05, o, "square");
        break;
    }
  }

  // ───────── 리듬 데이터 ─────────
  // cells: '0'/'1' 문자열 (한 마디 8칸)
  const emptyBar = () => "00000000";
  const quarterBar = () => "10101010";

  // 한 마디를 음표·쉼표 사건으로 나누기
  function parseBar(cells) {
    const c = String(cells).split("").map((x) => x === "1");
    const ev = [];
    function rests(pos, len) {
      while (len > 0) {
        let l;
        if (len >= 8 && pos === 0) l = 8;
        else if (len >= 4 && pos % 4 === 0) l = 4;
        else if (pos % 2 === 1 || len === 1) l = 1;
        else l = 2;
        ev.push({ type: "rest", pos, len: l });
        pos += l; len -= l;
      }
    }
    let i = 0;
    while (i < STEPS && !c[i]) i++;
    if (i > 0) rests(0, i);
    while (i < STEPS) {
      let j = i + 1;
      while (j < STEPS && !c[j]) j++;
      const L = j - i;
      const nl = [8, 6, 4, 3, 2, 1].find((v) => v <= L && (v !== 8 || i === 0));
      ev.push({ type: "note", pos: i, len: nl });
      if (L > nl) rests(i + nl, L - nl);
      i = j;
    }
    return ev;
  }

  // 한 마디 악보 SVG (가로 W)
  function barSVG(cells, opts) {
    const W = (opts && opts.width) || 200, H = 56, y = 38;
    const cw = W / STEPS;
    const ev = parseBar(cells);
    const x = (pos) => pos * cw + cw * 0.45;
    let s = `<svg class="notation" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" aria-hidden="true">`;
    s += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#c9ccd6" stroke-width="1"/>`;
    const beamed = new Set();
    ev.forEach((e, k) => {
      const n = ev[k + 1];
      if (e.type === "note" && e.len === 1 && e.pos % 2 === 0 && n && n.type === "note" && n.len === 1 && n.pos === e.pos + 1) {
        beamed.add(k); beamed.add(k + 1);
        s += `<rect x="${x(e.pos) + 5}" y="10" width="${x(n.pos) - x(e.pos) + 1.4}" height="4" fill="#222"/>`;
      }
    });
    ev.forEach((e, k) => {
      const cx = x(e.pos);
      if (e.type === "note") {
        const hollow = e.len >= 4;
        s += `<ellipse cx="${cx}" cy="${y}" rx="6" ry="4.4" transform="rotate(-20 ${cx} ${y})" fill="${hollow ? "#fff" : "#222"}" stroke="#222" stroke-width="1.6"/>`;
        if (e.len !== 8) s += `<line x1="${cx + 5.4}" y1="${y - 1.5}" x2="${cx + 5.4}" y2="11" stroke="#222" stroke-width="1.6"/>`;
        if (e.len === 1 && !beamed.has(k)) s += `<path d="M${cx + 5.4} 11 q 2 7 8 10 q -4 -2 -8 -4" fill="#222" stroke="#222" stroke-width="1"/>`;
        if (e.len === 3 || e.len === 6) s += `<circle cx="${cx + 11}" cy="${y - 2}" r="1.8" fill="#222"/>`;
      } else {
        if (e.len === 1) {
          s += `<circle cx="${cx - 1}" cy="${y - 10}" r="2.3" fill="#555"/><path d="M${cx - 1} ${y - 9} q 4 1 6 -2 l -5 13" fill="none" stroke="#555" stroke-width="1.6"/>`;
        } else if (e.len === 2) {
          s += `<path d="M${cx - 2} ${y - 16} l 5 6 l -5 5 l 5 6 q -6 -2 -4 5" fill="none" stroke="#555" stroke-width="2" stroke-linejoin="round"/>`;
        } else if (e.len === 4) {
          s += `<rect x="${cx - 5}" y="${y - 5}" width="11" height="5" fill="#555"/>`;
        } else {
          s += `<rect x="${cx - 5}" y="${y}" width="11" height="5" fill="#555"/>`;
        }
      }
    });
    s += `</svg>`;
    return s;
  }

  // ───────── 재생 스케줄러 ─────────
  // timeline(bar) → [{cells, inst, vol, label}] 또는 null(끝)
  // getMusicalTime() → 1마디 시작부터 흐른 초 (정지 중이면 null)
  function createScheduler(o) {
    const stepDur = 60 / o.bpm / 2;
    let next = null;
    let stopped = false;
    const timers = [];
    const id = setInterval(tick, 25);
    function tick() {
      if (stopped) return;
      const now = o.getMusicalTime();
      if (now == null) { next = null; return; }
      const c = ac();
      if (next === null || Math.abs(now - next * stepDur) > 0.6) {
        next = Math.max(0, Math.ceil(now / stepDur - 1e-6));
      }
      while (next * stepDur < now + 0.12) {
        const t = next * stepDur;
        const bar = Math.floor(next / STEPS), st = next % STEPS;
        const tracks = o.timeline(bar);
        if (tracks === null) { stop(); if (o.onEnd) o.onEnd(); return; }
        const when = c.currentTime + (t - now);
        tracks.forEach((tr) => {
          if (tr.cells && tr.cells[st] === "1") playInst(tr.inst, when, tr.vol);
        });
        if (o.onStep) {
          const b = bar, s2 = st, tr = tracks;
          timers.push(setTimeout(() => { if (!stopped) o.onStep(b, s2, tr); }, Math.max(0, (t - now) * 1000)));
        }
        next++;
      }
    }
    function stop() {
      if (stopped) return;
      stopped = true;
      clearInterval(id);
      timers.forEach(clearTimeout);
      if (o.onStop) o.onStop();
    }
    return { stop };
  }

  // 오디오 시계로 재생 (반주 없이)
  function playAlone(o) {
    const c = ac();
    const start = c.currentTime + 0.15;
    return createScheduler(Object.assign({}, o, {
      getMusicalTime: () => c.currentTime - start,
    }));
  }

  const metronomeTrack = { cells: "10101010", inst: "click", vol: 0.8, label: "박" };

  // ───────── 저장소 ─────────
  const CFG = window.APP_CONFIG || {};
  const LS_KEY = "rhythmApp.v1";
  const chan = "BroadcastChannel" in window ? new BroadcastChannel("rhythmApp") : null;

  function lsRead() {
    try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { return {}; }
  }
  function lsWrite(all) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(all)); } catch (e) {}
    if (chan) chan.postMessage("changed");
  }
  function applyAction(all, a) {
    const g = String(a.group);
    if (a.action === "reset") return {};
    all[g] = all[g] || { pairs: {}, submitted: null };
    if (a.action === "savePair") {
      all[g].pairs[a.pair] = { cells: a.cells, inst: a.inst, ts: Date.now() };
    } else if (a.action === "submit") {
      all[g].submitted = { bars: a.bars, insts: a.insts, ts: Date.now() };
    }
    return all;
  }

  const remote = !!CFG.GAS_URL;
  const Store = {
    mode: remote ? "remote" : "local",
    async list() {
      if (!remote) return lsRead();
      const r = await fetch(CFG.GAS_URL + "?action=list&t=" + Date.now());
      const j = await r.json();
      return j.data || {};
    },
    async send(a) {
      if (!remote) { lsWrite(applyAction(lsRead(), a)); return; }
      const r = await fetch(CFG.GAS_URL, { method: "POST", body: JSON.stringify(a) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "저장 실패");
    },
    onChange(fn) {
      if (chan) chan.onmessage = fn;
      window.addEventListener("storage", (e) => { if (e.key === LS_KEY) fn(); });
    },
  };

  // 모둠 데이터 → 4마디 트랙
  function groupBars(gd) {
    if (!gd) return null;
    if (gd.submitted) return { bars: gd.submitted.bars, insts: gd.submitted.insts };
    const a = gd.pairs && gd.pairs["가"], b = gd.pairs && gd.pairs["나"];
    if (!a && !b) return null;
    return {
      bars: [a ? a.cells.slice(0, 8) : emptyBar(), a ? a.cells.slice(8, 16) : emptyBar(),
             b ? b.cells.slice(0, 8) : emptyBar(), b ? b.cells.slice(8, 16) : emptyBar()],
      insts: [a ? a.inst : "clap", a ? a.inst : "clap", b ? b.inst : "clap", b ? b.inst : "clap"],
    };
  }

  window.Rhythm = {
    STEPS, BARS, INSTRUMENTS, ac, playInst, parseBar, barSVG,
    createScheduler, playAlone, metronomeTrack, emptyBar, quarterBar,
    Store, groupBars, CFG,
  };
})();
