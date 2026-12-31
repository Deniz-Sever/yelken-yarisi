// Yelken Yarış Kuralları 2025-2028 (World Sailing): yol hakkı, şamandıra yeri, engel, ceza dönüşü, seslenme.
// Sim'e eklenir. Kararları yalnız yarışı yürüten taraf verir (tek başına yarışta tarayıcı, odada sunucu).
// Kural numaraları kitaptakilerle aynıdır. İskele kontra: rüzgar iskeleden, twa > 0.
(function (root) {
  const { Sim, clamp, wrap, sgn, RAD } = root.Yelken, P = Sim.prototype;
  const hx = b => Math.sin(b.h * RAD), hy = b => Math.cos(b.h * RAD);
  const HAILS = {
    sancak: 'Sancak!', ic: 'İç tekne!', alti: 'Rüzgaraltı!', yer: 'Tramola için yer!', sendon: 'Sen dön!', protesto: 'Protesto!',
    e1: '👍', e2: '😂', e3: '😮', e4: '😡', e5: '👏', e6: '🙏'
  };
  // en yakın geçiş: {t: kaç sn sonra, d: kaç m}
  function nearest(a, c, T) {
    const dx = c.x - a.x, dy = c.y - a.y, wx = hx(c) * c.v - hx(a) * a.v, wy = hy(c) * c.v - hy(a) * a.v, t = clamp(-(dx * wx + dy * wy) / (wx * wx + wy * wy + 1e-4), 0, T);
    return { t, d: Math.hypot(dx + wx * t, dy + wy * t) };
  }

  // ---- tanımlar ----
  // a, c'nin açık arkasında mı
  P.astern = function (a, c) { const L = this.B.L; return (a.x - c.x) * hx(c) + (a.y - c.y) * hy(c) + .46 * L * Math.abs(Math.cos((a.h - c.h) * RAD)) < -.46 * L; };
  // bordalama: ikisi de ötekinin açık arkasında değil, ya da aradaki tekne ikisini de bordalıyor
  P.over = function (a, c) {
    if (!this.astern(a, c) && !this.astern(c, a)) return true;
    const D = Math.hypot(a.x - c.x, a.y - c.y); if (D > 6 * this.B.L) return false;
    for (const o of this.boats) if (o !== a && o !== c && !o.done && sgn(o.twa) === sgn(a.twa) && Math.hypot(o.x - a.x, o.y - a.y) < D && Math.hypot(o.x - c.x, o.y - c.y) < D && !this.astern(a, o) && !this.astern(o, a) && !this.astern(c, o) && !this.astern(o, c)) return true;
    return false;
  };
  // a, c'nin ne kadar sancağında (m), iki teknenin ortak yönüne göre
  P.lat = (a, c) => { const s = hx(a) + hx(c), k = hy(a) + hy(c), q = Math.hypot(s, k) || 1; return ((a.x - c.x) * k - (a.y - c.y) * s) / q; };
  P.spinning = b => b.pen > 0 && (b.mode === 'pen' || Math.abs(b.rot || 0) > 50);
  // bacağın sonundaki şamandıralar; s: iç tekne ötekinin iskelesinde (-1) ya da sancağında (1)
  P.marks = function (leg) {
    if (leg === 'up') return [{ id: 'T', x: this.mark.x, y: this.mark.y, s: -1 }];
    if (leg === 'gate') return [{ id: 'L', x: -this.gateW, y: this.gateY, s: 1 }, { id: 'R', x: this.gateW, y: this.gateY, s: -1 }];
    return leg ? [{ id: 'pin', x: -this.half, y: 0, s: 1 }, { id: 'rc', x: this.half + 1, y: 0, s: -1 }] : [];
  };
  P.zoneR = function () { return (this.cfg.team ? 2 : 3) * this.B.L; };                    // şamandıra sahası: 3 boy, takım yarışında 2 (D1.1)
  P.hullTo = function (b, m) { const L = this.B.L / 2, q = clamp((m.x - b.x) * hx(b) + (m.y - b.y) * hy(b), -L, L); return Math.hypot(b.x + hx(b) * q - m.x, b.y + hy(b) * q - m.y); };
  P.inZone = function (b, m) { return this.hullTo(b, m) < this.zoneR(); };
  P.proper = function (b) {                                   // uygun rotanın rüzgar açısı
    const o = this.opt(b.tws, b.spin), leg = b.leg < 0 ? 'up' : this.legs[b.leg], m = leg === 'up' ? this.mark : { x: 0, y: leg === 'gate' ? this.gateY : 0 };
    const a = Math.abs(wrap(Math.atan2(m.x - b.x, m.y - b.y) / RAD - this.dirAt(b.x, b.y))); return leg === 'up' ? Math.max(o.up, a) : Math.min(o.dn, a);
  };
  P.fetching = function (b) { const M = this.mark, a = wrap(Math.atan2(M.x - b.x, M.y - b.y) / RAD - this.dirAt(b.x, b.y)); return b.twa < 0 && a <= 2 - this.opt(b.tws, 0).up && a > -150; };

  // ---- yol hakkı: [yol veren, kural] (bölüm A ve kural 21, 22) ----
  P.row = function (a, c) {
    const one = (f, n, inv) => { const p = f(a), q = f(c); return p !== q ? [p !== !!inv ? a : c, n] : null; };
    const r = one(b => !!b.shore && b.v < .4, '22', true)
      || one(b => this.t >= 0 && b.ocs && hy(b) < -.1, '21.1') || one(this.spinning, '21.2') || one(b => b.v < -.1, '21.3'); if (r) return r;
    if (a.tk && c.tk) return [(a.x - c.x) * hy(c) - (a.y - c.y) * hx(c) < 0 ? a : c, '13'];
    if (a.tk || c.tk) return [a.tk ? a : c, '13'];
    if (sgn(a.twa) !== sgn(c.twa)) return [a.twa > 0 ? a : c, '10'];
    if (!this.astern(a, c) && !this.astern(c, a)) return [this.lat(a, c) * a.twa < 0 ? a : c, '11'];        // rüzgar iskeledeyse iskeledeki tekne rüzgar üstünde
    return [this.astern(a, c) ? a : c, '12'];
  };
  P.pairOf = function (a, c) { return this.pairs && this.pairs.get(a.id < c.id ? a.id * 64 + c.id : c.id * 64 + a.id); };
  // şu an geçerli şamandıra yeri: {o: yer veren, e: hakkı olan, m}
  P.roomOf = function (a, c) {
    const p = this.pairOf(a, c), r = p && p.room; if (!r) return null;
    return r.m.id === 'T' && r.o.leg === r.e.leg && sgn(a.twa) !== sgn(c.twa) ? null : r;           // 18.1(a)(1): orsada ayrı kontralar
  };
  // 18.3: sahada iskeleden sancağa tramola atan, sahaya sancak gelmiş ve şamandırayı çıkaran tekneyi zorlayamaz
  P.tackedIn = function (a, c) { const f = (x, y) => x.tz && !y.tz && y.zs && !y.tk && x.leg === y.leg && this.fetching(y); return f(a, c) ? a : f(c, a) ? c : null; };
  P.duty = function (a, c) {
    const w = this.row(a, c), p = this.pairOf(a, c), q = p && p.ask;
    if (w[1][0] === '2') return w;
    if (q) return [q.d, '20'];
    const z = this.tackedIn(a, c); if (z) return [z, '18.3'];
    const r = this.roomOf(a, c); return r ? [r.o, '18'] : w;
  };
  P.givesWay = function (a, c) { return this.duty(a, c)[0] === a; };

  // ---- karar: çarpışmada (ya da kaçınmada) kim hatalı ----
  P.past = (b, n) => b.hist && b.hist[Math.max(0, b.hist.length - n)];
  P.judge = function (a, c) {
    const [g, n] = this.duty(a, c), k = g === a ? c : a, p = this.pairOf(a, c), t = this.t, res = (bad, rule) => ({ bad, ok: bad === a ? c : a, rule }), L = this.B.L;
    if (n[0] === '2' || n[0] === '1' && n[1] === '8') return res(g, n);
    if (p && p.k === k && p.by === k && t - p.since < 1.6) return res(k, '15');
    if (n === '11' && p && p.r17 === k && t >= 0 && Math.abs(k.twa) < this.proper(k) - 8) return res(k, '17');
    for (const q of [5, 8, 11, 14]) {                         // yol hakkı olan döndüğü için mi çarpıştılar? Eski rotalarında geçerler miydi?
      const ko = this.past(k, q), go = this.past(g, q); if (!ko || !go) break; const dk = wrap(k.h - ko.h), dg = wrap(g.h - go.h);
      if (Math.abs(dk) > 15 && Math.abs(dg) < 12 && nearest(ko, go, 3).d > .75 * L) return res(k, p && p.by === k && t - p.since < 3.5 ? '15' : n === '10' && Math.abs(k.twa) < 90 && Math.abs(g.twa) < 90 && Math.abs(k.twa) > Math.abs(ko.twa) + 8 ? '16.2' : '16.1');
    }
    if (n === '11') {
      const w = this.obstacle(g, k); if (w) return res(w, '19');
    }
    if (t >= 0 && k.leg >= 0 && g.leg >= 0 && k.leg !== g.leg && Math.abs(Math.abs(k.twa) - this.proper(k)) > 40) return res(k, '23.2');
    return res(g, n);
  };
  // kural 19: bordalamış iki teknenin arasında değil, iç teknenin öbür yanında engel varsa dıştaki yer verir
  P.obstacle = function (a, c) {
    const L = this.B.L, O = [], mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2, p = this.pairOf(a, c); if (p && this.t - (p.ovAt || 0) < 1.5) return null;
    if (this.wall && this.wall(mx, my) > -4 * L) { const f = this.wall, gx = f(mx + 8, my) - f(mx - 8, my), gy = f(mx, my + 8) - f(mx, my - 8), g = Math.hypot(gx, gy) || 1, d = -f(mx, my); O.push({ x: mx + gx / g * d, y: my + gy / g * d }); }
    for (const o of this.boats) if (o !== a && o !== c && !o.done && Math.hypot(o.x - mx, o.y - my) < 3 * L && this.row(a, o)[0] === a && this.row(c, o)[0] === c) O.push(o);
    if (this.t >= 0 && a.leg >= 0 && c.leg >= 0 && this.legs[a.leg] !== 'fin') for (const o of this.obst) if (o.id === 'rc' && Math.hypot(o.x - mx, o.y - my) < 3 * L) O.push(o);
    for (const o of O) { const da = Math.hypot(o.x - a.x, o.y - a.y), dc = Math.hypot(o.x - c.x, o.y - c.y), i = da < dc ? a : c, u = i === a ? c : a; if (Math.min(da, dc) < 2 * L && (o.x - i.x) * (u.x - i.x) + (o.y - i.y) * (u.y - i.y) < 0) return u; }
    return null;
  };
  // kural 44: Bölüm 2 ihlali iki dönüş, takım yarışında ve şamandıraya dokunmada tek dönüş
  P.penalize = function (b, turns) { b.pen = Math.min(3, Math.round(b.pen) + turns); b.rot = 0; b.cool = 8; b.owed = this.t; };
  P.foul = function (j, how) {
    if (j.bad.cool > 0 || j.bad.done) return; const n = this.cfg.team ? 1 : 2; this.penalize(j.bad, n); this.say('foul', j.bad, { other: j.ok, why: j.rule, n, how });
  };
  P.contact = function (a, c) {
    const p = this.pair(a, c), t = this.t; if (t - p.hit < 10) { p.hit = Math.max(p.hit, t - 5); return; }
    if (a.done || c.done) { if (a.done && c.done) return; p.hit = t; const f = a.done ? a : c; if (f.human) this.say('meddle', f); return; }       // 23.1
    if (t < -240 || t < 0 && !a.human && !c.human) return;    // hazırlık işaretinden önce ceza yok
    p.hit = t; if (!a.human && !c.human && Math.hypot(hx(a) * a.v - hx(c) * c.v, hy(a) * a.v - hy(c) * c.v) < 1 + Math.random() * 1.5) return;      // iki bilgisayar teknesi hafif dokunuşu protesto etmez
    p.th = p.inc = null; this.foul(this.judge(a, c), 'hit');
  };
  // kural 31: start öncesi start şamandıraları, sonra bacağın başındaki ve sonundaki şamandıralar
  P.touch = function (b, o) {
    if (b.cool > 0 || b.done || b.pen > 0 || this.t < -240) return; const l = b.leg < 0 ? 'start' : this.legs[b.leg];
    if (o.id === 'T' ? l === 'start' : o.id === 'gate' ? l !== 'gate' && !(l === 'up' && b.leg > 0) : l === 'gate' || b.leg > 1 && l === 'up') return;
    for (const p of this.pairs.values()) { const q = p.a === b ? p.c : p.c === b ? p.a : null; if (q && this.t - p.hit < 3) { b.cool = 5; return; } if (q && p.room && p.room.e === b && Math.hypot(q.x - b.x, q.y - b.y) < 1.15 * this.B.L) { b.cool = 5; return this.say('exon', b, { other: q }); } }      // 43.1, 44.1(a)
    this.penalize(b, 1); this.say('touch', b, { mark: o.id !== 'rc', n: 1 });
  };

  // ---- izleme ----
  P.pair = function (a, c) { if (a.id > c.id) [a, c] = [c, a]; const M = this.pairs || (this.pairs = new Map()), i = a.id * 64 + c.id; let p = M.get(i); if (!p) M.set(i, p = { a, c, hit: -1e3, since: -1e3, ovAt: -1e3 }); return p; };
  P.track = function (b) {
    const s = sgn(b.twa), am = Math.abs(b.twa), up = this.opt(b.tws, 0).up, M = this.mark;
    const z = b.leg >= 0 && this.legs[b.leg] === 'up' && this.hullTo(b, M) < this.zoneR();
    if (b.sd && s !== b.sd) { b.sw = this.t; if (am < 90) { b.tk = true; b.htw = this.t; if (z && s < 0) b.tz = true; } }
    if (b.tk && am >= up - 4) { b.tk = false; b.tkEnd = this.t; }
    b.zs = z ? b.zs && s < 0 : s < 0; if (!z) b.tz = false; b.sd = s;
    if (this.tick % 9 === 0) { const h = b.hist || (b.hist = []); h.push({ x: b.x, y: b.y, h: b.h, v: b.v, twa: b.twa }); if (h.length > 14) h.shift(); }
  };
  P.look = function (a, c) {
    const L = this.B.L, t = this.t, D = Math.hypot(a.x - c.x, a.y - c.y); if (D > 12 * L) { const q = this.pairOf(a, c); if (q && t - q.hit > 10) this.pairs.delete(a.id * 64 + c.id); return; }
    const p = this.pair(a, c), [g, n] = this.row(a, c), k = g === a ? c : a, same = sgn(a.twa) === sgn(c.twa), ov = (same || Math.min(Math.abs(a.twa), Math.abs(c.twa)) > 90) && this.over(a, c), fresh = b => t - (b.sw ?? -99) < .35 || t - (b.tkEnd ?? -99) < .35;
    // 15 ve 17: yol hakkı nasıl kazanıldı
    if (p.k !== k) { const from = p.n === '12' && n === '11'; p.by = p.k && (fresh(k) || from) ? k : g; p.since = t; if (from && Math.abs(this.lat(a, c)) < 2.3 * L) p.r17 = k; p.k = k; }
    p.n = n; if (ov && !p.ov) p.ovAt = t; p.ov = ov;
    if (p.r17 && (!same || !ov || Math.abs(this.lat(a, c)) > 2.4 * L)) p.r17 = null;
    this.markRoom(a, c, p);
    // 20: "Tramola için yer"
    const q = p.ask;
    if (q) {
      if (q.d.human && !q.ans && (q.d.htw ?? -99) > q.t) q.ans = true;
      if (q.d.human && !q.ans && t - q.t > 5) { p.ask = null; this.foul({ bad: q.d, ok: q.h, rule: '20.2' }, 'mute'); }
      else if ((q.h.htw ?? -99) > q.t && !q.h.tk || t - q.t > 11) p.ask = null;
    }
    if (a.done || c.done || t < -240 || !a.human && !c.human) return;
    // dokunmadan kaçınma: yol hakkı olan son anda dönmek zorunda kaldıysa olay kaydedilir, "Protesto!" ile ceza olur
    const w = nearest(a, c, 4), th = p.th;
    if (th && t - th.t > 2.2) p.th = null;
    else if (th) { const { ok, bad } = th.j; if (Math.abs(wrap(ok.h - th.k)) > 18 && Math.abs(wrap(bad.h - th.g)) < 10 && D > .6 * L) { p.th = null; p.inc = { t, j: th.j }; if (ok.human) this.say('near', ok, { other: bad, why: th.j.rule }); else if (bad.cool <= 0) { this.say('hail', ok, { w: 'protesto' }); this.foul(th.j, 'near'); } } }
    else if (w.t < 2.2 && w.d < .5 * L && a.v + c.v > 1 && t - p.hit > 6) { const j = this.judge(a, c); p.th = { t, j, k: j.ok.h, g: j.bad.h }; }
    // bilgisayar tekneleri de oyuncuya seslenir
    const [dg, dn] = this.duty(a, c), dk = dg === a ? c : a, word = { 10: 'sancak', 11: 'alti', 18: 'ic' }[dn];
    if (dg.human && !dk.human && word && t > -60 && w.t < 3.5 && w.d < .8 * L && t - (dk.said ?? -99) > 14) { dk.said = t; this.say('hail', dk, { w: word }); }
  };
  P.markRoom = function (a, c, p) {
    const L = this.B.L, t = this.t, Z = this.zoneR(), r = p.room;
    if (r) {
      const e = r.e, m = r.m, astern = (m.x - e.x) * hx(e) + (m.y - e.y) * hy(e) < -.6 * L && e.leg > r.leg;
      if (e.done || r.o.done || this.hullTo(e, m) > Z + .5 || (e.htw ?? -99) > r.t || astern || r.late && !p.ov) { p.room = null; if (astern) p.gave = m.id + r.leg; }                 // 18.1(b), 18.2(b)
      return;
    }
    if (a.leg < 0 || a.leg !== c.leg || a.done || c.done) { p.z = ''; return; }
    for (const m of this.marks(this.legs[a.leg])) {
      const za = this.inZone(a, m), zc = this.inZone(c, m); if (!za && !zc) { if (p.z === m.id) p.z = ''; continue; }
      const first = p.z !== m.id; if (p.gave === m.id + a.leg) return;
      if (m.id === 'T' && sgn(a.twa) !== sgn(c.twa)) { p.z = m.id; return; }
      p.z = m.id; let e = null, late = !first;
      if (this.over(a, c)) { e = this.lat(a, c) * m.s > 0 ? a : c; const o = e === a ? c : a; if (late && t - p.ovAt < 1.5 && this.hullTo(o, m) < 1.5 * L) return; }      // 18.2(d): sonradan araya giren, yer kalmadıysa hak kazanmaz
      else if (first && za !== zc) e = za ? a : c;
      if (e) p.room = { e, o: e === a ? c : a, m, leg: a.leg, t, late };
      return;
    }
  };
  P.watchRules = function () {
    for (const b of this.boats) this.track(b);
    if (this.tick % 3) return; const B = this.boats;
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) this.look(B[i], B[j]);
  };

  // ---- seslenme ----
  // 20.1: orsada giderken yakında, büyük dönüş gerektiren engel var mı
  P.blocked = function (b) {
    if (Math.abs(b.twa) > this.opt(b.tws, 0).up + 9 || b.v < .5) return false; const L = this.B.L;
    if (this.wall) for (let s = 1; s <= 7; s += 1.5) if (this.wall(b.x + hx(b) * b.v * s, b.y + hy(b) * b.v * s) + L * .5 > -1) return true;
    for (const o of this.boats) if (o !== b && !o.done && sgn(o.twa) !== sgn(b.twa) && b.twa > 0 && Math.hypot(o.x - b.x, o.y - b.y) < 9 * L) { const w = nearest(b, o, 6); if (w.t > .3 && w.d < L) return true; }
    for (const o of this.obst) if (o.id === 'rc') { const f = (o.x - b.x) * hx(b) + (o.y - b.y) * hy(b), l = (o.x - b.x) * hy(b) - (o.y - b.y) * hx(b); if (f > 0 && f < 5 * L && Math.abs(l) < o.r + .5 * L && this.t > 0 && b.leg >= 0) return true; }
    return false;
  };
  // tramolada yolunu kesecek, aynı kontradaki rüzgar üstü tekne
  P.upwind = function (b) { let r = null, d = 4 * this.B.L; for (const o of this.boats) if (o !== b && !o.done && sgn(o.twa) === sgn(b.twa) && Math.abs(o.twa) < 90) { const q = Math.hypot(o.x - b.x, o.y - b.y); if (q < d && this.lat(o, b) * b.twa < 0) { d = q; r = o; } } return r; };
  P.hail = function (b, w) {
    if (!Object.hasOwn(HAILS, w) || this.clock - (b.hailAt ?? -9) < 1) return; b.hailAt = this.clock;
    if (w === 'yer') {
      const o = this.upwind(b); if (b.done || !o || !this.blocked(b)) return this.say('nohail', b);
      const p = this.pair(b, o); if (!p.ask) { p.ask = { h: b, d: o, t: this.t }; this.say('hail', b, { w, other: o }); if (!o.human) { p.ask.ans = true; this.say('hail', o, { w: 'sendon', other: b }); } } return;
    }
    if (w === 'sendon') for (const p of (this.pairs || new Map()).values()) if (p.ask && p.ask.d === b && !p.ask.ans) { p.ask.ans = true; return this.say('hail', b, { w, other: p.ask.h }); }
    this.say('hail', b, { w });
    if (w === 'sancak' || w === 'ic' || w === 'alti') for (const o of this.boats) if (!o.human && !o.done && o !== b && Math.hypot(o.x - b.x, o.y - b.y) < 9 * this.B.L && this.givesWay(o, b)) o.alert = this.t + 6;
    if (w === 'protesto') { for (const p of (this.pairs || new Map()).values()) if (p.inc && p.inc.j.ok === b && this.t - p.inc.t < 10) { const j = p.inc.j; p.inc = null; if (j.bad.cool <= 0 && !j.bad.done) return this.foul(j, 'near'); } this.say('noprot', b); }
  };
  // şu an söylemesi doğru olan seslenme (düğmenin önerisi); yalnız konumlara bakar, sunucu gerekmez
  P.hint = function (b) {
    if (b.done || this.t < -60) return null; const L = this.B.L; let r = null, far = 9 * L;
    if (this.upwind(b) && this.blocked(b)) return 'yer';
    for (const o of this.boats) {
      if (o === b || o.done) continue; const d = Math.hypot(o.x - b.x, o.y - b.y); if (d > far) continue;
      if (b.leg >= 0 && o.leg === b.leg && d < 4 * L && this.over(b, o)) { const m = this.marks(this.legs[b.leg]).find(m => this.inZone(b, m) || this.inZone(o, m)); if (m && !(m.id === 'T' && sgn(o.twa) !== sgn(b.twa)) && this.lat(b, o) * m.s > 0) { r = 'ic'; far = d; continue; } }
      const [g, n] = this.row(b, o), w = nearest(b, o, 6); if (g === o && w.d < 1.3 * L && (n === '10' || n === '11' && d < 3 * L)) { r = n === '10' ? 'sancak' : 'alti'; far = d; }
    }
    return r;
  };

  // ---- start kuralları (30) ve yarış dışı ----
  P.dsq = function (b, why) { b.dq = why; b.done = 99; b.time = 0; b.pen = 0; b.ocs = false; this.out = (this.out || 0) + 1; this.finished++; this.say('dsq', b, { why }); };
  // teknenin en ileri noktası hattın parkur tarafında mı; I bayrağında uzantıdan dolanma
  P.preStart = function (b, top, was) {
    const F = this.cfg.flag, M = this.mark, h = this.half;
    if (b.round && was > 0 && top <= 0 && Math.abs(b.x) > h) { b.round = false; if (this.t < 0) this.say('rounded', b); }
    if (this.t >= 0 || this.t < -60 || top <= 0 || !F || F === 'P') return;
    if (F === 'I') { if (!b.round) { b.round = true; this.say('iflag', b); } return; }
    const k = clamp(1 - top / M.y, 0, 1); if (b.x > M.x + (-h - M.x) * k && b.x < M.x + (h - M.x) * k) this.dsq(b, F === 'U' ? 'UFD' : 'BFD');
  };
  Object.assign(root.Yelken, { HAILS });
})(typeof window === 'undefined' ? globalThis : window);
