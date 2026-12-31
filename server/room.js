// Yarış odaları. Yarışı sunucu yürütür; oyuncu yalnızca komut yollar, konum veya hız yollayamaz.
// Bağlantı türünden bağımsızdır: conn.send(obj) / conn.close() yeter.
require('../sim.js');
const { Sim, BOATS, clamp, trimFor } = globalThis.Yelken;
const PLACES = ['bodrum', 'yalikavak', 'bitez', 'turgutreis'];
const LIMIT = { rooms: 50, watchers: 20, empty: 20, race: 900, after: 60, late: -5, wait: 1800 };      // wait: kuran başlatmazsa sayım yarım saatin sonunda kendiliğinden başlar
const id = () => globalThis.crypto.randomUUID();
const int = (v, a, b, d) => Number.isFinite(+v) ? clamp(Math.round(+v), a, b) : d;
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, r4 = v => Math.round(v * 1e4) / 1e4;
const nick = s => String(s == null ? '' : s).normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Yelkenci';
// şifrede büyük/küçük harf ve baştaki, sondaki boşluk önemsiz; söylemesi ve telefonda yazması kolay olsun
const word = s => typeof s === 'string' ? s.normalize('NFC').trim().toLocaleLowerCase('tr').slice(0, 20) : '';

function clean(c) {
  c = c && typeof c === 'object' ? c : {};
  const team = int(c.team, 0, 4, 0);
  return {
    boat: Object.hasOwn(BOATS, c.boat) ? c.boat : '420', place: PLACES.includes(c.place) ? c.place : 'bodrum', wind: int(c.wind, 1, 30, 12),
    startMin: [1, 2, 3, 5].includes(+c.startMin) ? +c.startMin : 1, laps: int(c.laps, 1, 2, 1), team, count: team ? team * 2 : int(c.count, 1, 30, 8), bots: c.bots !== false,
    flag: ['P', 'I', 'U', 'B'].includes(c.flag) ? c.flag : 'P'
  };
}

