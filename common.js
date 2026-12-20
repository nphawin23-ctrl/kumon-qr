/* ใช้ร่วมกันทุกหน้า: เชื่อม Supabase, เข้าสู่ระบบ, เลือกสาขา, บอร์ดสถานะ */
(function () {
  const CFG = window.KQR_CONFIG;
  const db = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true },
  });

  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function deviceId() {
    let id = localStorage.getItem('kqr.deviceId');
    if (!id) {
      id = 'dev-' + Math.random().toString(36).slice(2, 10);
      localStorage.setItem('kqr.deviceId', id);
    }
    return id;
  }

  // ---------- เข้าสู่ระบบ ----------
  function loginForm() {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.className = 'overlay';
      wrap.innerHTML = `
        <form class="card login">
          <h2>เข้าสู่ระบบ</h2>
          <p class="muted">ใช้บัญชีของสาขา (ครั้งเดียว เครื่องนี้จะจำไว้)</p>
          <label>อีเมล<input name="email" type="email" autocomplete="username" required></label>
          <label>รหัสผ่าน<input name="password" type="password" autocomplete="current-password" required></label>
          <div class="msg err" hidden></div>
          <button type="submit" class="primary">เข้าสู่ระบบ</button>
        </form>`;
      document.body.appendChild(wrap);
      const form = $('form', wrap);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const msg = $('.msg', wrap);
        msg.hidden = true;
        const { error } = await db.auth.signInWithPassword({
          email: form.email.value.trim(), password: form.password.value,
        });
        if (error) { msg.textContent = 'เข้าสู่ระบบไม่สำเร็จ: ' + error.message; msg.hidden = false; return; }
        wrap.remove();
        resolve();
      });
    });
  }

  // คืนค่า { id, code, name, role } ของสาขาที่ใช้งาน
  async function init({ requireAdmin = false } = {}) {
    const { data: { session } } = await db.auth.getSession();
    if (!session) await loginForm();

    const { data: branches, error } = await db.rpc('my_branches');
    if (error) throw error;
    if (!branches || !branches.length) {
      fatal('บัญชีนี้ยังไม่ได้ผูกกับสาขาใด กรุณาติดต่อผู้ดูแลระบบ');
      throw new Error('no branch');
    }
    let branch = branches[0];
    if (branches.length > 1) {
      const saved = localStorage.getItem('kqr.branch');
      branch = branches.find((b) => b.branch_id === saved) || (await pickBranch(branches));
    }
    localStorage.setItem('kqr.branch', branch.branch_id);
    const info = { id: branch.branch_id, code: branch.code, name: branch.name, role: branch.role };
    if (requireAdmin && info.role !== 'admin') {
      fatal('หน้านี้สำหรับผู้ดูแล (admin) เท่านั้น');
      throw new Error('not admin');
    }
    document.querySelectorAll('[data-branch-name]').forEach((el) => (el.textContent = CFG.SCHOOL_NAME || info.name));
    document.querySelectorAll('[data-branch-sub]').forEach((el) => (el.textContent = info.name));
    return info;
  }

  function pickBranch(branches) {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.className = 'overlay';
      wrap.innerHTML = `<div class="card login"><h2>เลือกสาขา</h2>${branches
        .map((b, i) => `<button class="primary" data-i="${i}">${esc(b.name)}</button>`).join('')}</div>`;
      document.body.appendChild(wrap);
      wrap.addEventListener('click', (e) => {
        const i = e.target.dataset.i;
        if (i === undefined) return;
        wrap.remove();
        resolve(branches[+i]);
      });
    });
  }

  function fatal(text) {
    const wrap = document.createElement('div');
    wrap.className = 'overlay';
    wrap.innerHTML = `<div class="card login"><h2>ใช้งานไม่ได้</h2><p>${esc(text)}</p>
      <button class="primary" id="kqr-logout">ออกจากระบบ</button></div>`;
    document.body.appendChild(wrap);
    $('#kqr-logout', wrap).onclick = logout;
  }

  async function logout() {
    await db.auth.signOut();
    localStorage.removeItem('kqr.branch');
    location.reload();
  }

  // ---------- บอร์ดสถานะ (ใช้ทั้งหน้าสแกนและหน้าบอร์ด) ----------
  // opts: { branchId, render(rows), onError(err) }
  function watchPresence({ branchId, render, onError }) {
    let rows = [];
    let pending = null;

    async function refresh() {
      const { data, error } = await db.rpc('get_presence', { p_branch: branchId });
      if (error) { onError && onError(error); return; }
      rows = data || [];
      render(rows);
    }
    const refreshSoon = () => {           // รวมหลาย event ที่มาพร้อมกันเป็นครั้งเดียว
      clearTimeout(pending);
      pending = setTimeout(refresh, 300);
    };

    db.channel('presence-' + branchId)
      .on('postgres_changes',
          { event: '*', schema: 'public', table: 'presence', filter: 'branch_id=eq.' + branchId },
          refreshSoon)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'presence' }, refreshSoon)
      .subscribe();

    setInterval(() => render(rows), 15000);   // อัปเดตตัวเลขนาทีบนจอ (ไม่เรียกเซิร์ฟเวอร์)
    setInterval(refresh, 60000);              // สำรอง กรณี realtime หลุด
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    refresh();
    return { refresh };
  }

  function minutesSince(ts) {
    return Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 60000));
  }

  function splitRooms(rows) {
    const out = {};
    Object.keys(CFG.ROOMS).forEach((r) => (out[r] = []));
    rows.forEach((r) => {
      const room = (CFG.SUBJECTS[r.subject] || {}).room;
      if (room && out[room]) out[room].push(r);
    });
    Object.values(out).forEach((list) => list.sort((a, b) => new Date(a.since) - new Date(b.since)));
    return out;
  }

  function fmtTime(ts) {
    return new Date(ts).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
  }

  // ---------- สรุปครู: อยู่ในห้องตอนนี้ / โควตาทั้งหมด ----------
  // roomRows = เด็กในห้องนี้ตอนนี้, quota = [{subject, teacher, total}]
  function teacherStats(room, roomRows, quota) {
    // สาขาที่ยังไม่มีข้อมูลครูเลย -> ไม่ต้องแสดงแถบครู (ไม่ขึ้น "ไม่ระบุครู")
    if (!(quota || []).length && !roomRows.some((r) => (r.teacher || '').trim())) return [];
    const map = {};
    const get = (t) => (map[t] = map[t] || { teacher: t, now: 0, total: 0 });
    (quota || []).forEach((q) => {
      if ((CFG.SUBJECTS[q.subject] || {}).room === room) get(q.teacher).total += q.total;
    });
    roomRows.forEach((r) => get((r.teacher || '').trim() || 'ไม่ระบุครู').now++);
    return Object.values(map)
      .filter((x) => x.teacher !== 'ไม่ระบุครู' || x.now > 0)
      .sort((a, b) => (a.teacher === 'ไม่ระบุครู') - (b.teacher === 'ไม่ระบุครู') || b.now - a.now || b.total - a.total);
  }
  function teacherBarHtml(stats) {
    // แสดงเฉพาะจำนวนเด็กที่อยู่ในห้องตอนนี้ (ไม่แสดงจำนวนทั้งหมด และซ่อนครูที่ไม่มีเด็กในห้อง)
    return stats.filter((x) => x.now > 0)
      .map((x) => `<span class="tstat">${esc(x.teacher)} <b>${x.now}</b></span>`).join('');
  }

  window.KQR = { db, CFG, $, esc, init, logout, deviceId, watchPresence, minutesSince, splitRooms, fmtTime,
                 teacherStats, teacherBarHtml };
})();
