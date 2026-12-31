// Oda sunucusu testi: node server/test.js  (sekiz parça aynı anda, 5193-5199 portlarında)
const { spawn } = require('child_process'), path = require('path'), assert = require('assert'), http = require('http');
const PART = process.argv[2];
if (!PART) { let bad = 0, n = 0; for (const p of ['kurallar', 'zaman', 'yaris', 'ag', 'internet', 'ayri', 'kuran', '']) spawn(process.execPath, p ? [__filename, p] : [path.join(__dirname, 'rules-test.js')], { stdio: 'inherit' }).on('exit', c => { bad |= c; if (++n === 8) { console.log(bad ? 'TEST HATASI' : 'Hepsi geçti'); process.exit(bad); } }); return; }
const PORT = PART === 'zaman' ? 5198 : PART === 'yaris' ? 5197 : PART === 'ag' ? 5196 : PART === 'internet' ? 5195 : PART === 'ayri' ? 5194 : PART === 'kuran' ? 5193 : 5199, URL_ = `ws://127.0.0.1:${PORT}/ws`, wait = ms => new Promise(r => setTimeout(r, ms));
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'serve.js'), ...(PART === 'ag' ? ['--ev'] : PART === 'internet' || PART === 'ayri' ? ['--internet'] : [])], { env: { ...process.env, PORT, ...(PART === 'internet' ? { SITE: 'https://yelken.example/', ODA: 3, GOOGLE_KOD: 'abc-1_"<' } : PART === 'ayri' ? { SITE: 'oda.example', SAYFA: 'https://ali.github.io/yelken-yarisi/' } : {}), YELKEN_HIZ: PART === 'zaman' ? 12 : PART === 'yaris' ? 8 : 1 }, stdio: 'inherit' });
function client(first) {
  const c = { all: [], ws: new WebSocket(URL_) };
  c.send = o => c.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); c.ws.onopen = () => c.send(first); c.ws.onclose = e => c.closed = e.code || 1;
  c.ws.onmessage = e => { const m = JSON.parse(e.data); c.all.push(m); if (m.k === 'init') c.init = m; if (m.s) c.s = m.s; if (m.k === 'err') c.err = m.m; };
  c.boat = i => c.s.b[i]; return c;
}
const until = async (f, w) => { for (let i = 0; i < 160; i++) { if (f()) return; await wait(50); } throw new Error('zaman aşımı: ' + w); };
const rooms = async () => (await (await fetch(`http://127.0.0.1:${PORT}/api/rooms`)).json()).rooms;
const ok = s => console.log('  tamam:', s);
(async () => {
  await wait(700);
  if (PART === 'zaman') return timing();
  if (PART === 'yaris') return race();
  if (PART === 'ag') return lan();
  if (PART === 'internet') return net();
  if (PART === 'ayri') return apart();
  if (PART === 'kuran') return host();
  const a = client({ k: 'create', name: 'Ayşe<script>', cfg: { boat: '420', count: 3, wind: 999, place: 'yok', startMin: 7 } }); await until(() => a.init, 'oda');
  assert.equal(a.init.seat, 0); assert.equal(a.init.cfg.wind, 30); assert.equal(a.init.cfg.place, 'bodrum'); assert.equal(a.init.cfg.startMin, 1); assert.equal(a.init.boats[0][0], 'Ayşescript'); ok('oda kuruldu, geçersiz ayarlar temizlendi');
  const r2 = client({ k: 'create', name: 'Ali', cfg: { count: 3 } }); await until(() => r2.init, 'oda 2'); const bn = r2.init.boats[2][0], r3 = client({ k: 'join', id: r2.init.id, name: bn }); await until(() => r3.init, 'isim'); assert.equal(r3.init.boats[1][0], bn); assert.notEqual(r3.init.boats[2][0], bn); r2.send({ k: 'leave' }); r3.send({ k: 'leave' }); ok('bilgisayarla aynı adı taşıyan oyuncu adını korudu');
  const id = a.init.id, b = client({ k: 'join', id, name: 'Ayşescript' }); await until(() => b.init, 'katılma');
  assert.equal(b.init.seat, 1); assert.equal(b.init.boats[1][0], 'Ayşescript 2'); assert.deepEqual(b.init.cfg.mark, a.init.cfg.mark); assert.equal((await rooms()).find(r => r.id === id).inn, 2); ok('ikinci oyuncu aynı odada, isim çakışmadı');
  const h0 = b.boat(1)[2]; b.send({ k: 'in', s: 1, e: 0 }); await wait(900); b.send({ k: 'in', s: 0, e: 0 }); await wait(200);
  const turn = ((b.boat(1)[2] - h0 + 540) % 360) - 180; assert.ok(turn > 8, 'dönüş ' + turn); assert.ok(Math.abs(a.boat(1)[2] - b.boat(1)[2]) < 3); ok('dümen işledi, iki istemci aynı tekneyi görüyor');
  const last = c => c.all.filter(m => m.me).pop(); b.send({ k: 'ping', n: 7 }); await until(() => b.all.some(m => m.k === 'pong' && m.n === 7 && Number.isFinite(m.t)), 'yoklama');
  const T = b.s.t; b.send({ k: 'in', s: 1, e: 0, n: 1, t: T + .4 }); b.send({ k: 'in', s: 0, e: 0, n: 2, t: T + 99 }); await until(() => last(b).me.a === 1, 'onay'); assert.ok(last(b).s.t >= T + .39 && last(b).me.steer === 1); await until(() => last(b).me.a === 2, 'onay 2'); assert.ok(b.s.t < T + 1.2, 'ileri tarihli komut ' + (b.s.t - T)); assert.equal(last(a).me.a, 0); ok('komut yazıldığı anda işlendi, onaylandı, ileri tarihli komut sınırlandı');
  const tr = c => last(c).me.trim, t0 = tr(b); b.send({ k: 'in', s: 0, e: 1 }); await wait(500); b.send({ k: 'in', s: 0, e: 0 }); await wait(200); const t1 = tr(b); assert.ok(t1 > t0 + 10, 'boşla ' + t0 + ' ' + t1); assert.ok(Math.abs(a.boat(1)[20] - t1) < .1);
  b.send({ k: 'in', s: 0, e: -99 }); await wait(500); b.send({ k: 'in', s: 0, e: 0 }); await wait(200); assert.ok(tr(b) < t1 - 8 && tr(b) > t1 - 25, 'al ' + t1 + ' ' + tr(b)); assert.equal(a.boat(2)[20], 0); ok('ıskota boşaltıldı, alındı, bırakılan yerde kaldı, öteki oyuncu da görüyor');
  const x0 = a.boat(1)[0]; a.send({ k: 'in', s: 0, x: 999, v: 99 }); a.send({ k: 's', s: { b: [] } }); a.send('bozuk{'); a.send('null'); a.send({ k: 'in', s: 'abc' }); await wait(300);
  assert.ok(Math.abs(a.boat(1)[0] - x0) < 5); assert.ok(a.boat(0)[3] < 6 && !a.closed); ok('sahte konum ve bozuk mesaj etkisiz');
  const w = client({ k: 'watch', id }); await until(() => w.init, 'izleme'); w.send({ k: 'tack' }); assert.equal(w.init.seat, -1); assert.equal((await rooms()).find(r => r.id === id).inn, 2); ok('izleyici girdi, yer kaplamadı');
  const hails = c => c.all.filter(m => m.k === 'e').flatMap(m => m.e).filter(e => e.y === 'hail'); b.send({ k: 'hail', w: 'sancak' }); b.send({ k: 'hail', w: 'e1' }); w.send({ k: 'hail', w: 'e2' }); a.send({ k: 'hail', w: '<b>' }); a.send({ k: 'hail', w: 'constructor' }); await until(() => hails(w).length, 'seslenme'); await wait(300);
  for (const c of [a, b, w]) { const h = hails(c).filter(e => e.b === 1); assert.equal(h.length, 1); assert.equal(h[0].d.w, 'sancak'); assert.ok(!hails(c).some(e => e.b === 0)); } ok('seslenme herkese gitti; art arda, bilinmeyen ve izleyiciden gelen geçmedi');
  a.send({ k: 'turns', n: 3 }); await wait(200); { const q = a.boat(0); assert.ok(q[13] !== 'pen' || q[10] > 0, 'cezasız dönüş ' + q); if (q[10] > 0) console.log('  not: bu tekne o sırada gerçekten cezalıydı, borç ' + q[10]); } ok('cezası olmayan ceza dönüşü başlatamadı');
  b.ws.close(); await until(() => a.all.some(m => m.k === 'p' && m.i === 1 && !m.human), 'devir'); const b2 = client({ k: 'join', id, token: b.init.token }); await until(() => b2.init, 'dönüş'); assert.equal(b2.init.seat, 1); ok('kopan oyuncu aynı tekneye döndü');
  const c = client({ k: 'join', id, name: 'Can' }); await until(() => c.init, 'üçüncü'); const d = client({ k: 'join', id, name: 'Dolu' }); await until(() => d.err, 'dolu'); ok('oda dolunca: ' + d.err);
  const g = client({ k: 'create', name: 'Gizli', pass: ' Çapa1 ', cfg: { count: 4 } }); await until(() => g.init, 'şifreli oda'); const gid = g.init.id, info = (await rooms()).find(r => r.id === gid); assert.equal(info.lock, 1); assert.ok(!JSON.stringify([info, g.all]).toLowerCase().includes('çapa')); assert.equal((await rooms()).find(r => r.id === id).lock, 0);
  const tryIn = async o => { const c = client({ id: gid, name: 'X', ...o }); await until(() => c.init || c.err, 'şifre'); return c; };
  assert.equal((await tryIn({ k: 'join' })).err, 'Bu oda şifreli'); assert.equal((await tryIn({ k: 'watch' })).err, 'Bu oda şifreli'); assert.equal((await tryIn({ k: 'join', pass: 'capa1' })).err, 'Yanlış şifre'); assert.equal((await tryIn({ k: 'join', pass: { a: 1 } })).err, 'Bu oda şifreli'); assert.equal((await tryIn({ k: 'join', token: 'uydurma' })).err, 'Bu oda şifreli');
  assert.ok((await tryIn({ k: 'join', pass: 'çapa1' })).init); assert.ok((await tryIn({ k: 'watch', pass: 'ÇAPA1' })).init); g.ws.close(); await wait(200); assert.equal((await tryIn({ k: 'join', token: g.init.token })).init.seat, 0); ok('şifreli oda: yalnız bilen girer ve izler, kopan şifresiz döner, şifre kimseye gitmez');
  for (let i = 0; i < 7; i++) assert.equal((await tryIn({ k: 'join', pass: 'x' + i })).err, 'Yanlış şifre'); assert.ok(/Çok fazla/.test((await tryIn({ k: 'join', pass: 'çapa1' })).err)); ok('art arda şifre denemesi durduruldu');
  const e = client({ k: 'join', id: 'yok' }); await until(() => e.err, 'yok'); const big = client({ k: 'create', name: 'x'.repeat(9000) }); await until(() => big.closed, 'büyük mesaj'); ok('olmayan oda ve aşırı büyük mesaj reddedildi');
  const bad = await new Promise(r => { const q = http.request({ port: PORT, host: '127.0.0.1', path: '/ws', headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': 'eA==', Origin: 'https://kotu.example' } }); q.on('upgrade', () => r(false)); q.on('error', () => r(true)); q.end(); }); assert.ok(bad); ok('başka siteden bağlantı reddedildi');
  srv.kill(); process.exit(0);
})().catch(e => { console.error('HATA', e); srv.kill(); process.exit(1); });
async function timing() {                                    // start, geç katılma, boş odanın kapanması (12 kat hızlı)
  const a = client({ k: 'create', name: 'Ece', cfg: { boat: '420', count: 3 } }); await until(() => a.init, 'oda'); const id = a.init.id;
  const w = client({ k: 'watch', id }); await until(() => w.init, 'izleme'); a.send({ k: 'start' });
  await until(() => a.s.t > .5, 'start'); await wait(100); assert.ok(a.all.some(m => m.k === 'e' && m.e.some(x => x.y === 'gun')));
  const l = client({ k: 'join', id, name: 'Geç' }); await until(() => l.err, 'geç'); ok('start verildi, geç gelen: ' + l.err);
  a.send({ k: 'leave' }); await until(() => w.all.some(m => m.k === 'p' && !m.human), 'çıkış'); w.ws.close();
  await until(() => false, 'bekle').catch(() => { }); assert.equal((await rooms()).length, 0); ok('boş oda kapandı');
  srv.kill(); process.exit(0);
}
async function lan() {                                       // ev ağı: kim girebilir
  const { networks, allowed } = require('./lan.js'), N = [{ ip: '192.168.1.5', mask: '255.255.255.0' }];
  for (const [ip, y] of [['192.168.1.77', 1], ['::ffff:192.168.1.77', 1], ['127.0.0.1', 1], ['192.168.2.77', 0], ['10.0.0.4', 0], ['8.8.8.8', 0], ['fe80::1', 0], ['', 0]]) assert.equal(allowed(ip, N), !!y, ip);
  assert.equal(allowed('192.168.1.77', []), false);
  assert.deepEqual(networks({ 'Wi-Fi': [{ family: 'IPv4', address: '192.168.1.5', netmask: '255.255.255.0' }, { family: 'IPv6', address: 'fe80::1' }], 'vEthernet (WSL)': [{ family: 'IPv4', address: '172.20.0.1', netmask: '255.255.0.0' }], Mobil: [{ family: 'IPv4', address: '88.1.2.3', netmask: '255.0.0.0' }] }), N); ok('yalnız aynı ev ağındaki cihazlara izin var');
  const me = networks(require('os').networkInterfaces())[0]; if (!me) { console.log('  atlandı: bu bilgisayar bir ağa bağlı değil'); srv.kill(); process.exit(0); }
  const H = me.ip + ':' + PORT, j = await (await fetch('http://' + H + '/api/rooms')).json(); assert.equal(j.lan[0], 'http://' + H); assert.equal((await fetch('http://' + H + '/')).status, 200);
  assert.equal((await fetch('http://' + H + '/serve.js')).status, 404); assert.equal((await fetch('http://' + H + '/..%2f..%2fserve.js')).status, 404);
  const st = await new Promise(r => http.get({ host: me.ip, port: PORT, path: '/', headers: { Host: 'kotu.example' } }, x => r(x.statusCode))); assert.equal(st, 403); ok('ağ adresinden sayfa açılıyor, sahte adres ve gizli dosyalar kapalı');
  const up = o => new Promise(r => { const q = http.request({ host: me.ip, port: PORT, path: '/ws', headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': 'eA==', Origin: o } }); q.on('upgrade', (a, s) => r(s)); q.on('error', () => r(null)); q.end(); });
  const s = []; for (let i = 0; i < 9; i++) s.push(await up('http://' + H)); assert.equal(s.filter(Boolean).length, 8); assert.equal(await up('https://kotu.example'), null); s.forEach(x => x && x.destroy()); ok('ağdan oda bağlantısı çalışıyor, cihaz başına en çok 8');
  await assert.rejects(fetch('http://' + me.ip + ':5199/')); ok('--ev olmadan ağdan girilemiyor');
  srv.kill(); process.exit(0);
}
async function net() {                                       // internet modu: aracı arkasında, tek alan adı
  const get = (p, h, method) => new Promise((r, x) => { http.request({ port: PORT, host: '127.0.0.1', path: p, method, headers: { Host: 'yelken.example', ...h } }, q => { let s = ''; q.on('data', d => s += d); q.on('end', () => r({ s: q.statusCode, t: s })); }).on('error', x).end(); });
  const p = await get('/'); assert.equal(p.s, 200); assert.ok(p.t.includes('<link rel="canonical" href="https://yelken.example/">') && p.t.includes('content="abc-1_"') && p.t.includes('name="description"'));
  const gz = await fetch(`http://127.0.0.1:${PORT}/saglik`); assert.equal(gz.status, 200); const len = await new Promise(r => http.get({ port: PORT, host: '127.0.0.1', path: '/sim.js', headers: { Host: 'yelken.example', 'Accept-Encoding': 'gzip' } }, q => { const b = []; q.on('data', d => b.push(d)); q.on('end', () => r([q.headers['content-encoding'], require('zlib').gunzipSync(Buffer.concat(b)).toString()])); })); assert.equal(len[0], 'gzip'); assert.equal(len[1], require('fs').readFileSync(path.join(__dirname, '..', 'sim.js'), 'utf8'));
  assert.ok((await get('/robots.txt')).t.includes('https://yelken.example/sitemap.xml')); assert.ok((await get('/sitemap.xml')).t.includes('<loc>https://yelken.example/</loc>')); ok('sayfa, site haritası ve Google doğrulaması hazır');
  assert.equal((await get('/', { Host: 'kotu.example' })).s, 403); assert.equal((await get('/saglik', { Host: 'x' })).s, 200); assert.equal((await get('/', {}, 'POST')).s, 405);
  for (const f of ['/serve.js', '/server/room.js', '/package.json', '/render.yaml', '/..%2fserve.js']) assert.equal((await get(f)).s, 404, f); assert.deepEqual(JSON.parse((await get('/api/rooms')).t).lan, []); ok('başka alan adı ve sunucu dosyaları kapalı, ev adresi görünmüyor');
  const up = (ip, first, origin = 'https://yelken.example') => new Promise(r => {
    const q = http.request({ port: PORT, host: '127.0.0.1', path: '/ws', headers: { Host: 'yelken.example', Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': 'eA==', Origin: origin, 'X-Forwarded-For': ip + ', 10.0.0.1' } });
    q.on('upgrade', (a, s) => { if (!first) return r(s); let t = ''; s.on('data', d => { t += d.toString('utf8'); if (/"k":"(init|err)"/.test(t)) { s.txt = t; r(s); } }); const b = Buffer.from(JSON.stringify(first)); s.write(Buffer.concat([Buffer.from(b.length < 126 ? [129, 128 | b.length] : [129, 254, b.length >> 8, b.length & 255]), Buffer.alloc(4), b])); s.on('error', () => { }); }); q.on('error', () => r(null)); q.on('response', () => r(null)); q.end(); });
  assert.equal(await up('5.5.5.5', null, 'https://kotu.example'), null); assert.equal(await up('5.5.5.5', null, 'http://yelken.example'), null);
  const s = []; for (let i = 0; i < 17; i++) s.push(await up('6.6.6.6')); assert.equal(s.filter(Boolean).length, 16); const o = await up('7.7.7.7'); assert.ok(o); ok('yalnız kendi sitesinden bağlanılır, bir adresten en çok 16 bağlantı');
  const mk = ip => up(ip, { k: 'create', name: 'Ali', cfg: { count: 2 } }), k = []; for (const ip of ['1.1.1.1', '1.1.1.1', '1.1.1.1', '2.2.2.2', '3.3.3.3']) k.push((await mk(ip)).txt); assert.ok(k[0].includes('init') && k[1].includes('init') && k[2].includes('iki yarış') && k[3].includes('init') && k[4].includes('çok fazla oda')); ok('adres başına 2 oda, toplam oda sınırı');
  let shut = false; o.on('close', () => shut = true); o.on('error', () => { }); o.resume(); for (let i = 0; i < 110 && !shut; i++) await wait(100); assert.ok(shut); ok('boş bekleyen bağlantı kapandı');
  srv.kill(); process.exit(0);
}
async function apart() {                                     // sayfa GitHub Pages'te, odalar burada
  const get = p => new Promise((r, x) => http.get({ port: PORT, host: '127.0.0.1', path: p, headers: { Host: 'oda.example' } }, q => { q.resume(); r(q); }).on('error', x));
  const h = await get('/'); assert.equal(h.statusCode, 302); assert.equal(h.headers.location, 'https://ali.github.io/yelken-yarisi/');
  assert.equal((await get('/api/rooms')).headers['access-control-allow-origin'], 'https://ali.github.io');
  const up = o => new Promise(r => { const q = http.request({ port: PORT, host: '127.0.0.1', path: '/ws', headers: { Host: 'oda.example', Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': 'eA==', Origin: o } }); q.on('upgrade', (a, s) => { s.destroy(); r(true); }); q.on('error', () => r(false)); q.end(); });
  assert.ok(await up('https://ali.github.io')); assert.ok(!await up('https://veli.github.io')); assert.ok(!await up('https://ali.github.io.kotu.example')); ok('ayrı sayfadan odalara girilir, başka sayfadan girilemez');
  srv.kill(); process.exit(0);
}
async function host() {                                      // startı kuran verir, botsuz oda
  const on = c => c.s.b.filter(Boolean).length, went = c => c.all.filter(m => m.k === 'go').length;
  const a = client({ k: 'create', name: 'Ece', cfg: { boat: '420', count: 5, startMin: 2, bots: false } }); await until(() => a.init, 'oda'); const id = a.init.id;
  assert.equal(on(a), 1); assert.equal(a.s.w, 1); assert.ok(a.s.t < -1000); let r = (await rooms())[0]; assert.deepEqual([r.wait, r.bots, r.inn, r.max, r.t], [1, 0, 1, 5, -120]);
  const b = client({ k: 'join', id, name: 'Can' }), w = client({ k: 'watch', id }); await until(() => b.init && w.init, 'katılma'); await until(() => on(a) === 2 && on(w) === 2, 'iki tekne'); ok('botsuz odada yalnız oyuncuların tekneleri var, sayım bekliyor');
  b.send({ k: 'start' }); w.send({ k: 'start' }); await wait(400); assert.equal(went(a), 0); assert.equal(a.s.w, 1);
  a.send({ k: 'in', s: 1, e: 0, n: 1, t: a.s.t }); await wait(700); a.send({ k: 'start' }); a.send({ k: 'start' }); await until(() => went(a) && went(b) && went(w) && !a.s.w, 'start'); await wait(200); assert.equal(went(b), 1);
  assert.ok(a.s.t > -121 && a.s.t < -118, 'saat ' + a.s.t); for (const i of [0, 1]) assert.ok(Math.abs(a.boat(i)[1] + 55) < 8, 'yer ' + a.boat(i)[1]); r = (await rooms())[0]; assert.equal(r.wait, 0); ok('startı yalnız kuran verdi, tekneler yerine döndü, sayım 2 dakikadan başladı');
  const h = b.boat(1)[2]; b.send({ k: 'in', s: 1, e: 0, n: 1, t: b.s.t }); await wait(800); assert.ok(Math.abs(b.boat(1)[2] - h) > 5); const c = client({ k: 'join', id, name: 'Geç' }); await until(() => c.init, 'sayımda katılma'); await until(() => on(a) === 3, 'üç'); c.send({ k: 'leave' }); await until(() => on(a) === 2, 'çıkan'); ok('sayımda katılınır, çıkanın teknesi kalkar');
  const d = client({ k: 'create', name: 'Ali', cfg: { count: 4, startMin: 1 } }); await until(() => d.init, 'oda 2'); assert.equal(on(d), 4); const e = client({ k: 'join', id: d.init.id, name: 'Su' }); await until(() => e.init, 'katılma 2'); d.send({ k: 'leave' }); await until(() => e.s.w === 2, 'yeni kuran'); assert.equal(on(e), 4); e.send({ k: 'start' }); await until(() => went(e), 'start 2'); ok('botlu oda dolu, kuran çıkınca startı sıradaki verir');
  srv.kill(); process.exit(0);
}
async function race() {                                      // iki oyuncu yalnız komut yollayarak yarışı bitirir
  require('../sim.js'); const { Sim, wrap, trimFor } = globalThis.Yelken, end = [];
  const a = client({ k: 'create', name: 'Ece', cfg: { boat: '420', count: 4, wind: 16 } }); await until(() => a.init, 'oda');
  const b = client({ k: 'join', id: a.init.id, name: 'Kaan' }); await until(() => b.init, 'katılma'); a.send({ k: 'start' }); await until(() => !a.s.w && !b.s.w, 'start');
  for (const c of [a, b]) {
    const i = c.init.seat, s = new Sim({ ...c.init.cfg, watch: true }), old = c.ws.onmessage; let n = 0, was = '';
    c.ws.onmessage = e => {
      old(e); const m = JSON.parse(e.data); if (m.k === 'e') for (const x of m.e) if (x.y === 'finish' && x.b === i) end.push(i);
      if (m.k !== 's' || ++n % 2 && !m.g) return; s.t = m.s.t; s.clock = m.s.c; if (m.g) s.setGusts(m.g);
      m.s.b.forEach((q, j) => { const o = s.boats[j]; o.x = q[0]; o.y = q[1]; o.h = q[2]; o.v = q[3]; o.spin = q[6]; o.leg = q[8]; o.ocs = !!q[9]; o.done = q[11]; o.pen = 0; o.mode = q[13]; o.twa = wrap(o.h - s.dirAt(o.x, o.y)); o.tws = s.wind(o.x, o.y); });
      const o = s.boats[i]; if (o.done || o.mode === 'pen') return; if (m.s.b[i][10] > 0) { was = ''; c.send({ k: 'in', s: 0, e: 0 }); return c.send({ k: 'turns' }); } s.think(o);
      const d = wrap(o.tgt - o.h), k = { k: 'in', s: Math.abs(d) < 3 ? 0 : Math.max(-1, Math.min(1, d / 20)), e: ((d => d > 6 ? -1 : d < -6 ? 1 : 0)(m.me.trim - (o.sheet < .5 ? 85 : trimFor(Math.abs(o.twa))))) }, j = JSON.stringify(k);
      if (j !== was) { was = j; c.send(k); }
      if (o.spinOn !== !!m.s.b[i][7] && n % 12 === 0) c.send({ k: 'kite' });
    };
  }
  for (let i = 0; i < 80 && end.length < 2; i++) await wait(1000);
  assert.equal(end.length, 2, 'bitirenler: ' + end + ' ' + JSON.stringify(a.s.b.slice(0, 2)) + ' t=' + a.s.t);
  await wait(200); assert.ok(a.boat(0)[12] > 60); assert.equal(a.boat(0)[11], b.boat(0)[11]); assert.equal(a.boat(1)[11], b.boat(1)[11]);
  ok('iki oyuncu yarışı bitirdi: ' + a.boat(0)[11] + '. ve ' + a.boat(1)[11] + '. sıra, sonuç iki tarafta aynı');
  srv.kill(); process.exit(0);
}