class Room {
  constructor(cfg, host) {
    this.id = id().slice(0, 8); this.host = host; this.cfg = { ...cfg, room: host + ' yarışı' };
    this.sim = new Sim({ ...cfg, watch: true, startIn: Math.max(LIMIT.wait, cfg.startMin * 60 + 1) }); this.wait = true; this.boss = 0;      // boss: startı verecek yer
    if (!cfg.bots) { for (const b of this.sim.boats) this.sim.park(b); this.sim.rank(); }
    // hepsi bilgisayarla başlar, oyuncular tekne devralır
    this.seats = this.sim.boats.map(() => null);             // {token, conn}
    this.watchers = new Set(); this.acc = 0; this.snap = 0; this.gust = 0; this.idle = 0; this.over = 0; this.dead = false;
  }
  get humans() { return this.sim.boats.filter(b => b.human).length; }
  info() { const c = this.cfg; return { id: this.id, name: c.room, host: this.host, boat: c.boat, place: c.place, wind: c.wind, startMin: c.startMin, laps: c.laps, team: c.team, max: c.count, bots: c.bots ? 1 : 0, wait: this.wait ? 1 : 0, lock: this.pass ? 1 : 0, inn: this.humans, t: this.wait ? -c.startMin * 60 : Math.round(this.sim.t * 10) / 10 }; }
  // startı odayı kuran verir; tekneler yerine döner, sayım baştan başlar
  go() {
    if (!this.wait) return; const s = this.sim, t = -this.cfg.startMin * 60, j = t - s.t; this.wait = false; s.t = t; s.pairs = new Map(); s.events.length = 0;
    for (const b of s.boats) if (!b.off) s.berth(b); for (const q of this.seats) if (q && q.q) q.q.length = 0; s.rank(); this.all({ k: 'go', j }); this.snap = 1;
  }
  // kuran çıkar veya 10 saniyeden uzun koparsa startı odadaki sıradaki oyuncu verir
  lead() {
    const q = this.seats[this.boss]; if (this.sim.t >= -this.cfg.startMin * 60) { this.wait = false; return; }
    if (!q || !q.conn && Date.now() - q.gone > 10000) { const i = this.seats.findIndex(s => s && s.conn); if (i >= 0) this.boss = i; }
    if (!this.cfg.bots) this.seats.forEach((s, i) => { const b = this.sim.boats[i]; if (s && !s.conn && !b.off && Date.now() - s.gone > 20000) { this.sim.park(b); this.sim.rank(); } });
  }
  *conns() { for (const s of this.seats) if (s && s.conn) yield s.conn; yield* this.watchers; }
  all(o) { const s = JSON.stringify(o); for (const c of this.conns()) c.send(s); }
  init(conn, seat, token) {
    const s = this.sim;
    conn.send({ k: 'init', id: this.id, seat, token, cfg: { ...this.cfg, mark: s.mark }, boats: s.boats.map(b => [b.name, b.human ? 1 : 0]), s: this.state(), g: this.gusts() });
  }
  join(conn, name, token) {
    let i = token ? this.seats.findIndex(s => s && s.token === token) : -1;
    if (i >= 0) { const old = this.seats[i].conn; this.seats[i].conn = conn; if (old && old !== conn) old.close(4001); }
    else {
      if (this.sim.t > LIMIT.late) return 'Bu yarışın startı verildi, izleyebilirsin';
      i = this.seats.findIndex(s => !s || (!s.conn && Date.now() - s.gone > 20000)); if (i < 0) return 'Bu oda doldu';
      name = nick(name); const used = new Set(this.seats.filter(Boolean).map(s => s.name)); let n = name, k = 2; while (used.has(n)) n = name + ' ' + k++;
      const same = this.sim.boats.findIndex((b, j) => j !== i && b.name === n);        // bilgisayar teknesi adını oyuncuya bırakır
      if (same >= 0) { this.sim.boats[same].name = this.sim.boats[i].name; this.all({ k: 'p', i: same, name: this.sim.boats[same].name, human: 0 }); }
      this.seats[i] = { token: id(), conn, name: n };
    }
    const b = this.sim.boats[i], seat = this.seats[i];
    if (b.off) { b.human = true; this.sim.berth(b); this.sim.rank(); }
    Object.assign(b, { name: seat.name, human: true, skill: 1, mode: 'hold', tgt: b.h, steer: 0, sheet: 1, pull: 0, trim: trimFor(Math.abs(b.twa)), wp: null, vside: b.twa < 0 ? -1 : 1 });
    this.wire(conn, i); this.init(conn, i, seat.token); this.all({ k: 'p', i, name: b.name, human: 1 });
  }
  watch(conn) { if (this.watchers.size >= LIMIT.watchers) return 'İzleyici yeri doldu'; this.watchers.add(conn); this.wire(conn, -1); this.init(conn, -1); }
  wire(conn, i) {
    let n = 0, sec = 0; const seat = this.seats[i]; if (seat) { seat.q = []; seat.ack = 0; }
    conn.onmessage = m => {
      const now = Math.floor(Date.now() / 1000); if (now !== sec) { sec = now; n = 0; } if (++n > 60) return;
      if (m.k === 'leave') return this.leave(conn, i, true);
      if (m.k === 'ping') return conn.send({ k: 'pong', n: Number(m.n) || 0, t: r3(this.sim.t) });
      if (m.k === 'start') { if (this.wait && i === this.boss && seat && seat.conn === conn) this.go(); return; }
      if (m.k === 'hail') { if (seat && seat.conn === conn) this.sim.hail(this.sim.boats[i], String(m.w)); return; }
      if (i >= 0 && this.seats[i] && this.seats[i].conn === conn) this.queue(this.seats[i], m);
    };
    conn.onclose = () => this.leave(conn, i, false);
  }
  // Bilerek çıkan yerini boşaltır; bağlantısı kopan yerine dönebilir. İki durumda da tekneyi bilgisayar sürer; botsuz odada bilerek çıkanın teknesi kalkar.
  leave(conn, i, gone) {
    if (i < 0) { this.watchers.delete(conn); return; }
    const s = this.seats[i]; if (!s || s.conn !== conn) return;
    s.conn = null; s.gone = Date.now(); const b = this.sim.boats[i]; b.human = false; b.trim = null; b.sheet = 1; b.skill = .95; b.steer = 0; b.side = b.twa < 0 ? -1 : 1; if (gone) { this.seats[i] = null; if (!this.cfg.bots && !b.done) { this.sim.park(b); this.sim.rank(); } }
    this.all({ k: 'p', i, name: b.name, human: 0 });
  }
  // Komut, istemcinin yazdığı yarış saatinde işlenir. Geçmişe işlenmez, en çok yarım saniye bekletilir, sıra bozulmaz.
  queue(seat, m) {
    if (seat.q.length > 60) return; const now = this.sim.t, prev = seat.q.length ? seat.q[seat.q.length - 1].at : now;
    seat.q.push({ m, at: Math.max(prev, Math.min(now + .5, Number.isFinite(m.t) ? m.t : now)) });
  }
  due() { this.seats.forEach((s, i) => { while (s && s.conn && s.q.length && s.q[0].at <= this.sim.t + 1 / 120) { const { m } = s.q.shift(); this.sim.command(this.sim.boats[i], m); if (Number.isFinite(m.n)) s.ack = Math.max(s.ack, m.n); } }); }
  // oyuncunun kendi teknesinin tam durumu: istemci buradan başlayıp henüz işlenmemiş komutlarını yeniden oynatır
  mine(i) { const b = this.sim.boats[i]; return { a: this.seats[i].ack, x: r4(b.x), y: r4(b.y), h: r4(b.h), v: r4(b.v), rate: r2(b.rate), rud: r3(b.rud), dirty: r3(b.dirty), tgt: r3(b.tgt), keep: b.keep, steer: b.steer || 0, sheet: r3(b.sheet), trim: r3(b.trim), pull: b.pull, mode: b.mode, vside: b.vside || 1, vup: !!b.vup, turnTo: r3(b.turnTo || 0), spin: r3(b.spin), spinOn: b.spinOn, pen: b.pen, auto: !!b.auto, rot: r3(b.rot), still: r3(b.still || 0), pdir: b.pdir || 1, pside: b.pside || 1 }; }
  state() {
    const s = this.sim;
    return { t: r3(s.t), c: r3(s.clock), f: s.finished, w: this.wait ? this.boss + 1 : 0, b: s.boats.map(b => b.off ? 0 : [r2(b.x), r2(b.y), r2(b.h), r3(b.v), r2(b.rate), r2(b.sheet), r2(b.spin), b.spinOn ? 1 : 0, b.leg, b.ocs ? 1 : 0, r2(Math.max(0, b.pen)), b.done, b.done ? r2(b.time) : 0, b.mode, b.vside || 1, b.vup ? 1 : 0, r2(b.turnTo || 0), b.human && b.steer || b.mode === 'pen' ? 999 : r2(b.tgt), b.dq, b.round ? 1 : 0, b.human ? r2(b.trim) : 0]) };
  }
  gusts() { return this.sim.packGusts(); }
  tick(dt) {
    const s = this.sim; this.acc += Math.min(dt, .5); if (this.wait) this.lead();
    while (this.acc >= 1 / 60) { this.due(); s.step(1 / 60); this.acc -= 1 / 60; }
    const ev = s.events.filter(e => !/^(tack|gybe|hoist|drop)$/.test(e.type)).map(e => ({ y: e.type, b: e.b.id, d: e.data && e.data.other ? { ...e.data, other: e.data.other.id } : e.data }));
    s.events.length = 0; if (ev.length) this.all({ k: 'e', e: ev });
    if ((this.snap += dt) >= 1 / 15) { this.snap %= 1 / 15; const o = { k: 's', s: this.state() }; if ((this.gust -= 1 / 15) <= 0) { this.gust = 1; o.g = this.gusts(); }
      const j = JSON.stringify(o), head = j.slice(0, -1); this.seats.forEach((q, i) => { if (q && q.conn) q.conn.send(head + ',"me":' + JSON.stringify(this.mine(i)) + '}'); }); for (const c of this.watchers) c.send(j); }
    this.idle = this.conns().next().done ? this.idle + dt : 0;
    if (s.finished >= s.fleet) this.over += dt;
    if (this.idle > LIMIT.empty || this.over > LIMIT.after || s.t > LIMIT.race) { this.all({ k: 'end' }); this.dead = true; for (const c of [...this.conns()]) { c.onclose = () => { }; c.close(); } }
  }
}

