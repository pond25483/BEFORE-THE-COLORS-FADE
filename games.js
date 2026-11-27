window.Games = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const canvas = (w, h) => { const c = el('canvas'); c.width = w; c.height = h; return c; };
  const rand = (a, b) => a + Math.random() * (b - a);
  let stopFn = null;

  /* ---------------- mg1 · สวนสีเทา ---------------- */
  function flowers(box, done) {
    const COLORS = ['#ff6f91', '#ffc34d', '#7fd1ff', '#c9a7ff', '#ff9a5c', '#8ee06b'];
    const garden = el('div', 'garden'), meter = el('p', 'meter', `ดอกไม้ที่คืนสี 0 / ${COLORS.length}`);
    let n = 0;
    COLORS.forEach((c, i) => {
      const b = el('button', 'fl'); b.type = 'button';
      b.style.setProperty('--c', c);
      b.innerHTML = '<b>✿</b><i></i>';
      b.onclick = () => {
        if (b.classList.contains('on')) return;
        b.classList.add('on'); SFX.pop(n);
        meter.textContent = `ดอกไม้ที่คืนสี ${++n} / ${COLORS.length}`;
        if (n === COLORS.length) done();
      };
      garden.append(b);
    });
    box.append(garden, meter);
  }

  /* ---------------- mg2 · หมอกแห่งการลืม (ไม่โชว์ %, ขึ้นข้อความเมื่อเสร็จ) ---------------- */
  function fog(box, done) {
    const W = 320, H = 400, CELL = 18, cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
    const wrap = el('div', 'fogwrap'), base = canvas(W, H), top = canvas(W, H), meter = el('p', 'meter', 'เช็ดหมอกตรงนี้');
    const bg = base.getContext('2d'), g = top.getContext('2d');

    // วาดเมืองสีสันด้านล่าง
    const sky = bg.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#3b2b8f'); sky.addColorStop(.6, '#e0709a'); sky.addColorStop(1, '#ffb36b');
    bg.fillStyle = sky; bg.fillRect(0, 0, W, H);
    const walls = ['#f2a65a', '#e0577d', '#49b6c8', '#8fd36a', '#f5c84a', '#b583ff'];
    for (let i = 0; i < 6; i++) {
      const w = 42, h = 48 + (i * 15) % 30, x = 14 + i * 50, gy = H * .82;
      bg.fillStyle = walls[i]; bg.fillRect(x, gy - h, w, h);
    }
    bg.fillStyle = '#4a3270'; bg.fillRect(0, H * .82, W, H * .18);

    // วาดชั้นหมอก
    g.fillStyle = '#7c7c94'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 36; i++) {
      const x = rand(0, W), y = rand(0, H), r = rand(30, 80);
      const p = g.createRadialGradient(x, y, 0, x, y, r);
      p.addColorStop(0, 'rgba(255,255,255,.15)'); p.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = p; g.fillRect(x - r, y - r, r * 2, r * 2);
    }

    top.className = 'fogtop';
    wrap.append(base, top); box.append(wrap, meter);

    const seen = new Uint8Array(cols * rows);
    let cleared = 0, last = null, drawing = false, finished = false;
    const pos = e => { const r = top.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };

    function wipe(a, b) {
      g.globalCompositeOperation = 'destination-out'; g.lineCap = 'round'; g.lineWidth = 60;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      for (let cy = Math.max(0, Math.floor((b.y - 28) / CELL)); cy <= Math.min(rows - 1, Math.floor((b.y + 28) / CELL)); cy++)
        for (let cx = Math.max(0, Math.floor((b.x - 28) / CELL)); cx <= Math.min(cols - 1, Math.floor((b.x + 28) / CELL)); cx++) {
          const i = cy * cols + cx;
          if (!seen[i] && Math.hypot(cx * CELL - b.x, cy * CELL - b.y) < 28) { seen[i] = 1; cleared++; }
        }
      if (cleared / (cols * rows * .85) >= CONFIG.FOG_CLEAR_TARGET && !finished) {
        finished = true;
        top.style.opacity = 0;
        top.style.pointerEvents = 'none';
        meter.textContent = 'หมอกได้หายไปแล้ว';
        done();
      }
    }
    top.onpointerdown = e => { drawing = true; top.setPointerCapture(e.pointerId); last = pos(e); wipe(last, last); };
    top.onpointermove = e => { if (drawing) { const p = pos(e); wipe(last, p); last = p; } };
    top.onpointerup = () => { drawing = false; };
  }

  /* ---------------- mg3 · ลากเส้นจากตัวเราไปหาหอคอย (หลบดาว) ---------------- */
  function path(box, done) {
    const W = 320, H = 400;
    const start = { x: 160, y: 356, r: 22 }, goal = { x: 160, y: 46, r: 26 };
    const stars = [[100, 290, 32], [225, 265, 36], [135, 200, 30], [235, 150, 32], [85, 125, 34]];
    const cv = canvas(W, H), g = cv.getContext('2d'), meter = el('p', 'meter', 'ลากเส้นจากตัวเราหลบดวงดาวไปหาหอคอย');
    cv.className = 'pathcv'; box.append(cv, meter);

    const drawStar = (x, y, r, fill, stroke) => {
      g.save(); g.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * .45, a = i * Math.PI / 5 - Math.PI / 2;
        g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      }
      g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.stroke(); }
      g.restore();
    };

    const drawPlayer = (x, y) => {
      g.fillStyle = '#ffd88a'; g.beginPath(); g.arc(x, y - 8, 7, 0, 7); g.fill(); // หัว
      g.beginPath(); g.moveTo(x - 11, y + 14); g.quadraticCurveTo(x, y - 1, x + 11, y + 14); g.fill(); // ลำตัว
    };

    const drawTower = (x, y) => {
      g.fillStyle = '#f2cf8e';
      g.fillRect(x - 10, y - 8, 20, 24);
      g.beginPath(); g.moveTo(x - 14, y - 8); g.lineTo(x, y - 24); g.lineTo(x + 14, y - 8); g.fill();
      g.fillStyle = '#fff9d6'; g.beginPath(); g.arc(x, y + 2, 4, 0, 7); g.fill();
    };

    let pts = [], drawing = false, finished = false, raf;
    const hit = (x, y) => stars.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r * .78);
    const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };

    function frame() {
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#1d1650'); sky.addColorStop(1, '#3d2a78');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);

      stars.forEach(([x, y, r]) => drawStar(x, y, r, '#2c225a', 'rgba(242,207,142,.65)'));
      drawTower(goal.x, goal.y);
      drawPlayer(start.x, start.y);

      if (pts.length > 1) {
        g.strokeStyle = '#f2cf8e'; g.lineWidth = 5; g.lineCap = 'round';
        g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p.x, p.y)); g.stroke();
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    cv.onpointerdown = e => {
      if (finished) return; const p = pos(e);
      if (Math.hypot(p.x - start.x, p.y - start.y) > start.r + 14) { meter.textContent = 'เริ่มลากจากตัวเราด้านล่างนะ'; return; }
      cv.setPointerCapture(e.pointerId); drawing = true; pts = [p];
    };
    cv.onpointermove = e => {
      if (!drawing) return;
      const p = pos(e), a = pts[pts.length - 1], n = Math.max(1, Math.ceil(Math.hypot(p.x - a.x, p.y - a.y) / 3));
      for (let i = 1; i <= n; i++) {
        const q = { x: a.x + (p.x - a.x) * i / n, y: a.y + (p.y - a.y) * i / n };
        if (hit(q.x, q.y)) { drawing = false; pts = []; SFX.fail(); meter.textContent = 'ชนดวงดาวแล้ว ลองลากใหม่อีกครั้ง'; return; }
        pts.push(q);
        if (Math.hypot(q.x - goal.x, q.y - goal.y) < goal.r) { finished = drawing = false; meter.textContent = 'เดินทางถึงหอคอยแล้ว!'; done(); return; }
      }
    };
    cv.onpointerup = () => { if (drawing && !finished) { drawing = false; pts = []; meter.textContent = 'ปล่อยมือก่อนถึงหอคอย ลองใหม่นะ'; } };
    return () => cancelAnimationFrame(raf);
  }

  /* ---------------- mg4 · แสงหิ่งห้อย (เฉพาะสัญลักษณ์ + สีสันของคุณพร้อมแล้ว) ---------------- */
  function wisps(box, done) {
    const N = CONFIG.WISP_COUNT, COLORS = ['#ff8fb0', '#ffd86b', '#7fe0ff', '#c9a7ff'];
    const arena = el('div', 'arena'), frame = el('div', 'cardframe'), meter = el('p', 'meter');
    frame.innerHTML = '<div class="cardface"><b>✦</b><span class="cfs">สีสันของคุณพร้อมแล้ว</span></div>';
    arena.append(frame); box.append(arena, meter);

    const list = [], timers = []; let got = 0, raf, prev = performance.now();
    const say = () => { meter.textContent = `แสงที่รวบรวมได้ ${got} / ${N}`; }; say();

    for (let i = 0; i < N; i++) {
      const b = el('button', 'wisp'); b.type = 'button'; b.style.setProperty('--c', COLORS[i % 4]);
      const w = { b, x: rand(.12, .88), y: rand(.12, .88), vx: rand(-.1, .1), vy: rand(-.1, .1), ph: rand(0, 6) };
      b.onclick = () => {
        if (w.got) return; w.got = true; got++; SFX.pop(got); say();
        b.classList.add('got'); b.style.left = rand(34, 66) + '%'; b.style.top = rand(26, 74) + '%';
        frame.style.setProperty('--k', got / N);
        if (got === N) {
          timers.push(setTimeout(() => { arena.classList.add('lit'); frame.classList.add('lit'); SFX.reveal(); }, 1000));
          timers.push(setTimeout(done, 2400));
        }
      };
      arena.append(b); list.push(w);
    }
    function tick(now) {
      const dt = Math.min(.05, (now - prev) / 1000); prev = now;
      list.forEach(w => {
        if (w.got) return;
        w.x = Math.min(.92, Math.max(.08, w.x + (w.vx + Math.sin(now / 700 + w.ph) * .03) * dt));
        w.y = Math.min(.92, Math.max(.08, w.y + (w.vy + Math.cos(now / 900 + w.ph) * .03) * dt));
        w.b.style.left = w.x * 100 + '%'; w.b.style.top = w.y * 100 + '%';
      });
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); timers.forEach(clearTimeout); };
  }

  const GAMES = [flowers, fog, path, wisps];
  function stop() { if (stopFn) { stopFn(); stopFn = null; } }
  function start(n) {
    stop();
    const sec = $('#mg' + n), box = $('.game', sec);
    sec.classList.remove('done'); box.textContent = '';
    stopFn = GAMES[n - 1](box, () => { if (!sec.classList.contains('done')) { sec.classList.add('done'); SFX.win(); } }) || null;
  }
  return { start, stop };
})();