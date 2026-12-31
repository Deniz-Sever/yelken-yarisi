// Oda sunucusuna bağlantı ve gecikme gizleme.
// Ekrandaki an, "şimdi yolladığım komutun sunucuya varacağı an"dır. Kendi teknen sunucunun son bildirdiği yerden
// başlayıp henüz işlenmemiş komutlarla yeniden oynatılır; rakipler aynı ana ileri tahminle taşınır.
{
  const { Sim, wrap, clamp, RAD } = Yelken, clockS = () => performance.now() / 1000, H = 1 / 60;

  class NetSim extends Sim {
    constructor(m) {
      super({ ...m.cfg, watch: true });
      this.seat = m.seat; this.pend = []; this.off = null; this.offs = []; this.base = m.s.t - clockS(); this.heard = clockS();
      this.boats.forEach((b, i) => { b.name = i === m.seat ? 'Sen' : m.boats[i][0]; b.human = !!m.boats[i][1]; b.me = i === m.seat; b.skill = 1; b.ex = b.ey = b.eh = b.acc = 0; });
      this.me = this.boats[Math.max(0, m.seat)];
      this.apply(m.s, m.g, null, true); this.rank();
    }
    // start verildi: yarış saati j kadar ileri atlar
    jump(j) { this.t += j; this.base += j; if (this.off != null) this.off += j; this.offs = this.offs.map(v => v + j); for (const c of this.pend) c.t += j; for (const b of this.boats) b.seen = 0; this.wait = 0; }
    get host() { return !!this.wait && this.wait === this.seat + 1; }                // startı ben vereceğim
    // Saat farkı: yoklama mesajı sunucuya vardığında yarış saati kaçtı? Geç varanlar da yetişsin diye yükseğe yakın değer alınır.
    clocked(sent, t) {
      this.offs.push(t - sent); if (this.offs.length > 24) this.offs.shift();
      const s = this.offs.slice().sort((x, y) => x - y), mid = s[s.length >> 1]; this.off = Math.min(s[Math.floor((s.length - 1) * .85)], mid + .1) + .012;
    }
    goal() { return clockS() + (this.off == null ? this.base : this.off); }
    // rakip: dönüşünün biteceği yönü bilerek ilerlet
    glide(b, o, dt) {
      const eff = clamp(.24 + Math.abs(o.v) / 1.6, .24, 1) * this.B.turn, r = b.aimTo > 900 ? b.rate : clamp(wrap(b.aimTo - o.h) * 2.6, -eff, eff);
      o.h = wrap(o.h + r * dt); o.v = Math.max(-.5, o.v + b.acc * dt); o.x += Math.sin(o.h * RAD) * o.v * dt; o.y += Math.cos(o.h * RAD) * o.v * dt; o.r = r;
    }
    apply(s, g, me, hard) {
      const now = this.goal(); this.heard = clockS(); if (hard || Math.abs(now - this.t) > .6) { this.t = now; hard = true; }
      const P = this.t, span = clamp(P - s.t, 0, 1.5), clock = s.c + (P - s.t); this.finished = s.f; this.wait = s.w || 0; let crew = false;
      if (g) this.setGusts(g);
      s.b.forEach((a, i) => {
        const b = this.boats[i]; if (!a) { if (!b.off) { this.park(b); crew = true; } return; } if (b.off) { b.off = false; b.seen = 0; b.x = b.y = 1e5; crew = true; } b.leg = a[8]; b.ocs = !!a[9]; b.pen = a[10]; b.done = a[11]; b.time = a[12]; b.dq = a[18] || ''; b.round = !!a[19]; if (i !== this.seat || !me) b.trim = a[20] || null; if (i === this.seat && me) return;
        const gap = s.t - (b.seen || 0); b.acc = !hard && gap > .03 && gap < 1 ? clamp(b.acc * .6 + (a[3] - b.sv) / gap * .4, -1.5, 1.5) : 0; b.seen = s.t; b.sv = a[3];
        b.rate = a[4]; b.sheet = a[5]; b.spin = a[6]; b.spinOn = !!a[7]; b.mode = a[13]; b.vside = a[14]; b.vup = !!a[15]; b.turnTo = a[16]; b.aimTo = a[17];
        const o = { x: a[0], y: a[1], h: a[2], v: a[3] }; for (let q = span; q > 1e-4; q -= 1 / 30) this.glide(b, o, Math.min(q, 1 / 30));
        b.v = o.v; this.blend(b, b.x, b.y, b.h, o.x, o.y, o.h, hard);
      });
      this.clock = clock; if (me && this.seat >= 0) this.replay(s, me, clock, span, hard); if (crew) { this.rank(); if (this.seat < 0 && this.me.off && this.order[0]) this.me = this.order[0]; }
    }
    replay(s, me, clock, span, hard) {
      const b = this.me, x = b.x, y = b.y, h = b.h, steer = b.steer, sheet = b.sheet, pull = b.pull, ev = this.events.length, P = this.t; this.pend = this.pend.filter(c => c.n > me.a && c.t > s.t - 2);   // 2 sn'de işlenmeyen komut sunucuya ulaşmamıştır
      const { a, ...st } = me; Object.assign(b, st); this.clock = s.c; this.t = s.t; let k = 0;
      b.twa = wrap(b.h - this.dirAt(b.x, b.y)); b.tws = this.wind(b.x, b.y) * b.dirty;      // tramola ve VMG yönü bunlardan seçilir: o anın değeri olmalı
      for (let q = span; q > 1e-4; q -= H) { while (k < this.pend.length && this.pend[k].t <= this.t + H / 2) this.command(b, this.pend[k++]); const d = Math.min(q, H); this.move(b, d); this.clock += d; this.t += d; }
      while (k < this.pend.length) this.command(b, this.pend[k++]);
      this.events.length = ev; this.t = P; this.clock = clock; b.steer = steer; b.sheet = sheet; b.pull = pull; this.blend(b, x, y, h, b.x, b.y, b.h, hard);
    }
    // ekrandaki yer sıçramaz: fark saklanır, step() içinde eritilir
    blend(b, x, y, h, nx, ny, nh, hard) {
      b.ex = nx - x; b.ey = ny - y; b.eh = wrap(nh - h); if (hard || Math.hypot(b.ex, b.ey) > 12) { b.x = nx; b.y = ny; b.h = nh; b.ex = b.ey = b.eh = 0; } else { b.x = x; b.y = y; b.h = h; }
    }
    step(real) {
      const was = this.t, d = this.goal() - this.t, dt = real * (1 + clamp(d * 2, -.12, .12)); if (this.beat) this.beat();
      this.drift(dt); if (Math.abs(d) > .6) { this.clock += d; this.t += d; }
      for (const b of this.boats) {
        if (b.off) continue; const own = b.id === this.seat; if (own) this.move(b, dt); else { this.glide(b, b, dt); b.rate = b.r; b.twa = wrap(b.h - this.dirAt(b.x, b.y)); b.tws = this.wind(b.x, b.y); b.spin = clamp(b.spin + (b.spinOn ? dt / 3.2 : -dt / 2.4), 0, 1); }
        const k = 1 - Math.exp(-real * (own ? 6 : 7)), px = b.ex * k, py = b.ey * k, ph = b.eh * k; b.x += px; b.y += py; b.h = wrap(b.h + ph); b.ex -= px; b.ey -= py; b.eh -= ph;
      }
      if (this.t - was < .3) { if (was < 0 && this.t >= 0) this.say('horn', this.me); for (const s of [240, 180, 120, 60, 30, 10, 5, 4, 3, 2, 1]) if (was < -s && this.t >= -s) this.say('count', this.me, s); }
      if ((this.tick = (this.tick || 0) + 1) % 10 === 0) this.rank();
    }
  }

  // sayfa başka yerdeyse (GitHub Pages) odalar bu adresteki sunucudadır; evde ve sunucunun kendi sayfasında boş kalır
  let far = ''; try { const s = new URL(YELKEN_SUNUCU).origin; if (s !== location.origin && (location.protocol === 'https:' || s.startsWith('http://localhost:'))) far = s; } catch (e) { }
  const base = far || location.origin;
  // on: {init(sim, cfg), person(i), go(), weak(), lost(), fail(mesaj), end()}
  function connect(first, on) {
    let ws, sim = null, token, room, shut = false, tries = 0, prev = '', seq = 0, ping = 0, pinged = 0, warned = 0; const sent = new Map();
    const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
    // ilk saniyede sık, sonra saniyede bir yoklama; veri kesilirse haber ver
    function beat() {
      const now = clockS(); if (now - sim.heard > 1.5 && now - warned > 5 && ws.readyState === 1 && now - pinged < 2) { warned = now; if (on.weak) on.weak(); }
      if (now - pinged < (ping < 8 ? .12 : 1)) return; pinged = now; sent.set(++ping, now); sent.delete(ping - 12); send({ k: 'ping', n: ping });
    }
    // komut hemen ekranda işler; saati ve sırasıyla sunucuya gider, onaylanana kadar saklanır
    function order(o) { if (!sim) return; o.n = ++seq; o.t = Math.round(sim.t * 1e4) / 1e4; sim.pend.push(o); if (sim.pend.length > 120) sim.pend.shift(); send(o); }
    function open(msg) {
      ws = new WebSocket(base.replace(/^http/, 'ws') + '/ws');
      ws.onopen = () => send(msg);
      ws.onmessage = e => {
        if (shut) return; const m = JSON.parse(e.data);
        if (m.k === 'init') { const again = !!sim; sim = new NetSim(m); token = m.token; room = m.id; tries = 0; prev = ''; ping = pinged = seq = 0; sent.clear(); sim.beat = beat; on.init(sim, { ...m.cfg, watch: m.seat < 0 }, again); }
        else if (m.k === 'err') { shut = true; on.fail(m.m); }
        else if (!sim) return;
        else if (m.k === 's') sim.apply(m.s, m.g, m.me);
        else if (m.k === 'go') { sim.jump(m.j); on.go(); }
        else if (m.k === 'pong') { if (sent.has(m.n)) { sim.clocked(sent.get(m.n), m.t); sent.delete(m.n); } }
        else if (m.k === 'e') { for (const x of m.e) if (x.y !== 'count') sim.events.push({ type: x.y, b: sim.boats[x.b], data: x.d && x.d.other != null ? { ...x.d, other: sim.boats[x.d.other] } : x.d }); }
        else if (m.k === 'p') { const b = sim.boats[m.i]; b.human = !!m.human; if (m.i !== sim.seat && b.name !== m.name) { b.name = m.name; on.person(m.i); } }
        else if (m.k === 'end') { shut = true; on.end(); }
      };
      ws.onclose = e => {
        if (shut) return;
        if (e.code === 4001) { shut = true; return on.fail('Bu tekne başka bir pencerede açıldı'); }
        if (!sim || ++tries > 12) { shut = true; return on.fail(sim ? 'Bağlantı kesildi' : far ? 'Oda sunucusu uyanıyor, bir dakika sonra yeniden dene' : 'Oda sunucusuna ulaşılamadı'); }
        if (tries === 1) on.lost();
        setTimeout(() => { if (!shut) open({ ...(token ? { k: 'join', token } : { k: 'watch' }), id: room, pass: first.pass }); }, 1200);
      };
    }
    open(first);
    return {
      cmd(k) { order({ k }); },
      begin() { send({ k: 'start' }); },
      hail(w) { send({ k: 'hail', w }); },
      input(s, e) { const n = s + '|' + e; if (n !== prev) { prev = n; order({ k: 'in', s, e }); } },
      close() { if (shut) return; shut = true; send({ k: 'leave' }); ws.close(); }
    };
  }
  // Sunucu varsa oda listesi, yoksa null
  const rooms = () => fetch(base + '/api/rooms', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(o => o && Array.isArray(o.rooms) ? o : null).catch(() => null);
  Yelken.Net = { connect, rooms, far: !!far };
}
