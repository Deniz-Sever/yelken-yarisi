// Oyun ve oda sunucusu
//   node serve.js        yalnız bu bilgisayar: http://localhost:5178
//   node serve.js --ev   aynı ev ağındaki cihazlar da girer; internetten girilemez
//   node serve.js --internet   barındırma hizmetinde herkese açık site. Bu bilgisayarda kullanma.
//     SITE: sitenin adresi (yelken.example.com; Render kendisi verir), ODA: en çok oda, GOOGLE_KOD: Search Console doğrulama kodu
//     SAYFA: oyun sayfası başka yerdeyse adresi (https://ad.github.io/yelken-yarisi/). O zaman burası yalnız odaları yürütür
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const { Lobby } = require('./server/room.js'), accept = require('./server/ws.js'), { networks, allowed } = require('./server/lan.js');
const PORT = +process.env.PORT || 5178, NET = process.argv.includes('--internet'), HOME = !NET && process.argv.includes('--ev');
const SITE = String(process.env.SITE || process.env.RENDER_EXTERNAL_HOSTNAME || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase(), CODE = String(process.env.GOOGLE_KOD || '').replace(/[^\w-]/g, '');
let PAGE = null; try { PAGE = NET && new URL(process.env.SAYFA) || null; } catch (e) { if (process.env.SAYFA) console.error('SAYFA adresi geçersiz, https:// ile başlamalı'); }
let NETS = [], HOSTS = [], LAN = [];                         // ağ değişince sync() yeniler
const open = new Map(), PER_DEVICE = NET ? 16 : 8, ALL = 200;          // cihaz (internette aynı evin adresi) başına ve toplam açık bağlantı sınırı
let total = 0;
const SPEED = +process.env.YELKEN_HIZ || 1;                  // yalnız test: zamanı hızlandırır
const FILES = ['index.html', 'yalikavak.js', 'sim.js', 'rules.js', 'sea.js', 'boat.js', 'land.js', 'view.js', 'game.js', 'sunucu.js', 'net.js', 'menu.js'], lobby = new Lobby(NET ? +process.env.ODA || 8 : 0);

// internette barındırma hizmeti aracıdır: ziyaretçinin adresi X-Forwarded-For'da gelir
const who = (q, sock) => NET && String(q.headers['x-forwarded-for'] || '').split(',')[0].trim() || sock.remoteAddress;
const hostOk = h => NET ? !!h && (!SITE || h.toLowerCase() === SITE) : HOSTS.includes(h);
const originOk = (o, h) => !o || (NET ? o === 'https://' + h || !!PAGE && o === PAGE.origin : HOSTS.some(k => o === 'http://' + k));
const zip = new Map();                                       // internette dosyalar bir kez sıkıştırılır, trafik azalır
function web(q, r, f) {
  let z = zip.get(f);
  if (!z) {
    let s = fs.readFileSync(path.join(__dirname, f), 'utf8');
    if (f === 'index.html') s = s.replace('</title>', '</title>' + (SITE ? `\n<link rel="canonical" href="https://${SITE}/">\n<meta property="og:url" content="https://${SITE}/">` : '') + (CODE ? `\n<meta name="google-site-verification" content="${CODE}">` : ''));
    zip.set(f, z = { raw: Buffer.from(s), gz: zlib.gzipSync(s) });
  }
  const g = /\bgzip\b/.test(q.headers['accept-encoding'] || ''); if (g) r.setHeader('Content-Encoding', 'gzip');
  r.setHeader('Vary', 'Accept-Encoding'); r.writeHead(200); r.end(g ? z.gz : z.raw);
}
const page = (q, r) => {
  const u = q.url.split('?')[0], f = u === '/' ? 'index.html' : u.slice(1);
  if (NET && u === '/saglik') { r.writeHead(200); return r.end('iyi'); }                      // barındırma hizmetinin yoklaması
  if (!hostOk(q.headers.host)) { r.writeHead(403); return r.end(); }
  if (q.method !== 'GET' && q.method !== 'HEAD') { r.writeHead(405); return r.end(); }
  r.setHeader('X-Content-Type-Options', 'nosniff'); r.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (PAGE && u === '/') { r.writeHead(302, { Location: PAGE.href }); return r.end(); }
  if (NET && SITE && u === '/robots.txt') { r.writeHead(200, { 'Content-Type': 'text/plain' }); return r.end(`User-agent: *\nDisallow: /api/\nSitemap: https://${SITE}/sitemap.xml\n`); }
  if (NET && SITE && u === '/sitemap.xml') { r.writeHead(200, { 'Content-Type': 'application/xml' }); return r.end(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://${SITE}/</loc></url></urlset>`); }
  if (u === '/api/rooms') { if (PAGE) r.setHeader('Access-Control-Allow-Origin', PAGE.origin); r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return r.end(JSON.stringify({ rooms: lobby.list(), lan: LAN })); }
  if (!FILES.includes(f)) { r.writeHead(404); return r.end(); }
  r.setHeader('Content-Type', (f.endsWith('js') ? 'text/javascript' : 'text/html') + ';charset=utf-8'); r.setHeader('Cache-Control', 'no-store');
  if (NET) return web(q, r, f);
  r.writeHead(200);
  fs.createReadStream(path.join(__dirname, f)).pipe(r);
};
const upgrade = (q, sock, head) => {
  // başka bir web sitesi bu sunucuya bağlanamasın
  if (q.url !== '/ws' || !hostOk(q.headers.host) || !originOk(q.headers.origin, q.headers.host)) return sock.destroy();
  const ip = who(q, sock), n = open.get(ip) || 0; if (n >= PER_DEVICE && (NET || ip !== '127.0.0.1') || NET && total >= ALL) return sock.destroy();
  open.set(ip, n + 1); total++; sock.on('close', () => { total--; const k = open.get(ip) - 1; k > 0 ? open.set(ip, k) : open.delete(ip); });
  accept(q, sock, head, c => lobby.open(c, ip));
};
let last = performance.now();
setInterval(() => { const n = performance.now(); lobby.tick((n - last) / 1000 * SPEED); last = n; }, 1000 / 60);
// 0.0.0.0 yerine yalnız gereken adresler dinlenir; hotspot açılır veya Wi-Fi değişirse adresler kendiliğinden yenilenir
const servers = new Map();
function listen(ip) {
  const s = http.createServer(page), local = ip === '127.0.0.1'; servers.set(ip, s);
  s.on('upgrade', upgrade); s.on('connection', c => { if (!allowed(c.remoteAddress, NETS)) c.destroy(); });
  s.on('error', e => {
    if (e.code === 'EADDRINUSE') { console.error('Bu port dolu, sunucu zaten açık olabilir: ' + PORT); process.exit(1); }
    if (local) { console.error(e.message); process.exit(1); }
    servers.delete(ip);                                      // adres henüz hazır değil, sonraki turda yeniden denenir
  });
  s.listen(PORT, ip, () => console.log((local ? 'Yelken sunucusu: http://localhost:' : 'Ev ağından:      http://' + ip + ':') + PORT));
}
function sync() {
  NETS = HOME ? networks(os.networkInterfaces()) : [];
  const ips = ['127.0.0.1', ...NETS.map(n => n.ip)];
  HOSTS = ['localhost', ...ips].map(h => h + ':' + PORT); LAN = NETS.map(n => 'http://' + n.ip + ':' + PORT);
  for (const [ip, s] of servers) if (!ips.includes(ip)) { s.close(); servers.delete(ip); console.log('Ağ kapandı:      ' + ip); }
  for (const ip of ips) if (!servers.has(ip)) listen(ip);
}
if (NET) http.createServer(page).on('upgrade', upgrade).listen(PORT, '0.0.0.0', () => console.log('İnternet modu, port ' + PORT + (SITE ? ', https://' + SITE : '')));
else sync();
if (HOME) setInterval(sync, 3000);
if (HOME && !NETS.length) console.log('Ev ağı bulunamadı, şimdilik yalnız bu bilgisayardan girilebilir.');
