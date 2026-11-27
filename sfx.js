window.SFX = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx, mus = null, lastPlay = 0;
  const ensure = () => { ctx = ctx || new AC(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
  const run = fn => { if (!AC) return; try { ensure(); fn(); } catch (e) {} };

  /* ---------- เสียงเอฟเฟกต์ ---------- */
  // โน้ตเดียว: ความถี่ f, เริ่มช้า t วินาที, ยาว d วินาที, ดัง v
  function beep(f, t, d, v, type) {
    const o = ctx.createOscillator(), g = ctx.createGain(), s = ctx.currentTime + t;
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f, s);
    g.gain.setValueAtTime(0, s);
    g.gain.linearRampToValueAtTime(v, s + .01);
    g.gain.exponentialRampToValueAtTime(.0001, s + d);
    o.connect(g); g.connect(ctx.destination);
    o.start(s); o.stop(s + d + .02);
  }
  const api = {
    click(kind) {
      run(() => {
        if (kind === 'nav')       { beep(523, 0, .28, .07); beep(784, .07, .38, .06); }
        else if (kind === 'back') { beep(440, 0, .20, .05); beep(330, .06, .26, .04); }
        else if (kind === 'pick') { beep(880, 0, .12, .05, 'triangle'); beep(1320, .03, .16, .03); }
        else                      { beep(660, 0, .10, .04); }
      });
    },
    pop(i = 0) { run(() => { const f = 523 * Math.pow(2, ((i % 8) * 2) / 12); beep(f, 0, .18, .06, 'triangle'); beep(f * 2, .04, .2, .03); }); },
    win()    { run(() => [523, 659, 784, 1047].forEach((f, i) => beep(f, i * .1, .5, .06, 'triangle'))); },
    fail()   { run(() => { beep(196, 0, .25, .035, 'sawtooth'); beep(147, .1, .3, .03, 'sawtooth'); }); },
    reveal() { run(() => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => beep(f, i * .12, .9, .05))); }
  };

  /* ---------- เสียงกดปุ่มอัตโนมัติ ---------- */
  const CLICKABLE = '.btn,.seal,.paper,.more,.txt,.skipl,a.back,.rune,.chip,.cardwrap,.seeBr,button:not(.fl):not(.wisp)';
  function kindOf(el) {
    if (el.matches('a.back')) return 'back';
    if (el.matches('.rune,.chip,.cardwrap')) return 'pick';
    if (el.matches('.btn,.seal,.paper,.more,.skipl,.seeBr')) return 'nav';
    return 'tap';
  }
  function play(e) {
    const el = e.target.closest && e.target.closest(CLICKABLE);
    if (!el || el.id === 'mus' || e.timeStamp - lastPlay < 150) return;  // กันเสียงซ้อนจาก label+input
    lastPlay = e.timeStamp;
    api.click(kindOf(el));
  }
  document.addEventListener('pointerdown', play, true);                           // เมาส์/นิ้ว
  document.addEventListener('click', e => { if (e.detail === 0) play(e); }, true); // คีย์บอร์ด

  /* ---------- เพลง lofi ยุคกลาง (สร้างสด) ---------- */
  const BPM = 72, STEP = 60 / BPM / 4;                                              // 1 สเต็ป = โน้ตสิบหก
  const CHORDS = [[50,57,60,65], [55,59,62,67], [52,55,59,64], [57,60,64,67]];     // Dm7 · G · Cmaj7 · Am7
  const BASS = [38, 43, 36, 45];
  const ARP = [0, 2, 1, 3, 2, 1, 3, 2];                                             // ลำดับดีดลูท
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  function makeNoise(sec, crackle) {                    // เสียงซ่า / เสียงแผ่นเสียงแตกเบา ๆ
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = crackle ? (Math.random() < .0006 ? Math.random() * 2 - 1 : 0) : Math.random() * 2 - 1;
    return b;
  }
  function tone(type, f, t, dur, vol, cutoff) {         // เครื่องดนตรีพื้นฐาน → ส่งเข้า mus.bus
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = cutoff;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(mus.bus); o.start(t); o.stop(t + dur + .05);
  }
  const pluck = (m, t, v) => { tone('triangle', mtof(m), t, 1.1, v, 2400); tone('sine', mtof(m + 12), t, .5, v * .3, 3000); }; // ลูท
  const pad = (chord, t) => chord.forEach(m => { tone('triangle', mtof(m), t, STEP * 15, .028, 700); tone('sine', mtof(m) * 1.004, t, STEP * 15, .02, 700); });
  const bass = (m, t, d) => tone('sine', mtof(m), t, d, .2, 400);
  function kick(t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + .16);
    g.gain.setValueAtTime(.45, t); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
    o.connect(g); g.connect(mus.bus); o.start(t); o.stop(t + .25);
  }
  function hit(t, dur, vol, type, freq) {                // แคลป / ไฮแฮต
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = mus.noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(mus.bus); s.start(t, Math.random()); s.stop(t + dur + .02);
  }
  function playStep(s, t) {                              // 1 สเต็ป (ลูป 4 ห้อง × 16 สเต็ป)
    const bar = Math.floor(s / 16) % 4, k = s % 16;
    if (k % 2) t += STEP * .22;                          // สวิงแบบ lofi
    if (k === 0) { pad(CHORDS[bar], t); bass(BASS[bar], t, STEP * 7); }
    if (k === 10) bass(BASS[bar], t, STEP * 5);
    if (k === 0 || k === 10) kick(t);
    if (k === 8) hit(t, .12, .07, 'bandpass', 1800);
    if (k % 2 === 0) hit(t, .04, k % 4 === 0 ? .03 : .018, 'highpass', 7000);
    if (k % 2 === 0 && ((k / 2) * 7 + bar * 3) % 5 !== 0) pluck(CHORDS[bar][ARP[(k / 2) % 8]] + 12, t, .075 + Math.random() * .02);
  }
  const btn = () => document.getElementById('mus');
  function label(on) { const b = btn(); if (b) { b.textContent = '♪ เพลง: ' + (on ? 'เปิด' : 'ปิด'); b.setAttribute('aria-pressed', on); } }
  function startMusic() {
    if (mus || !AC) return;
    ensure();
    const bus = ctx.createGain(), lp = ctx.createBiquadFilter(), dl = ctx.createDelay(), fb = ctx.createGain(), wet = ctx.createGain();
    bus.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 4200;
    dl.delayTime.value = .375; fb.gain.value = .3; wet.gain.value = .22;
    bus.connect(lp); lp.connect(ctx.destination);                                  // เสียงตรง
    lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(ctx.destination); // เสียงสะท้อน
    bus.gain.linearRampToValueAtTime((window.CONFIG && CONFIG.MUSIC_VOLUME) || .55, ctx.currentTime + 2.5);
    mus = { bus, noise: makeNoise(1, false), step: 0, next: ctx.currentTime + .1 };
    const dust = ctx.createBufferSource(), dg = ctx.createGain(), df = ctx.createBiquadFilter();  // แผ่นเสียงแตกเบา ๆ
    dust.buffer = makeNoise(4, true); dust.loop = true; df.type = 'highpass'; df.frequency.value = 1200; dg.gain.value = .05;
    dust.connect(df); df.connect(dg); dg.connect(bus); dust.start(); mus.dust = dust;
    mus.timer = setInterval(() => {                                                 // จองโน้ตล่วงหน้าทีละ 0.4 วินาที
      while (mus.next < ctx.currentTime + .4) { playStep(mus.step, mus.next); mus.next += STEP; mus.step = (mus.step + 1) % 64; }
    }, 120);
    label(true);
  }
  function stopMusic() {
    if (!mus) return;
    const m = mus; mus = null;
    clearInterval(m.timer);
    m.bus.gain.cancelScheduledValues(ctx.currentTime);
    m.bus.gain.linearRampToValueAtTime(0, ctx.currentTime + .6);
    setTimeout(() => { try { m.dust.stop(); } catch (e) {} }, 700);
    label(false);
  }
  api.startMusic = startMusic;
  api.stopMusic = stopMusic;
  api.toggleMusic = () => (mus ? stopMusic() : startMusic());

  btn().addEventListener('click', api.toggleMusic);
  let auto = false;       // เริ่มเพลงเองตอนผู้เล่นแตะหน้าจอครั้งแรก (เบราว์เซอร์ไม่ให้เล่นเสียงก่อนมีการกด)
  document.addEventListener('pointerdown', e => {
    if (auto || e.target.closest('#mus')) return;
    auto = true; startMusic();
  }, true);
  return api;
})();
