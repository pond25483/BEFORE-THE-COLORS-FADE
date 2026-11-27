/* =====================================================================
   app.js — ตัวควบคุมหลักของเว็บ (ลำดับไฟล์: config.js → sfx.js → games.js → app.js)
   1) route()          ทุกครั้งที่เปลี่ยนหน้า: เลื่อนขึ้นบนสุด, เริ่ม/หยุดมินิเกม, รีเซ็ตเมื่อกลับหน้าแรก
   2) ตัวช่วยบัตรผ่าน   จำกัดข้อ 6 เลือกได้ 2, ข้อ 8 "ยังไม่เคยเลย", กดซ้ำเพื่อยกเลิก
   3) หน้าสรุปบัตรผ่าน  fillTicket()  และส่งข้อมูล sendProfile()
   4) หน้าผลลัพธ์      revealResult() พลิกการ์ดบุคลิกอัตโนมัติ + ปุ่มแชร์ / รับข่าว
   ===================================================================== */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const quiz = $('#quiz'), tip = $('#tip');
  let tipTimer, revealTimer;

  /* ---------- ข้อความแจ้งเตือนเล็ก ๆ ---------- */
  function say(msg) {
    tip.textContent = msg; tip.classList.add('on');
    clearTimeout(tipTimer); tipTimer = setTimeout(() => tip.classList.remove('on'), 2400);
  }

  /* ---------- 2) ตัวช่วยบัตรผ่านนักเดินทาง ---------- */
  quiz.addEventListener('submit', e => e.preventDefault());          // กด Enter ในช่องพิมพ์แล้วหน้าไม่รีเฟรช
  document.addEventListener('change', e => {
    const i = e.target;
    if (i.name === 'pf-why' && $$('input[name=pf-why]:checked').length > 2) {
      i.checked = false; say('เลือกได้สูงสุด 2 ข้อ');                  // ข้อ 6: เลือกได้สูงสุด 2 ข้อ
    }
    if (i.name === 'pf-made') {                                      // ข้อ 8: "ยังไม่เคยเลย" ใช้ร่วมกับข้ออื่นไม่ได้
      const none = $('input[name=pf-made][value="ยังไม่เคยเลย"]');
      if (i === none && i.checked) $$('input[name=pf-made]').forEach(x => { if (x !== none) x.checked = false; });
      else if (i !== none && i.checked) none.checked = false;
    }
  });
  let wasChecked = null;                                             // กดตัวเลือกข้อเดียวซ้ำ = ยกเลิกคำตอบ
  document.addEventListener('pointerdown', e => {
    const chip = e.target.closest && e.target.closest('.chip'), r = chip && chip.querySelector('input[type=radio]');
    wasChecked = r && r.checked ? r : null;
  }, true);
  document.addEventListener('click', e => {
    if (wasChecked && e.target === wasChecked) { const r = wasChecked; setTimeout(() => { r.checked = false; }, 0); wasChecked = null; }
  }, true);

  /* ---------- 3) หน้าสรุปบัตรผ่าน / ส่งข้อมูล ---------- */
  const val = n => { const x = quiz.elements[n]; return x && x.value ? x.value.trim() : ''; };
  const many = n => $$(`input[name="${n}"]:checked`).map(x => x.value);
  const CONTACTS = { 'LINE': 'line', 'อีเมล': 'email', 'Facebook': 'fb', 'Instagram': 'ig', 'โทรศัพท์': 'tel' };

  function winners() {                                               // การ์ดที่คะแนนสูงสุด (การ์ดที่ซ่อนจะมี max-height = 0)
    return $$('.slot').filter(s => parseFloat(getComputedStyle(s).maxHeight) > 0).map(s => {
      const t = $('.det h3', s), th = $('.det .th', s);
      return (t ? t.textContent : '') + (th ? ' · ' + th.textContent : '');
    });
  }
  function fillTicket() {                                            // ใส่ข้อมูลลงตั๋วใน #stamp (ใช้ textContent กันโค้ดแปลกปลอม)
    const rows = [['ชื่อเล่น', val('pf-nick')], ['ชั้น', val('pf-grade')], ['สาย', val('pf-track')], ['จังหวัด', val('pf-prov')],
      ['รู้จักคณะจาก', val('pf-src')], ['เลือกคณะเพราะ', many('pf-why').join(', ')], ['ขั้นการเลือกคณะ', val('pf-step')],
      ['งานสร้างสรรค์', many('pf-made').join(', ')]];
    many('pf-news').forEach(ch => rows.push(['ข่าวสารทาง ' + ch, val('pf-ct-' + CONTACTS[ch])]));
    const dl = $('#tkl'); dl.textContent = '';
    const filled = rows.filter(r => r[1] || r[0].startsWith('ข่าวสาร'));
    if (!filled.length) filled.push(['นักเดินทาง', 'ผู้ไม่ประสงค์ออกนาม']);
    filled.forEach(([k, v]) => {
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = k; dd.textContent = v || '—'; dl.append(dt, dd);
    });
  }
  async function sendProfile(source) {                               // รวมคำตอบ pf-* / rn-* แล้วส่งไป CONFIG.ENDPOINT
    const data = { source, time: new Date().toISOString(), result: winners() };
    for (const [k, v] of new FormData(quiz).entries()) if ((k.startsWith('pf-') || k.startsWith('rn-')) && v) (data[k] = data[k] || []).push(v);
    if (!CONFIG.ENDPOINT) { console.info('[profile · โหมดทดสอบ]', data); return false; }
    try { await fetch(CONFIG.ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(data) }); return true; }
    catch (e) { return false; }
  }

  /* ---------- 4) หน้าผลลัพธ์ ---------- */
  $$('.slot').forEach(s => {                                         // ปุ่มเลื่อนลงไปอ่านรายละเอียดสาขา
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'seeBr'; b.textContent = 'ดูสาขาที่ตรงกับคุณ ↓';
    b.addEventListener('click', () => $('.det', s).scrollIntoView({ behavior: 'smooth', block: 'start' }));
    $('.cardwrap', s).after(b);
  });
  function revealResult() {                                          // ให้ภาพบุคลิกขึ้นก่อน: รอแป๊บแล้วพลิกการ์ดอัตโนมัติ
    $$('.fc').forEach(c => { c.checked = false; });
    clearTimeout(revealTimer);
    revealTimer = setTimeout(() => {
      $$('.slot').forEach(s => { if (parseFloat(getComputedStyle(s).maxHeight) > 0) { $('.fc', s).checked = true; SFX.reveal(); } });
    }, 900);
  }
  $('#sendNews').addEventListener('click', async () => {
    const ok = await sendProfile('result-news');
    say(ok ? 'ส่งให้คณะเรียบร้อยแล้ว' : CONFIG.ENDPOINT ? 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง' : 'โหมดทดสอบ: ยังไม่ได้ตั้งปลายทางรับข้อมูล');
  });
  $('#shareBtn').addEventListener('click', async () => {
    const text = 'ฉันได้การ์ด ' + (winners().join(' และ ') || 'สีสันของตัวเอง') + ' จาก Before the Colors Fade — มาหาสีสันของคุณกัน';
    const url = CONFIG.SHARE_URL || location.href.split('#')[0];
    try {
      if (navigator.share) await navigator.share({ title: document.title, text, url });
      else { await navigator.clipboard.writeText(text + ' ' + url); say('คัดลอกข้อความแล้ว ส่งต่อให้เพื่อนได้เลย'); }
    } catch (e) { /* ผู้ใช้ยกเลิกการแชร์ */ }
  });

  /* ---------- 1) ตัวสลับหน้า ---------- */
  function route(first) {
    const h = location.hash, mg = h.match(/^#mg(\d)$/);
    window.scrollTo(0, 0);                                           // ทุกหน้าเริ่มแสดงจากด้านบนเสมอ
    Games.stop(); clearTimeout(revealTimer);
    if (h === '' || h === '#hero') quiz.reset();                      // กลับหน้าแรก = ล้างทุกคำตอบ มินิเกม และการ์ดที่พลิกไว้
    if (mg) Games.start(+mg[1]);
    if (h === '#stamp') { fillTicket(); if (!first) sendProfile('passport'); }
    if (h === '#result') revealResult();
  }
  window.addEventListener('hashchange', () => route(false));
  window.addEventListener('pageshow', () => { if (location.hash === '' || location.hash === '#hero') quiz.reset(); }); // รีเฟรช/ปุ่มย้อนกลับของเบราว์เซอร์
  route(true);
})();
