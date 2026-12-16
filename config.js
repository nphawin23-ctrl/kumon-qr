// ============================================================
// ตั้งค่าระบบ  (แก้ไฟล์นี้ไฟล์เดียวก่อนนำขึ้นเว็บ)
// ค่าทั้งสองอยู่ที่ Supabase > Project Settings > API
//   - Project URL
//   - anon public key   (เปิดเผยได้ ข้อมูลถูกป้องกันด้วยสิทธิ์ของแต่ละบัญชี)
// ห้ามใส่ service_role key ในไฟล์นี้เด็ดขาด
// ============================================================
window.KQR_CONFIG = {
  SUPABASE_URL: 'https://pmutwvfozhzcnaggyuxy.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_wNYVEGFOAQBwH89eja-Evg_rEzFNokc',

  // ชื่อที่แสดงบนหัวหน้าจอ (ถ้าเว้นว่าง จะใช้ชื่อสาขาจากฐานข้อมูล)
  SCHOOL_NAME: 'Kumon',

  // วิชาและห้อง
  SUBJECTS: {
    MATH: { label: 'เลข',      room: 'math' },
    EFL:  { label: 'อังกฤษ',   room: 'lang' },
    TRP:  { label: 'ไทย',      room: 'lang' },
  },
  ROOMS: {
    math: 'ห้องเลข (MATH)',
    lang: 'ห้องภาษา (EFL + TRP)',
  },
};
