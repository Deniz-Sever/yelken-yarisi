// Yelken fiziği ve yarış kuralları. Çizimden bağımsızdır: Sim(cfg) kurulur, step(dt) ile ilerler.
// Koordinat: x = sağ (doğu), y = rüzgar üstü (kuzey). Pusula açıları derece, saat yönünde.
// rwa (gerçek rüzgar açısı) > 0 : rüzgar iskeleden (iskele kontra), < 0 : sancak kontra.
if (typeof module !== 'undefined') require('./yalikavak.js');
(function (root) {
  const RAD = Math.PI / 180, KN = 0.5144;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const sgn = v => (v < 0 ? -1 : 1);

  // main / spin: [rüzgar açısı, 12 knot rüzgarda tekne hızı (knot)]. Gerçeğe yakın, yaklaşık değerlerdir.
  // up / off: rüzgar şiddeti (TWS) 12 knottakine göre hızı kaç katına çıkarır; up orsada, off apaz ve pupada.
  // Orsada gövde hızı sınırlar, sert hava az şey katar; apaz ve pupada tekne kaymaya kalkar. Optimist'in pupası yayımlanmış GPS ölçümüne yakındır, ötekiler tahmindir.
  const TWS = [0, 2, 4, 8, 12, 16, 20, 25, 30];
  const BOATS = {
    optimist: { name: 'Optimist', L: 2.3, B: 1.13, turn: 55, acc: 2.6, crew: 1,
      up: [0, .27, .52, .85, 1, 1.07, 1.09, 1.05, .97], off: [0, .24, .47, .82, 1, 1.18, 1.4, 1.62, 1.7],
      main: [[30, 1], [40, 3], [48, 3.6], [60, 4.1], [90, 4.8], [110, 4.9], [135, 4.5], [160, 4], [180, 3.8]] },
    laser: { name: 'Laser', L: 4.2, B: 1.4, turn: 50, acc: 3, crew: 1,
      up: [0, .28, .54, .87, 1, 1.05, 1.07, 1.06, 1.02], off: [0, .2, .4, .73, 1, 1.35, 1.65, 1.9, 2],
      main: [[30, 1.5], [38, 4], [45, 4.9], [60, 5.7], [90, 7.2], [110, 7.6], [135, 6.8], [160, 5.7], [180, 5.2]] },
    '420': { name: '420', L: 4.2, B: 1.63, turn: 46, acc: 3, crew: 2,
      up: [0, .28, .53, .86, 1, 1.07, 1.11, 1.11, 1.06], off: [0, .2, .41, .73, 1, 1.31, 1.55, 1.73, 1.78], kite: 'sym',
      main: [[30, 1.6], [38, 4.1], [44, 4.9], [60, 5.8], [90, 7.2], [110, 7.4], [135, 6.2], [160, 5], [180, 4.6]],
      spin: [[60, 1.5], [75, 3.5], [90, 6.6], [105, 8.1], [120, 8.1], [140, 7.1], [160, 6.1], [180, 5.5]] },
    '470': { name: '470', L: 4.7, B: 1.69, turn: 43, acc: 3, crew: 2,
      up: [0, .28, .52, .85, 1, 1.1, 1.17, 1.19, 1.13], off: [0, .2, .41, .73, 1, 1.32, 1.58, 1.76, 1.8], kite: 'sym',
      main: [[30, 1.8], [37, 4.6], [43, 5.5], [60, 6.7], [90, 8.6], [110, 8.8], [135, 7.2], [160, 5.6], [180, 5.1]],
      spin: [[60, 1.6], [75, 4], [90, 7.8], [105, 9.6], [120, 9.4], [140, 8.2], [160, 6.9], [180, 6.2]] },
    '29er': { name: '29er', L: 4.45, B: 1.77, turn: 48, acc: 2.6, crew: 2,
      up: [0, .25, .47, .8, 1, 1.11, 1.17, 1.18, 1.12], off: [0, .2, .42, .74, 1, 1.22, 1.38, 1.48, 1.48], kite: 'asym',
      main: [[30, 1.8], [38, 5], [44, 6.3], [60, 8.5], [90, 11.5], [110, 11.5], [135, 8.5], [160, 6], [180, 5]],
      spin: [[60, 1.5], [75, 4], [95, 11], [115, 14], [130, 13.6], [142, 12], [160, 7.5], [180, 6]] },
    '49er': { name: '49er', L: 4.99, B: 2.9, turn: 42, acc: 2.8, crew: 2,
      up: [0, .25, .47, .8, 1, 1.1, 1.16, 1.17, 1.1], off: [0, .2, .45, .77, 1, 1.16, 1.27, 1.33, 1.3], kite: 'asym',
      main: [[28, 2], [36, 6.8], [42, 8.6], [60, 12], [90, 16], [110, 16], [135, 11.5], [160, 7.5], [180, 6]],
      spin: [[60, 2], [80, 5], [95, 14], [115, 19], [130, 18.5], [143, 16.5], [160, 10], [180, 7.5]] }
  };
  const gain = (B, tws) => B.acc * clamp(1.35 - tws * .029, .62, 1.3);          // hızlanma süresi (sn): sert havada tekne fırlar, hafifte ağır kalkar

  function lerpT(xs, ys, x) {
    if (x <= xs[0]) return ys[0];
    for (let i = 1; i < xs.length; i++) if (x <= xs[i])
      return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
    return ys[ys.length - 1];
  }
  // Catmull-Rom: eğri düğümlerde kırılmasın
  function curve(p, x) {
    const n = p.length;
    if (x < p[0][0]) return Math.max(0, p[0][1] * (1 - (p[0][0] - x) / 7));
    for (let i = 1; i < n; i++) if (x <= p[i][0]) {
      const a = p[i - 1], b = p[i], z = p[Math.max(0, i - 2)], c = p[Math.min(n - 1, i + 1)];
      const h = b[0] - a[0], t = (x - a[0]) / h;
      const m0 = (b[1] - z[1]) / (b[0] - z[0]) * h, m1 = (c[1] - a[1]) / (c[0] - a[0]) * h;
      const t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * m1;
    }
    return p[n - 1][1];
  }
  // Tekne hızı (knot). k: balonun açıklığı 0..1
  function polar(B, twa, tws, k) {
    twa = Math.abs(twa);
    let v = curve(B.main, twa);
    if (k > 0 && B.spin) v = v * (1 - k) + (twa < 60 ? Math.min(v * .35, 1.5) : curve(B.spin, twa)) * k;
    const mix = clamp((twa - 56) / 42, 0, 1);
    return v * (lerpT(TWS, B.up, tws) * (1 - mix) + lerpT(TWS, B.off, tws) * mix);
  }
  // VMG'si en iyi orsa ve pupa açıları (ve en hızlı açı)
  function best(B, tws, k) {
    let up = 45, u = 0, dn = 170, d = 0, fast = 90, f = 0;
    for (let a = 28; a <= 180; a += .5) {
      const v = polar(B, a, tws, a > 90 ? k : 0), c = v * Math.cos(a * RAD);
      if (a < 90 && c > u) { u = c; up = a; }
      if (a > 90 && -c > d) { d = -c; dn = a; }
      if (v > f) { f = v; fast = a; }
    }
    return { up, dn, vUp: u, vDn: d, fast };
  }

  // Iskota: trim, bumbanın açılabileceği en büyük açı (derece). Rotaya uyan açı trimFor; yelken rüzgarın gösterdiğinden fazla açılmaz.
  const SHEET = { min: 5, max: 85, in: 30, out: 48, ok: 5 };                         // al ve boşla hızı (derece/sn), kusursuz sayılan pay
  const trimFor = am => clamp((am - 32) * .62 + 7, SHEET.min, 82);
  const autoTrim = b => b.mode === 'vmg' || b.mode === 'turn' && b.keep === 'vmg';      // best VMG ıskotayı da ayarlar; düğme basılıyken oyuncunundur
  // [yaprak, boğulma]: fazla boş ıskotada yelken yapraklar, fazla sıkıda boğulur; 1 kayıpsız
  function trimPower(trim, am) {
    const w = trimFor(am), d = trim - w, free = Math.max(am * .95, w + 12);
    if (d > SHEET.ok) return [Math.max(.04, Math.sin(clamp((free - trim) / (free - w - SHEET.ok), 0, 1) * Math.PI / 2)), 1];
    return [1, d < -SHEET.ok ? 1 - .55 * Math.pow((-d - SHEET.ok) / 60, .8) : 1];
  }

  const NAMES = 'Ece,Kaan,Derya,Mert,Defne,Poyraz,Selin,Barış,Ada,Emir,Nehir,Tuna,Lara,Arda,Melis,Kerem,İpek,Ozan,Yelda,Cem,Su,Alp,Duru,Bora,Naz,Ege,Asya,Pelin,Can'.split(',');
  const NOGO = 33, PEN = 5, GUSTS = 3, PATH = 260;          // sağanak sayısı ve parkurun iki yanına uzanan yolu (m)

  // Sağanağın şekli 0..1: kenarı girintili, uçları incelen düzensiz leke. q gidiş yönünde, l enine (yarı boya bölünmüş), f lekeye özgü sayı.
  // sea.js aynı formülü kullanır.
  function shape(q, l, f) {
    const w = Math.max(.2, 1.05 - .5 * l * l + .16 * Math.sin(l * 5.3 + f * 1.7)), a = (q + .38 * Math.sin(l * 2.4 + f) + .13 * Math.sin(l * 7.9 + f * 2.3)) / w;
    return Math.exp(-Math.abs(a * a * a) - l * l * l * l);
  }

  class Sim {
    constructor(cfg) {
      this.cfg = Object.assign({ boat: '420', startMin: 1, wind: 12, count: 8, laps: 1 }, cfg);
      if (this.cfg.team) this.cfg.count = this.cfg.team * 2;
      const c = this.cfg, B = this.B = BOATS[c.boat];
      this.t = -(c.startIn || c.startMin * 60);
      this.clock = rnd(0, 300);
      this.events = [];
      this.tab = [0, 1].map(k => { const a = []; for (let w = 1; w <= 42; w++) a[w] = best(B, w, k); a[0] = a[1]; return a; });
      const bu = this.opt(c.wind, 0);
      const koy = root.YelkenKoy && root.YelkenKoy[c.place]; this.wall = koy ? koy.wallAt : null;      // gerçek koyda kıyı ve marina geçilmez
      const D = clamp(bu.vUp * KN * 115, 90, 620);
      this.half = Math.max(24, c.count * B.L * .75);
      this.mark = c.mark || { x: rnd(-15, 15), y: D };
      this.gateW = Math.max(13, B.L * 4);
      this.gateY = Math.min(55, D * .4);
      this.legs = c.laps > 1 ? ['up', 'gate', 'up', 'fin'] : ['up', 'fin'];
      this.legLen = this.legs.map((l, i) => l === 'up' ? (i ? D - this.gateY : D) : l === 'gate' ? D - this.gateY : D);
      const R = B.L > 3 ? 1 : .8;
      this.obst = [
        { x: this.mark.x, y: this.mark.y, r: R, id: 'T' }, { x: -this.half, y: 0, r: .6, id: 'pin' },
        { x: this.half + 2.6, y: -3.5, r: 2, id: 'rc' }, { x: this.half + 2.6, y: 0, r: 2, id: 'rc' }, { x: this.half + 2.6, y: 3.5, r: 1.7, id: 'rc' }];
      if (c.laps > 1) this.obst.push({ x: -this.gateW, y: this.gateY, r: R, id: 'gate' }, { x: this.gateW, y: this.gateY, r: R, id: 'gate' });
      this.gusts = Array.from({ length: GUSTS }, (_, i) => this.newGust((i + Math.random()) / GUSTS));
      this.boats = [];
      const slots = Array.from({ length: c.count }, (_, i) => -this.half + 6 + (i + .5) * (2 * this.half - 12) / c.count);
      const mine = Math.floor(c.count / 2);
      const names = NAMES.slice().sort(() => Math.random() - .5);
      for (let i = 0; i < c.count; i++) {
        const me = i === 0 && !c.watch, slot = i === 0 ? slots[mine] : slots[i <= mine ? i - 1 : i];
        const b = {
          id: i, me, human: me, team: c.team ? i % 2 : -1, name: me ? 'Sen' : names[(i + 28) % 29], x: slot + (me ? 0 : rnd(-6, 6)), y: me ? -48 : rnd(-95, -62),
          h: me ? 70 : rnd(0, 1) < .5 ? 80 : -80, v: me ? 1.5 : 1, rud: 0, sheet: 1, trim: me ? trimFor(70) : null, pull: 0, side: 1, spinOn: false, spin: 0,
          mode: 'hold', tgt: 0, leg: -1, ocs: false, w: 0, pen: 0, rot: 0, dq: '', round: false, cool: 0, dirty: 1, slot, phase: 0, wp: null,
          skill: me ? 1 : rnd(.925, .995), bias: rnd(/[UB]/.test(c.flag) ? .8 : -.6, 2.6), fx: rnd(-.6, .6), tact: rnd(12, 45), aim: 0, done: 0, twa: 90, tws: c.wind, rate: 0, wander: null
        };
        b.tgt = b.h; b.py = this.bow(b); b.px = b.x; b.y0 = b.y; b.h0 = b.h;
        this.boats.push(b);
      }
      this.me = this.boats[0];
      this.finished = this.out = 0; this.pairs = new Map();
      this.rank();
    }
    // Botsuz odada boş yer: park eden tekne yarışta, sıralamada ve denizde yoktur (done < 0 onu kuralların dışında tutar)
    park(b) { Object.assign(b, { off: true, done: -1, human: false, trim: null, x: b.id * 300, y: -9000, v: 0, spinOn: false, spin: 0, pen: 0, ocs: false, round: false, auto: false }); }
    // tekneyi temiz halde start öncesi yerine koyar
    berth(b) {
      const me = b.human; Object.assign(b, { off: false, done: 0, x: b.slot, y: me ? -55 : b.y0, h: me ? 70 : b.h0, v: me ? 1.5 : 1, rud: 0, rate: 0, sheet: 1, pull: 0, steer: 0, spinOn: false, spin: 0, mode: 'hold', leg: -1, ocs: false, round: false, pen: 0, was: 0, rot: 0, still: 0, cool: 0, auto: false, w: 0, wp: null, wander: null, hist: null, sd: 0, tk: false, top: -1, shore: false });
      b.tgt = b.h; b.twa = wrap(b.h - this.dirAt(b.x, b.y)); b.side = sgn(b.twa); b.trim = me ? trimFor(Math.abs(b.twa)) : null; b.py = this.bow(b); b.px = b.x;
    }
    get fleet() { let n = 0; for (const b of this.boats) if (!b.off) n++; return n; }
    say(type, b, data) { this.events.push({ type, b, data }); }
    opt(tws, k) { return this.tab[k > .5 ? 1 : 0][clamp(Math.round(tws), 1, 42)]; }
    bow(b) { return b.y + .5 * this.B.L * Math.cos(b.h * RAD); }
    // Sağanak: sağdan (d > 0) veya soldan (d < 0) gelip parkuru sabit hızla dümdüz geçen uzun şerit.
    // (x, y) noktasından clock = c anında geçer; (ux, uy) gidiş yönü, L ve W yarı boy ve en, k şiddet, d rüzgarı kaç derece çevirdiği.
    newGust(at) {
      const s = Math.random() < .5 ? -1 : 1, th = s * rnd(48, 74) * RAD, D = this.mark.y, v = this.cfg.wind * KN * rnd(.2, .28) + .5, k = Math.random() < .72 ? rnd(.16, .36) : rnd(-.26, -.14);
      const p = at == null ? -PATH - rnd(0, 60) : (at * 2 - 1) * PATH;
      return { x: rnd(-60, 60), y: rnd(-30, D + 20), c: this.clock - p / v, ux: -Math.sin(th), uy: -Math.cos(th), v, L: 45 + D * rnd(.32, .5), W: rnd(20, 36), k, d: s * rnd(6, 14) };
    }
    gustAt(g) { const p = (this.clock - g.c) * g.v; return { p, x: g.x + g.ux * p, y: g.y + g.uy * p, a: clamp((PATH - Math.abs(p)) / 40, 0, 1) }; }
    packGusts() { const r = v => Math.round(v * 1e3) / 1e3; return this.gusts.map(g => [g.x, g.y, g.c, g.ux, g.uy, g.v, g.L, g.W, g.k, g.d].map(r)); }
    setGusts(q) { this.gusts = q.map(([x, y, c, ux, uy, v, L, W, k, d]) => ({ x, y, c, ux, uy, v, L, W, k, d })); }
    // (x, y) noktasında sağanakların etkisi: s hız çarpanı, d yön farkı (derece)
    puff(x, y) {
      let s = 0, d = 0;
      for (const g of this.gusts) {
        const p = (this.clock - g.c) * g.v, a = (PATH - Math.abs(p)) / 40; if (a <= 0) continue;
        const dx = x - g.x - g.ux * p, dy = y - g.y - g.uy * p, q = (dx * g.ux + dy * g.uy) / g.W; if (q > 2.4 || q < -2.4) continue;
        const l = (dx * g.uy - dy * g.ux) / g.L, e = Math.min(1, a) * shape(q, l, g.x); s += g.k * e; d += g.d * e;
      }
      return { s: clamp(s, -.4, .55), d: clamp(d, -16, 16) };
    }
    dirAt(x, y) { return this.dir() + this.puff(x, y).d; }      // o noktadaki rüzgar yönü
    dir() { const c = this.clock; return 7 * Math.sin(c * .045) + 3 * Math.sin(c * .117 + 1); }
    wind(x, y) {
      return this.cfg.wind * (1 + .04 * Math.sin(this.clock * .21) + this.puff(x, y).s);
    }

    // ---- oyuncu komutları ----
    tack(b) {
      if (b.auto) return;
      const a = Math.abs(b.twa), o = this.opt(b.tws, b.spin), s = -sgn(b.twa);
      b.turnTo = s * (a < 90 ? clamp(a, o.up, 89) : Math.min(a, 172));
      b.keep = b.mode === 'vmg' ? 'vmg' : 'hold';
      b.mode = 'turn'; b.vside = s;
      this.say(a < 90 ? 'tack' : 'gybe', b);
    }
    vmg(b) { if (b.auto) return; b.vside = sgn(b.twa); b.vup = Math.abs(b.twa) < 90; b.mode = 'vmg'; }
    kite(b) { if (this.B.spin && !b.auto) { b.spinOn = !b.spinOn; this.say(b.spinOn ? 'hoist' : 'drop', b); } }

    command(b, m) {                               // ağdan gelen komut; sunucu ve istemci aynı kodu çalıştırır
      if (m.k === 'in') { b.steer = clamp(Number(m.s) || 0, -1, 1); b.pull = Math.sign(Number(m.e) || 0); }      // e: 1 ıskota boşla, -1 al
      else if (m.k === 'tack') this.tack(b);
      else if (m.k === 'vmg') this.vmg(b);
      else if (m.k === 'turns') this.turns(b);
      else if (m.k === 'hold') { if (!b.auto) b.mode = 'hold'; }
      else if (m.k === 'kite' && (b.spinOn || Math.abs(b.twa) >= 76)) this.kite(b);
    }

    // ceza dönüşü (kural 44.2): borç bitene kadar aynı yöne tam tur, önce rüzgar altına. Yol hakkı ve cezalar rules.js'te.
    turns(b) { if (b.pen <= 0) return; b.pdir = b.pside = sgn(b.twa); b.spinOn = false; b.mode = 'pen'; }
    // dönecek yer var mı: yakında tekne, şamandıra ve kıyı yok. 30 saniyedir yer bulamayana daha dar yer yeter.
    roomToSpin(b) {
      const L = this.B.L, late = this.t - b.owed > 30;
      if (this.wall && this.wall(b.x, b.y) > -3 * L) return false;
      if (this.obst.some(q => Math.hypot(q.x - b.x, q.y - b.y) < q.r + (late ? 3 : 6) * L)) return false;
      return !this.boats.some(q => q !== b && !q.done && (Math.hypot(q.x - b.x, q.y - b.y) < (late ? 2.2 : 3.2) * L || !late && Math.hypot(q.x + Math.sin(q.h * RAD) * q.v * 4 - b.x, q.y + Math.cos(q.h * RAD) * q.v * 4 - b.y) < 4 * L));
    }
    // Ceza olabildiğince çabuk dönülür (44.2). Oyuncu PEN saniye içinde başlamazsa ve yeri varsa tekne kendisi döner; dümen, çok yaklaşan tekne yoksa cezanın sonunda geri gelir.
    autoTurns(b) {
      if (!b.human || b.done || b.pen <= 0) { b.auto = false; return; }
      if (b.auto) { if (this.boats.some(q => q !== b && !q.done && Math.hypot(q.x - b.x, q.y - b.y) < 2 * this.B.L)) b.auto = false; return; }
      if (!(this.t - b.owed > PEN) || b.mode === 'turn' || Math.abs(b.rot) > 50 && Math.abs(b.rate) > 12 || !this.roomToSpin(b)) return;
      const go = b.mode !== 'pen', d = Math.abs(b.rot) > 50 ? sgn(b.rot) : 0; if (go) { this.turns(b); if (d) b.pdir = d; this.say('auto', b); } b.auto = true;
    }

    // ---- rakipler ----
    toward(b, x, y) {
      const dir = this.dirAt(b.x, b.y), o = this.opt(b.tws, b.spin), br = Math.atan2(x - b.x, y - b.y) / RAD, a = wrap(br - dir);
      const m = Math.abs(a);
      if (m < o.up) return dir + b.side * o.up;
      if (m > o.dn) return dir + b.side * o.dn;
      b.side = sgn(a);
      return br;
    }
    think(b) {
      const L = this.B.L, t = this.t, dir = this.dirAt(b.x, b.y), o = this.opt(b.tws, 0);
      if (b.mode === 'pen') return;
      if (b.pen > 0 && !b.done && this.roomToSpin(b)) { b.sheet = 1; return this.turns(b); }
      let h, sheet = 1;
      b.spinOn = false;
      if (b.done) {
        const px = sgn(b.x) * (this.half + 25 + Math.min(b.done, 30) * 5), py = -45 - (b.done % 4) * 9, d = Math.hypot(px - b.x, py - b.y);
        h = this.toward(b, px, py); sheet = d < 12 ? 0 : .6;
      } else if (b.round) {                                   // I bayrağı: hattın ucundan dolan
        const s = sgn(b.x), out = Math.abs(b.x) > this.half + 7; h = this.toward(b, s * (this.half + 12), out ? -25 : Math.max(b.y, 6));
      } else if (t < 0 && !b.ocs) {
        const run = 12, d = o.vUp / Math.cos(o.up * RAD) * KN * (run - .5 * gain(this.B, b.tws)), sh = (dir - o.up) * RAD;
        const lx = b.slot - Math.sin(sh) * d, ly = -Math.cos(sh) * d - L * .5;
        if (-t <= run + b.bias) { h = dir - o.up; b.side = -1; }
        else if (-t > 42) {
          if (!b.wander || Math.hypot(b.wander.x - b.x, b.wander.y - b.y) < 9) b.wander = { x: clamp(b.slot + rnd(-45, 45), -this.half - 20, this.half + 10), y: rnd(-100, -42) };
          h = this.toward(b, b.wander.x, b.wander.y); sheet = .75;
        } else {
          const q = Math.hypot(lx - b.x, ly - b.y);
          if (q > L * 1.6) { h = this.toward(b, lx, ly); sheet = clamp(q / 22, .22, 1); }
          else { h = dir - o.up; sheet = 0; b.side = -1; }
        }
      } else if (b.ocs) h = dir + b.side * 150;
      else if (b.leg < 0) {
        const out = Math.abs(b.x) > this.half - 3;
        h = this.toward(b, clamp(b.x, 5 - this.half, this.half - 5), out ? -10 : 30);
        if (out && b.y < -7) b.y > -14 && (h = this.toward(b, 0, -12));
      } else {
        const leg = this.legs[b.leg], M = this.mark;
        if (leg === 'fin' && !b.wp && this.bow(b) < -.5) b.wp = { x: 0, y: 14, s: b.side, t: t + 40 };       // bitiremeden hattın altında kaldıysa (borç, dışından geçme) yukarı çıkıp yeniden geçer
        if (b.wp) {
          h = this.toward(b, b.wp.x, b.wp.y);
          if (Math.hypot(b.wp.x - b.x, b.wp.y - b.y) < L + 2 || t > b.wp.t) { b.side = b.wp.s; b.wp = null; }
        } else if (leg === 'up') {
          if (b.phase === 0 && b.x > M.x + 1 && b.y > M.y - 1.5 && b.x < M.x + L * 3 + 8) b.phase = 1;
          if (b.phase === 1 && (b.x < M.x - 1 && b.w < 1 || b.y < M.y - 6 || b.x > M.x + L * 4 + 12)) b.phase = 0;
          const dist = Math.hypot(M.x - b.x, M.y - b.y);
          if (b.phase) h = this.toward(b, M.x - 2, M.y + L + 2.5);
          else if (b.x < M.x + 1 && b.y > M.y - 2) h = this.toward(b, M.x - L - 3, M.y - L - 6);        // yanlış taraftan geçtiyse altından dolanıp baştan döner
          else {
            h = this.toward(b, M.x + L + 4, M.y + 1);
            b.tact -= .2;
            const beat = Math.abs(wrap(Math.atan2(M.x - b.x, M.y - b.y) / RAD - dir)) < o.up - 6;
            if (beat && dist > 45) {
              const edge = Math.max(70, this.mark.y * .32);
              if (b.x * b.side > edge) { if (this.roomToTack(b)) { b.side *= -1; b.tact = rnd(15, 30); } }
              else if (b.tact < 0 && !this.roomToTack(b)) b.tact = 2;
              else if (b.tact < 0) { b.tact = rnd(14, 34); if (b.side * dir > 1.5 || Math.random() < .3) b.side *= -1; }
            }
          }
        } else {
          const gate = leg === 'gate', s = b.gs || (b.gs = b.x + rnd(-12, 12) > 0 ? 1 : -1);
          const tx = gate ? s * (this.gateW - L - 1.5) : b.fx * this.half, ty = gate ? this.gateY - 3 : -6;
          const dist = Math.hypot(tx - b.x, ty - b.y);
          if (dist > 22 + b.v * 3 && Math.abs(b.twa) > 92 && this.B.spin) b.spinOn = true;
          if (!gate && this.B.spin && dist > 8 && Math.abs(b.twa) > 92) b.spinOn = true;
          h = this.toward(b, tx, ty);
          b.tact -= .2;
          if (b.tact < 0) { b.tact = rnd(18, 40); if (b.y > ty + 70 && Math.random() < .6) b.side *= -1; }
        }
      }
      b.sheet = sheet;
      b.tgt = this.avoid(b, h);
      if (t < 0 && t > -60 && /[IUB]/.test(this.cfg.flag)) { const vy = Math.max(Math.cos(b.h * RAD), Math.cos(b.tgt * RAD)) * Math.max(b.v, .6); if (vy > 0 && -this.bow(b) / vy < 1.2 - t) b.sheet = .05; }      // son dakikada hattı geçmek yasaksa erken varacak tekne laçka eder
    }
    // yeni kontrada yolunu kesecek tekne yoksa tramola at
    roomToTack(b) {
      const L = this.B.L, h = (this.dirAt(b.x, b.y) - sgn(b.twa) * this.opt(b.tws, 0).up) * RAD, v = Math.max(b.v, 1), ux = Math.sin(h) * v, uy = Math.cos(h) * v;
      for (const o of this.boats) if (o !== b && !o.done) { const dx = o.x - b.x, dy = o.y - b.y; if (dx * dx + dy * dy > 100 * L * L) continue; const wx = Math.sin(o.h * RAD) * o.v - ux, wy = Math.cos(o.h * RAD) * o.v - uy, t = clamp(-(dx * wx + dy * wy) / (wx * wx + wy * wy + 1e-4), 0, 7); if (Math.hypot(dx + wx * t, dy + wy * t) < 1.6 * L) return false; }
      return true;
    }
    avoid(b, h) {
      const L = this.B.L, dir = this.dirAt(b.x, b.y), sp = Math.max(b.v, .8);
      let bestH = h, bestC = 1e9;
      const near = [];
      for (const o of this.boats) if (o !== b && !o.done && Math.hypot(o.x - b.x, o.y - b.y) < 9 * L + 12) near.push({ x: o.x, y: o.y, vx: Math.sin(o.h * RAD) * o.v, vy: Math.cos(o.h * RAD) * o.v, ...(this.givesWay(b, o) || this.spinning(o) ? { r: (b.alert > this.t ? 1.7 : 1.4) * L, T: 7.5, g: 1 } : { r: .75 * L, T: 2.2 }) });
      if (!b.done) for (const o of this.obst) if (Math.hypot(o.x - b.x, o.y - b.y) < 30) near.push({ x: o.x, y: o.y, vx: 0, vy: 0, r: o.r + L * .5 + .6, T: 5 });
      if (!near.length) return h;
      for (const off of [0, 10, -10, 22, -22, 40, -40, 65, -65]) {
        const c = h + off, vx = Math.sin(c * RAD) * sp, vy = Math.cos(c * RAD) * sp;
        let cost = Math.abs(off) * .6 + (Math.abs(wrap(c - dir)) < NOGO + 4 ? 45 : 0);
        for (const n of near) {
          const dx = n.x - b.x, dy = n.y - b.y, wx = n.vx - vx, wy = n.vy - vy, w2 = wx * wx + wy * wy + 1e-4;
          const tc = clamp(-(dx * wx + dy * wy) / w2, 0, n.T), d = Math.hypot(dx + wx * tc, dy + wy * tc);
          if (d < n.r) cost += (1 - d / n.r) * 130 * (1.15 - tc / n.T);
        }
        if (cost < bestC) { bestC = cost; bestH = c; }
      }
      if (bestC > 55 && this.t > 0 && Math.abs(b.twa) < 80 && b.v > 1 && near.some(n => n.g)) b.sheet = Math.min(b.sheet, .45);          // dönerek kurtulamıyorsa yavaşlayıp yol verir
      return bestH;
    }

    // ---- fizik ----
    move(b, dt) {
      const B = this.B, air = this.puff(b.x, b.y), dir = this.dir() + air.d;
      b.twa = wrap(b.h - dir);
      // kirli rüzgar: rüzgar altında kalan tekne yavaşlar
      let dirty = 1;
      const dr = dir * RAD, ux = -Math.sin(dr), uy = -Math.cos(dr);
      for (const o of this.boats) if (o !== b) {
        const dx = b.x - o.x, dy = b.y - o.y, dw = dx * ux + dy * uy;
        if (dw > .3 * B.L && dw < 8 * B.L) { const lat = Math.abs(dx * uy - dy * ux); if (lat < .6 * B.L + dw * .16) dirty *= 1 - .28 * (1 - dw / (8 * B.L)); }
      }
      b.dirty += (Math.max(.6, dirty) - b.dirty) * Math.min(1, dt * 2);
      b.tws = this.cfg.wind * (1 + .04 * Math.sin(this.clock * .21) + air.s) * b.dirty;
      b.spin = clamp(b.spin + (b.spinOn ? dt / 3.2 : -dt / 2.4), 0, 1);

      const o = this.opt(b.tws, b.spin), am = Math.abs(b.twa);
      const eff = clamp(.24 + Math.abs(b.v) / 1.6, .24, 1) * B.turn;
      let rate = 0;
      if (b.mode === 'pen' && (!b.human || !b.steer || b.auto)) {
        if (b.pen > 0) { rate = b.pdir * Math.max(eff, .5 * B.turn); b.tgt = b.h; }
        else if (b.human) { b.auto = false; b.mode = 'vmg'; b.vside = b.pside; b.vup = b.leg < 0 || this.legs[b.leg] === 'up'; } else b.mode = 'hold';
      } else if (b.human) {
        if (b.steer) { b.mode = 'hold'; b.rud += (b.steer - b.rud) * Math.min(1, dt * 7); rate = b.rud * eff * .8; b.tgt = b.h; }
        else {
          b.rud *= Math.max(0, 1 - dt * 9);
          if (b.mode === 'turn') {
            b.tgt = dir + b.turnTo;
            if (Math.abs(wrap(b.tgt - b.h)) < 2) { if (b.keep === 'vmg') { b.mode = 'vmg'; b.vup = Math.abs(b.turnTo) < 90; } else b.mode = 'hold'; b.tgt = b.h; }
          } else if (b.mode === 'vmg') b.tgt = dir + b.vside * (b.vup ? o.up : o.dn);
          else { b.tgt = b.h; rate = b.rud * eff * .5; }
          // rüzgar karşısında duran tekne kendiliğinden açar
          if (b.mode === 'hold' && am < NOGO && b.v < .5) rate = sgn(b.twa) * 7;
        }
      }
      if (!rate) rate = clamp(wrap(b.tgt - b.h) * 2.6, -eff, eff);
      b.rate = rate;
      b.h = wrap(b.h + rate * dt);
      if (b.pen > 0) {                                       // her tam tur (bir tramola, bir kavança) bir dönüş siler; ara veren veya yön değiştiren baştan başlar
        if (Math.abs(rate) < 5) { b.still = (b.still || 0) + dt; if (b.still > 1.5) b.rot = 0; } else { b.still = 0; if (rate * b.rot < 0) b.rot = 0; }
        b.rot += rate * dt; if (Math.abs(b.rot) >= 360) { b.rot = 0; b.pen = Math.max(0, Math.round(b.pen) - 1); }
      }

      let f = b.skill;
      if (b.human && b.trim != null) {
        if (b.pull) b.trim = clamp(b.trim + (b.pull > 0 ? SHEET.out : -SHEET.in) * dt, SHEET.min, SHEET.max);
        else if (autoTrim(b)) b.trim += clamp(trimFor(am) - b.trim, -SHEET.in * dt, SHEET.out * dt);
        const [luff, stall] = trimPower(b.trim, am), k = 1 - .6 * b.spin; b.sheet = 1 - (1 - luff) * k; f *= 1 - (1 - stall) * k;      // balon basılıyken ana yelkenin payı azalır
      }
      b.slow = b.ocs && this.t > 6 && Math.cos(b.h * RAD) > -.1;
      if (b.slow) f *= .45;
      if (b.sheet < 1) f *= b.sheet;
      let v = polar(B, b.twa, b.tws, b.spin) * KN * f;
      if (am < 25) v = -.35;
      const tau = v > b.v ? gain(B, b.tws) : (am < NOGO ? 3.6 : b.sheet < .5 ? 2.2 : 3);
      b.v += (v - b.v) * dt / tau;
      b.v *= 1 - Math.min(.5, Math.abs(rate) * .0085 * dt);
      const hr = b.h * RAD, lee = (am < 70 ? .035 : .01) * b.v + (b.sheet < .3 ? .04 : 0);
      b.x += (Math.sin(hr) * b.v + ux * lee) * dt;
      b.y += (Math.cos(hr) * b.v + uy * lee) * dt;
      if (b.cool > 0) b.cool -= dt;
      if (this.wall) {
        const d = this.wall(b.x, b.y) + B.L * .5 + 1; b.shore = d > -1.5;
        if (d > 0) { const f = this.wall, gx = f(b.x + 8, b.y) - f(b.x - 8, b.y), gy = f(b.x, b.y + 8) - f(b.x, b.y - 8), g = Math.hypot(gx, gy) || 1; b.x -= gx / g * Math.min(d, 4); b.y -= gy / g * Math.min(d, 4); if (b.v > .6) b.v *= Math.max(0, 1 - dt * 2.5); }
      }
    }
    collide() {
      const L = this.B.L, bs = this.boats, q = .25 * L, need = .46 * L;
      for (let i = 0; i < bs.length; i++) {
        const a = bs[i]; if (a.done && !a.human) continue;
        for (let j = i + 1; j < bs.length; j++) {
          const c = bs[j]; if (c.done && !c.human || a.done && c.done) continue;
          const dx = c.x - a.x, dy = c.y - a.y; if (dx * dx + dy * dy > 1.3 * L * L) continue;
          let m = 9, nx = 0, ny = 0;
          for (const s of [-q, q]) for (const r of [-q, q]) {
            const ex = dx + Math.sin(c.h * RAD) * r - Math.sin(a.h * RAD) * s, ey = dy + Math.cos(c.h * RAD) * r - Math.cos(a.h * RAD) * s, d = Math.hypot(ex, ey) || .01;
            if (d < m) { m = d; nx = ex / d; ny = ey / d; }
          }
          if (m < need) {
            const p = (need - m) / 2; a.x -= nx * p; a.y -= ny * p; c.x += nx * p; c.y += ny * p;
            a.v *= .985; c.v *= .985;
            this.contact(a, c);
          }
        }
        for (const o of this.obst) for (const s of [-q, 0, q]) {
          const ex = a.x + Math.sin(a.h * RAD) * s - o.x, ey = a.y + Math.cos(a.h * RAD) * s - o.y, d = Math.hypot(ex, ey) || .01, r = o.r + .2 * L;
          if (d < r) {
            a.x += ex / d * (r - d); a.y += ey / d * (r - d); a.v *= .97;
            this.touch(a, o);
          }
        }
      }
    }
    rules(b) {
      const y = this.bow(b), x = b.x + .5 * this.B.L * Math.sin(b.h * RAD), py = b.py, px = b.px;
      b.py = y; b.px = x;
      if (b.done) return;
      if (b.was > 0 && !b.pen) this.say('served', b); b.was = b.pen;
      const top = Math.max(y, 2 * b.y - y), old = b.top; b.top = top; this.preStart(b, top, old);
      if (b.done || this.t < 0) return;
      const inside = Math.abs(x) < this.half;
      if (b.ocs) { if (top < -.1 && !b.round) { b.ocs = false; this.say('clear', b); } return; }
      if (b.leg < 0) {
        if (py <= 0 && y > 0) { if (inside) { b.leg = 0; b.t0 = this.t; b.w = 0; this.say('start', b); } else this.say('outside', b); }
        return;
      }
      const leg = this.legs[b.leg], M = this.mark;
      if (leg === 'up') {
        if (b.leg > 0 && b.gated && py <= this.gateY && y > this.gateY) {
          if (Math.abs(x) < this.gateW) { b.leg--; b.gated = false; this.say('regate', b); return; } b.gated = false;
        }
        if (y > M.y) {
          if (px > M.x && x <= M.x) { if (++b.w >= 1) { b.leg++; b.phase = 0; b.gs = 0; b.tact = rnd(6, 25); this.say('round', b); } }
          else if (px <= M.x && x > M.x) { b.w = -1; this.say('wrong', b); }
        }
      } else if (leg === 'gate') {
        if (py >= this.gateY && y < this.gateY) {
          if (Math.abs(x) < this.gateW) {
            b.leg++; b.w = 0; b.gated = true; this.say('gate', b);
            const s = b.gs || sgn(x); b.wp = b.human ? null : { x: s * (this.gateW + this.B.L + 3), y: this.gateY - 3, s, t: this.t + 50 }; b.tact = rnd(12, 40);
          } else { this.say('missgate', b); if (!b.human) b.wp = { x: 0, y: this.gateY + 14, s: b.side, t: this.t + 40 }; }
        }
      } else if (py >= 0 && y < 0) {
        if (inside && b.pen > 0) { this.say('owe', b); if (!b.human) b.wp = { x: 0, y: 14, s: b.side, t: this.t + 40 }; }      // 44.2: borçlu tekne bitirmiş sayılmaz
        else if (inside) { b.done = ++this.finished - this.out; b.time = this.t; this.say('finish', b); } else { this.say('missfin', b); if (!b.human) b.wp = { x: 0, y: 14, s: b.side, t: this.t + 40 }; }
      }
    }
    dtg(b) {                                     // kalan mesafe, rüzgar ekseninde (m)
      if (b.done) return b.dq ? 1e6 : -1e5 + b.done;
      const y = this.bow(b);
      let s = 0;
      for (let i = Math.max(0, b.leg + 1); i < this.legs.length; i++) s += this.legLen[i];
      if (b.leg < 0) return s + (b.ocs ? Math.abs(y) + 5000 : Math.abs(y));
      const leg = this.legs[b.leg];
      return s + Math.max(0, leg === 'up' ? this.mark.y - y : leg === 'gate' ? y - this.gateY : y);
    }
    rank() {
      for (const b of this.boats) b.d = this.dtg(b);
      this.order = this.boats.filter(b => !b.off).sort((a, b) => a.d - b.d);
      this.order.forEach((b, i) => { b.pos = i + 1; const p = this.order[i - 1]; b.gap = !i ? 0 : p.done ? Math.max(0, b.d) : b.d - p.d; });
    }
    // Takım puanı (D3): bitiş sıralarının toplamı, az olan kazanır; eşitse birinciyi çıkaramayan takım. Yarış dışı kalan, tekne sayısı kadar puan alır.
    teams() {
      const p = [0, 0]; for (const b of this.boats) if (b.off) p[b.team] += this.boats.length; for (const b of this.order) p[b.team] += b.dq ? this.boats.length : b.pos;
      const first = this.order[0].team;
      return { p, lead: p[0] === p[1] ? 1 - first : p[0] < p[1] ? 0 : 1 };
    }
    drift(dt) {                                  // zaman ve sağanaklar
      this.t += dt; this.clock += dt;
      this.gusts.forEach((g, i) => { if ((this.clock - g.c) * g.v > PATH) this.gusts[i] = this.newGust(); });
    }
    step(dt) {
      const was = this.t;
      this.drift(dt);
      this.tick = (this.tick || 0) + 1;
      for (const b of this.boats) if (!b.human && !b.off && (this.tick + b.id) % 12 === 0) this.think(b);
      for (const b of this.boats) if (!b.off) this.move(b, dt);
      this.watchRules(); this.collide(); for (const b of this.boats) this.autoTurns(b);
      if (was < 0 && this.t >= 0) {
        this.say('gun', this.me);
        for (const b of this.boats) if (!b.done && (b.round || Math.max(this.bow(b), 2 * b.y - this.bow(b)) > 0)) { b.ocs = true; this.say('ocs', b); }      // teknenin herhangi bir yeri (29.1)
      }
      for (const s of [240, 180, 120, 60, 30, 10, 5, 4, 3, 2, 1]) if (was < -s && this.t >= -s) this.say('count', this.me, s);
      for (const b of this.boats) this.rules(b);
      if (this.tick % 10 === 0) this.rank();
    }
    // Şimdi en iyi rotayla hatta gitse kaç saniyede varır? {s: saniye ya da null, x: hattı keseceği yer, over: zaten üstünde}
    toLine(b) {
      const w = this.half, y = this.bow(b), near = clamp(b.x, 1 - w, w - 1); if (y >= 0) return { s: null, x: near, over: true };
      const dir = this.dirAt(b.x, b.y), up = this.opt(b.tws, b.spin).up, side = sgn(b.twa), list = []; let best = null, alt = null;
      for (const s of [side, -side]) for (const a of [up, up + 7, up + 16, 74]) list.push(dir + s * a);
      for (const x of [near, 2 - w, w - 2]) { const h = Math.atan2(x - b.x, -y) / RAD; if (Math.abs(wrap(h - dir)) >= up) list.push(h); }
      for (const h of list) {
        if (Math.cos(h * RAD) < .1) continue;
        const r = this.ride(b, h, best ? best.c : 60); if (!r) continue; if (!alt || r.s < alt.s) alt = r; if (Math.abs(r.x) >= w) continue;
        const c = r.s + (sgn(wrap(h - dir)) === side ? 0 : .8); if (!best || c < best.c) best = { s: r.s, x: r.x, c };   // yakınsa bulunduğu kontrada kal, çizgi zıplamasın
      }
      // tek kontrada hattın içine düşmüyorsa: bir tramola payı ve hattın dışında kalan yol eklenir
      return best || (alt ? { s: alt.s + 2.5 + Math.max(0, Math.abs(b.x) - w) / (this.opt(b.tws, 0).vUp * KN), x: near } : { s: null, x: near });
    }
    ride(b, tgt, max) {                          // h açısına dönüp hızlanarak hatta kadar kabaca sür (move() ile aynı kurallar)
      const B = this.B, dt = .1, L = B.L / 2, ck = this.clock; let dir = 0, dr = 0, tws = b.tws, n = 0, x = b.x, y = b.y, h = b.h, v = b.v, py = this.bow(b);
      for (let t = 0; t < max; t += dt) {
        if (n++ % 5 === 0) { this.clock = ck + t; dir = this.dirAt(x, y); dr = dir * RAD; tws = this.wind(x, y) * b.dirty; this.clock = ck; }   // yolda karşılaşacağı sağanak da hesapta
        const eff = clamp(.24 + Math.abs(v) / 1.6, .24, 1) * B.turn, rate = clamp(wrap(tgt - h) * 2.6, -eff, eff); h = wrap(h + rate * dt);
        const am = Math.abs(wrap(h - dir)), p = am < 25 ? -.35 : polar(B, am, tws, b.spin) * KN * b.skill, lee = (am < 70 ? .035 : .01) * v;
        v += (p - v) * dt / (p > v ? gain(B, tws) : am < NOGO ? 3.6 : 3); v *= 1 - Math.min(.5, Math.abs(rate) * .0085 * dt);
        x += (Math.sin(h * RAD) * v - Math.sin(dr) * lee) * dt; y += (Math.cos(h * RAD) * v - Math.cos(dr) * lee) * dt;
        const e = y + L * Math.cos(h * RAD); if (e >= 0) return { s: t + dt * (e > py ? -py / (e - py) : 1), x: x + L * Math.sin(h * RAD) }; py = e;
      }
      return null;
    }
    // Teknenin şu anki rüzgarıyla, sıradaki hedefe tek kontrada varılan yollar: {x, y: hedef, port, stbd: uç noktalar}
    laylines() {
      const b = this.me, l = b.done ? '' : b.leg < 0 ? 'up' : this.legs[b.leg]; if (!l) return null;
      const o = this.opt(this.cfg.wind, b.spin), up = l === 'up', a = up ? o.up : o.dn, x = up ? this.mark.x : 0, y = up ? this.mark.y : l === 'gate' ? this.gateY : 0, dir = this.dirAt(b.x, b.y), base = b.leg > 0 && this.legs.length > 2 ? this.gateY : 0;
      const Q = Math.min((up ? y - base : this.mark.y - y) / Math.max(.2, Math.abs(Math.cos(a * RAD))), 900), end = s => { const h = (dir + s * a) * RAD; return [x - Math.sin(h) * Q, y - Math.cos(h) * Q]; };
      return { x, y, port: end(1), stbd: end(-1) };
    }
    target() {                                   // oyuncunun sıradaki hedefi
      const b = this.me, m = this.mark;
      if (b.done) return null;
      if (b.round) return { x: sgn(b.x) * (this.half + 9), y: 0, n: 'Hattın ucundan dolan' };
      if (b.ocs) return { x: clamp(b.x, -this.half, this.half), y: -4, n: 'Hattın altına dön' };
      if (b.leg < 0) return { x: 0, y: 0, n: 'Start hattı' };
      const l = this.legs[b.leg];
      if (l === 'up') return { x: m.x, y: m.y, n: 'Orsa şamandırası' };
      return l === 'gate' ? { x: 0, y: this.gateY, n: 'Pupa kapısı' } : { x: 0, y: 0, n: 'Finiş hattı' };
    }
  }
  root.Yelken = { PEN, SHEET, autoTrim, trimFor, trimPower, shape, Sim, BOATS, polar, best, clamp, wrap, sgn, RAD, KN, NOGO };
})(typeof window === 'undefined' ? globalThis : window);
if (typeof module !== 'undefined') require('./rules.js');
