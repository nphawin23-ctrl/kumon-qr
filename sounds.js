// ============================================================
// เสียงตอนสแกน แยกตามเทศกาล (สร้างด้วย Web Audio ทั้งหมด ไม่ใช้ไฟล์เสียง)
//   KQR_SOUND.play(audioCtx, 'in' | 'out' | 'err')
//   ธีมเลือกเองตามวันที่ หรือบังคับได้ที่ KQR_CONFIG.SOUND_THEME
//   ('auto' | 'normal' | 'christmas' | 'newyear' | 'songkran' | 'halloween' | 'off')
// ============================================================
(function () {
  // ช่วงวันที่ของแต่ละเทศกาล [เดือน, วัน] ถึง [เดือน, วัน] (รวมวันสุดท้าย)
  const SEASONS = [
    { theme: 'halloween', from: [10, 25], to: [10, 31] },
    { theme: 'christmas', from: [12, 15], to: [12, 27] },
    { theme: 'newyear',   from: [12, 28], to: [1, 3] },
    { theme: 'songkran',  from: [4, 10],  to: [4, 16] },
  ];
  const NAMES = { normal: 'ปกติ', christmas: 'คริสต์มาส', newyear: 'ปีใหม่', songkran: 'สงกรานต์', halloween: 'ฮาโลวีน', off: 'ปิดเสียง' };

  function themeFor(date) {
    const d = date || new Date();
    const v = (d.getMonth() + 1) * 100 + d.getDate();
    for (const s of SEASONS) {
      const a = s.from[0] * 100 + s.from[1], b = s.to[0] * 100 + s.to[1];
      if (a <= b ? v >= a && v <= b : v >= a || v <= b) return s.theme;   // ช่วงข้ามปี
    }
    return 'normal';
  }
  function currentTheme() {
    const forced = (window.KQR_CONFIG && window.KQR_CONFIG.SOUND_THEME) || 'auto';
    return forced === 'auto' ? themeFor() : forced;
  }

  // ---------- เครื่องมือสร้างเสียง ----------
  function kit(ac, volume) {
    const out = ac.createGain(); out.gain.value = volume; out.connect(ac.destination);
    const T = ac.currentTime + 0.01;
    // เสียงโทนเดียว มี attack/decay
    function tone(f, t0, len, o = {}) {
      const osc = ac.createOscillator(), g = ac.createGain();
      osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, T + t0);
      if (o.glide) osc.frequency.exponentialRampToValueAtTime(o.glide, T + t0 + len);
      if (o.vib) {   // สั่นแบบเธเรมิน
        const l = ac.createOscillator(), lg = ac.createGain();
        l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg); lg.connect(osc.frequency);
        l.start(T + t0); l.stop(T + t0 + len + .05);
      }
      const peak = o.gain == null ? 1 : o.gain, att = o.att || .005;
      g.gain.setValueAtTime(0.0001, T + t0);
      g.gain.exponentialRampToValueAtTime(peak, T + t0 + att);
      if (o.hold) g.gain.setValueAtTime(peak, T + t0 + len - .06);
      g.gain.exponentialRampToValueAtTime(0.0001, T + t0 + len);
      osc.connect(g); g.connect(o.dest || out);
      osc.start(T + t0); osc.stop(T + t0 + len + .02);
    }
    // ระฆัง: ฮาร์มอนิกแบบระฆังจริง ดังแล้วค่อย ๆ จาง
    function bell(f, t0, len = 1.2, gain = .5) {
      [[1, 1], [2, .5], [2.76, .35], [5.4, .18], [8.93, .08]].forEach(([r, a], i) =>
        tone(f * r, t0, len / (1 + i * .6), { gain: gain * a, att: .002 }));
    }
    // กระดิ่งเลื่อน (sleigh bells): เสียงซ่าความถี่สูงสั้น ๆ
    let noiseBuf;
    function jingle(t0, gain = .35) {
      noiseBuf = noiseBuf || (() => {
        const b = ac.createBuffer(1, ac.sampleRate * .3, ac.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b;
      })();
      const s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noiseBuf; bp.type = 'bandpass'; bp.frequency.value = 7500; bp.Q.value = 6;
      g.gain.setValueAtTime(gain, T + t0); g.gain.exponentialRampToValueAtTime(0.0001, T + t0 + .18);
      s.connect(bp); bp.connect(g); g.connect(out); s.start(T + t0); s.stop(T + t0 + .2);
      [5200, 6900].forEach((f) => tone(f, t0, .12, { gain: gain * .15, att: .001 }));
    }
    // ก้องแบบห้องโล่ง (ใช้กับเสียงหลอน)
    function echo(delay = .22, fb = .45) {
      const d = ac.createDelay(1), f = ac.createGain(), lp = ac.createBiquadFilter();
      d.delayTime.value = delay; f.gain.value = fb; lp.type = 'lowpass'; lp.frequency.value = 1800;
      d.connect(lp); lp.connect(f); f.connect(d); lp.connect(out);
      const inp = ac.createGain(); inp.connect(out); inp.connect(d); return inp;
    }
    return { tone, bell, jingle, echo, out };
  }

  // ---------- เสียงแต่ละธีม ----------
  // หลักเดียวกันทุกธีม: เข้า = ขึ้น, ออก = ลง, ผิดพลาด = เสียงต่ำ
  const THEMES = {
    normal: {
      in(k)  { k.tone(880, 0, .12, { hold: 1 }); k.tone(1175, .14, .12, { hold: 1 }); },
      out(k) { k.tone(1175, 0, .12, { hold: 1 }); k.tone(880, .14, .12, { hold: 1 }); },
      err(k) { k.tone(220, 0, .4, { hold: 1 }); },
    },
    christmas: {   // ระฆังกับกระดิ่งเลื่อน
      in(k)  { k.jingle(0); k.jingle(.09, .25); k.bell(1047, .02); k.bell(1319, .2); k.bell(1568, .38, 1.4); },
      out(k) { k.jingle(0); k.jingle(.09, .25); k.bell(1568, .02); k.bell(1319, .2); k.bell(1047, .38, 1.4); },
      err(k) { k.bell(262, 0, 1.2, .7); k.bell(247, .3, 1.2, .7); },
    },
    newyear: {     // แตรฉลอง + ประกายวิบวับ
      in(k)  { [523, 659, 784].forEach((f, i) => k.tone(f, i * .09, .14, { type: 'square', gain: .25, hold: 1 }));
               k.tone(1047, .27, .4, { type: 'square', gain: .25 }); [2093, 2637, 3136, 2637].forEach((f, i) => k.tone(f, .3 + i * .06, .25, { gain: .2 })); },
      out(k) { [1047, 784, 659].forEach((f, i) => k.tone(f, i * .09, .14, { type: 'square', gain: .25, hold: 1 }));
               k.tone(523, .27, .4, { type: 'square', gain: .25 }); [3136, 2637, 2093].forEach((f, i) => k.tone(f, .3 + i * .06, .25, { gain: .2 })); },
      err(k) { k.tone(196, 0, .45, { type: 'square', gain: .25, hold: 1 }); },
    },
    songkran: {    // หยดน้ำ "ป๊อก"
      in(k)  { k.tone(600, 0, .12, { glide: 1400, gain: .9 }); k.tone(900, .15, .14, { glide: 2000, gain: .9 }); k.tone(1300, .32, .16, { glide: 2600, gain: .7 }); },
      out(k) { k.tone(1300, 0, .12, { glide: 2600, gain: .7 }); k.tone(900, .15, .14, { glide: 2000, gain: .9 }); k.tone(500, .32, .2, { glide: 1100, gain: .9 }); },
      err(k) { k.tone(300, 0, .35, { glide: 140, gain: .9 }); },
    },
    halloween: {   // เสียงผีหลอน (สั่น + ก้อง)
      in(k)  { const e = k.echo(); k.tone(330, 0, .9, { glide: 880, vib: [6, 18], att: .15, gain: .6, dest: e });
               k.tone(415, 0, .9, { glide: 1047, vib: [5, 14], att: .15, gain: .25, dest: e }); },
      out(k) { const e = k.echo(); k.tone(880, 0, .9, { glide: 294, vib: [6, 18], att: .1, gain: .6, dest: e });
               k.tone(1047, 0, .9, { glide: 349, vib: [5, 14], att: .1, gain: .25, dest: e }); },
      err(k) { const e = k.echo(.3, .4); k.tone(110, 0, .7, { type: 'sawtooth', glide: 82, vib: [4, 6], gain: .35, dest: e });
               k.tone(116, 0, .7, { type: 'sawtooth', glide: 87, gain: .25, dest: e }); },
    },
  };

  function play(ac, kind, theme, volume = .25) {
    try {
      if (!ac) return;
      if (ac.state !== 'running') ac.resume();
      const t = theme || currentTheme();
      if (t === 'off') return;
      const set = THEMES[t] || THEMES.normal;
      (set[kind] || set.err)(kit(ac, volume));
    } catch (_) {}
  }

  window.KQR_SOUND = { play, themeFor, currentTheme, SEASONS, NAMES, THEMES: Object.keys(THEMES) };
})();