class Lobby {
  // max verilirse (internet) oda sayısı sınırlanır, bir adres aynı anda en çok 2 oda kurar
  constructor(max) { this.rooms = new Map(); this.max = max || LIMIT.rooms; this.net = !!max; this.wrong = new Map(); }
  // şifreli odaya giriş: yerine dönen oyuncuya sorulmaz; bir adres dakikada 8, bütün adresler bir odada 60 yanlış deneme yapabilir
  barred(r, m, from) {
    if (!r.pass || m.k === 'join' && m.token && r.seats.some(s => s && s.token === m.token)) return;
    const now = Date.now(), W = this.wrong; if (W.size > 500) for (const [k, w] of W) if (w.end < now) W.delete(k);
    const L = [['a' + from, 8], ['o' + r.id, 60]].map(([k, max]) => { let w = W.get(k); if (!w || w.end < now) W.set(k, w = { n: 0, end: now + 60000 }); return { w, max }; });
    if (L.some(q => q.w.n >= q.max)) return 'Çok fazla yanlış şifre, bir dakika sonra dene';
    if (word(m.pass) === r.pass) return;
    if (word(m.pass)) for (const q of L) q.w.n++; return word(m.pass) ? 'Yanlış şifre' : 'Bu oda şifreli';
  }
  list() { return [...this.rooms.values()].map(r => r.info()); }
  open(conn, from) {                                               // ilk mesaj: create | join | watch
    const wait = setTimeout(() => conn.close(), 10000);       // hiçbir şey istemeyen bağlantı beklemez
    conn.onclose = () => clearTimeout(wait);
    conn.onmessage = m => {
      let r, err; clearTimeout(wait);
      if (m.k === 'create') {
        if (this.net && [...this.rooms.values()].filter(q => q.from === from).length >= 2) err = 'Kurduğun iki yarış hâlâ açık, onlardan birine katıl';
        else if (this.rooms.size >= this.max) err = 'Şu an çok fazla oda var, biraz sonra dene';
        else { r = new Room(clean(m.cfg), nick(m.name)); r.from = from; r.pass = word(m.pass); this.rooms.set(r.id, r); err = r.join(conn, m.name); }
      } else if (m.k === 'join' || m.k === 'watch') {
        r = this.rooms.get(String(m.id)); err = !r ? 'Bu yarış bitti veya kapandı' : this.barred(r, m, from) || (m.k === 'join' ? r.join(conn, m.name, m.token) : r.watch(conn));
      } else err = 'Geçersiz istek';
      if (err) { conn.send({ k: 'err', m: err }); conn.close(); }
    };
  }
  tick(dt) { for (const r of this.rooms.values()) { try { r.tick(dt); } catch (e) { console.error('oda hatası', r.id, e); r.dead = true; for (const c of [...r.conns()]) c.close(1011); } if (r.dead) this.rooms.delete(r.id); } }
}
module.exports = { Lobby, Room, clean, nick };
