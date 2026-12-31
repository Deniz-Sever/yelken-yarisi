// Kural senaryoları: node server/rules-test.js
require('../sim.js');
const assert = require('assert'), { Sim, wrap, sgn, HAILS } = globalThis.Yelken, ok = s => console.log('  tamam:', s);
// Rüzgar tam kuzeyden, sağanaksız; oyuncular (human) düz gider
function sea(n, cfg) {
  const s = new Sim({ boat: '420', wind: 12, count: n, laps: 1, watch: true, mark: { x: 0, y: 200 }, ...cfg }); s.gusts = []; s.newGust = () => ({ x: 0, y: 0, c: s.clock, ux: 1, uy: 0, v: 1, L: 1, W: 1, k: 0, d: 0 }); s.dir = () => 0; s.t = 30; s.log = [];
  s.boats.forEach((b, i) => Object.assign(b, { human: true, x: 300 + i * 80, y: -200, h: 90, v: 0, leg: 0, skill: 1, mode: 'hold', steer: 0 }));
  s.put = (i, x, y, h, v, o) => Object.assign(s.boats[i], { x, y, h, v, tgt: h, twa: wrap(h), py: null, hist: [], top: undefined }, o);
  s.run = (sec, f) => { for (let k = 0; k < sec * 60; k++) { if (f) f(k / 60); s.step(1 / 60); for (const e of s.events) s.log.push({ t: s.t, y: e.type, b: e.b.id, ...e.data, other: e.data && e.data.other ? e.data.other.id : undefined }); s.events.length = 0; } return s; };
  s.first = () => s.log.find(e => e.y === 'foul'); return s;
}
const is = (s, bad, rule, name) => { const f = s.first(); assert.ok(f, name + ': ceza yok ' + JSON.stringify(s.log)); assert.equal(f.b, bad, name + ' ' + JSON.stringify(f)); assert.equal(f.why, rule, name); ok(rule + '  ' + name); };
const V = 2.4;
let s;
s = sea(2); s.put(0, -10, 0, 46, V); s.put(1, 10, 0, -46, V); s.run(9); is(s, 0, '10', 'iskele kontra sancağa yol verir'); assert.equal(s.boats[0].pen, 2);
s = sea(2); s.put(0, 0, 0, 90, 3); s.put(1, 0, -4, 78, 3); s.run(9); is(s, 0, '11', 'rüzgar üstündeki yol verir');
s = sea(2); s.put(0, 0, 0, 90, 1, { sheet: .05 }); s.put(1, -14, 0, 90, 3.4); s.run(9, () => { s.boats[0].sheet = .05; }); is(s, 1, '12', 'arkadan gelen yol verir');
s = sea(2); s.put(0, 0, 0, 40, 2); s.put(1, -7, -3.5, 46, 3); s.run(.1); s.tack(s.boats[0]); s.run(5); assert.equal(s.first() && s.first().b, 0, JSON.stringify(s.log)); assert.ok(['13', '15'].includes(s.first().why), s.first().why); ok(s.first().why + '   önünde tramola atan yol verir');
// 15: sancağa tramola atıp dibinde yol hakkı alan
s = sea(2); s.put(0, 0, 0, 46, 2); s.put(1, 1.5, -11, 20, 3.2); s.run(.1); s.tack(s.boats[0]); s.run(4.5, () => { const [a, b] = s.boats; if (a.tk === false && a.twa < 0 && !b.go) { b.go = 1; b.x = a.x - 3.3; b.y = a.y - 3.6; b.h = b.tgt = 46; b.hist = []; } }); assert.equal(s.first() && s.first().b, 0, JSON.stringify(s.log)); assert.equal(s.first().why, '15'); ok('15   yeni kazanılan yol hakkı hemen kullanılamaz');
// 16.1: yol hakkı olan, geçip gidecek teknenin üstüne döner
s = sea(2); s.put(0, -12, 5, 90, 3); s.put(1, 10, 0, -90, 3); s.run(6, t => { s.boats[1].steer = t > 1.4 && t < 3.4 ? 1 : 0; }); is(s, 1, '16.1', 'yol hakkı olan üstüne dönemez');
// 18.2: orsa şamandırasında iç tekne; dıştaki rüzgar altında ve yol hakkı onda olsa bile yer verir
s = sea(2); s.put(0, 14, 186, -46, V); s.put(1, 16, 189.5, -46, V); s.run(2.6); let r = s.roomOf(s.boats[0], s.boats[1]); assert.ok(r, 'şamandıra yeri kurulmadı'); assert.equal(r.e.id, 0); assert.ok(s.givesWay(s.boats[1], s.boats[0])); ok('18   iç tekneye şamandıra yeri');
s = sea(2, { laps: 2 }); s.boats.forEach(b => b.leg = 1); { const m = s.marks('gate')[1]; s.put(0, m.x - 2, m.y + 17, 176, 2.2, { leg: 1 }); s.put(1, m.x - 5.5, m.y + 17, 176, 2.2, { leg: 1 }); s.run(2.5); r = s.roomOf(s.boats[0], s.boats[1]); assert.ok(r); assert.equal(r.e.id, 0); s.boats[1].steer = 0; s.run(4, () => { s.boats[1].steer = -.5; }); is(s, 1, '18', 'kapıda dıştaki tekne iç tekneye yer verir'); }
// saha: filo 3 boy, takım 2 boy
assert.equal(sea(2).zoneR(), 3 * 4.2); assert.equal(sea(4, { team: 2 }).zoneR(), 2 * 4.2); ok('şamandıra sahası 3 boy, takım yarışında 2 boy');
// 18.3
s = sea(2); s.put(0, 1, 190, 46, V); s.put(1, 16, 185, -46, V); s.run(.2); s.boats[1].zs = true; s.tack(s.boats[0]); s.run(2.5); assert.ok(s.boats[0].tz); assert.equal(s.tackedIn(s.boats[0], s.boats[1]), s.fetching(s.boats[1]) ? s.boats[0] : null); ok('18.3 sahada tramola atan');
// 17: arkadan rüzgar altına giren, uygun rotasının üstüne çıkamaz
s = sea(2); s.put(0, 0, 100, 100, 1.6); s.put(1, -9, 96.6, 100, 4); s.boats.forEach(b => b.leg = 1); s.run(8, t => { s.boats[0].sheet = .45; const o = s.boats[1]; o.steer = s.pairOf(s.boats[0], o) && s.pairOf(s.boats[0], o).r17 ? -.3 : 0; }); assert.ok(s.first(), '17 temas yok'); is(s, 1, '17', 'rüzgar altından yetişen, uygun rotasının üstüne çıkamaz');
// 21.2: ceza dönen herkese yol verir
s = sea(2); s.put(0, 0, 0, -46, V, { pen: 2 }); s.put(1, -40, -40, 46, V); s.turns(s.boats[0]); s.run(2); assert.deepEqual(s.row(s.boats[0], s.boats[1]), [s.boats[0], '21.2']); ok('21.2 ceza dönüşündeki tekne yol verir');
s.run(40); assert.equal(s.boats[0].pen, 0); assert.ok(s.log.some(e => e.y === 'served')); assert.equal(s.boats[0].mode, 'vmg'); { const t = s.log.find(e => e.y === 'served').t - 30; ok('44.2 iki dönüş ' + t.toFixed(0) + ' sn sürdü, tekne orsasına döndü'); assert.ok(t < 40); }
// elle dönüş de sayılır, yön değiştirince baştan başlar
s = sea(1); s.put(0, 0, 0, 90, 3, { pen: 1 }); s.run(4, () => s.boats[0].steer = 1); s.run(4, () => s.boats[0].steer = -1); assert.equal(s.boats[0].pen, 1); s.run(16, () => s.boats[0].steer = -1); assert.equal(s.boats[0].pen, 0); ok('44.2 elle dönülebilir, aynı yöne olmalı');
// 21.1: fodepardan dönen
s = sea(2); s.put(0, 0, 8, 180, 2, { ocs: true, leg: -1 }); s.put(1, 5, -30, 46, V, { leg: -1 }); s.boats.forEach(b => b.twa = wrap(b.h)); assert.deepEqual(s.row(s.boats[0], s.boats[1]), [s.boats[0], '21.1']); ok('21.1 fodepardan dönen yol verir');
// 31
s = sea(1); s.put(0, 6, 194.5, -46, V); s.run(4); assert.ok(s.log.some(e => e.y === 'touch')); assert.equal(s.boats[0].pen, 1); ok('31   şamandıraya dokunan bir dönüş');
s = sea(1, { laps: 2 }); s.put(0, s.gateW, s.gateY - 6, 40, V); s.run(4); assert.ok(!s.log.some(e => e.y === 'touch')); ok('31   başka bacağın şamandırası ceza değil');
// 43.1(b)
s = sea(2); s.put(0, 2.6, 196.6, -46, V); s.put(1, 4.4, 199.2, -60, V); s.run(3); assert.ok(!s.log.some(e => e.y === 'touch' && e.b === 0)); ok('43.1 yer verilmeyen iç tekne şamandıraya dokunursa ceza almaz');
// 29.1: yalnız kıçı hattın üstünde olan da fodepar
s = sea(1); s.t = -.1; s.put(0, 0, 1.5, 180, 0, { leg: -1 }); s.run(.3); assert.ok(s.log.some(e => e.y === 'ocs')); ok('29.1 teknenin herhangi bir yeri fodepar yapar');
// 30
s = sea(1, { flag: 'U' }); s.t = -30; s.put(0, 0, -4, 46, V, { leg: -1 }); s.run(5); assert.equal(s.boats[0].dq, 'UFD'); ok('30.3 U bayrağı');
s = sea(1, { flag: 'B' }); s.t = -30; s.put(0, 0, -4, 46, V, { leg: -1 }); s.run(5); assert.equal(s.boats[0].dq, 'BFD'); assert.equal(s.finished, 1); ok('30.4 siyah bayrak');
s = sea(1, { flag: 'B' }); s.t = -90; s.put(0, 0, -4, 46, V, { leg: -1 }); s.run(5); assert.equal(s.boats[0].dq, ''); ok('30.4 son dakikadan önce ceza yok');
s = sea(1, { flag: 'I' }); s.t = -30; s.put(0, 0, -4, 46, V, { leg: -1 }); s.run(5); assert.ok(s.boats[0].round); s.put(0, 0, 3, 180, 3); s.run(4); assert.ok(s.boats[0].round, 'içeriden dönmek yetmez'); s.put(0, s.half + 9, 4, 180, 3); s.run(4); assert.ok(!s.boats[0].round); ok('30.1 I bayrağı: ucundan dolanınca silinir');
// 44.2: ceza hemen dönülür; oyuncu 5 sn içinde başlamazsa ve yeri varsa kendiliğinden
s = sea(1); s.put(0, 0, 80, -46, V); s.penalize(s.boats[0], 2); s.run(4.8); assert.notEqual(s.boats[0].mode, 'pen'); s.run(.5); assert.equal(s.boats[0].mode, 'pen'); assert.ok(s.log.some(e => e.y === 'auto'));
s.run(3, () => { s.boats[0].steer = -1; }); s.tack(s.boats[0]); s.vmg(s.boats[0]); assert.equal(s.boats[0].mode, 'pen'); s.boats[0].steer = 0; s.run(25); assert.equal(s.boats[0].pen, 0); assert.ok(!s.boats[0].auto); assert.equal(s.boats[0].mode, 'vmg'); s.boats[0].steer = 1; s.run(.5); assert.equal(s.boats[0].mode, 'hold'); ok('44.2 5 sn içinde dönmeyen kendiliğinden döner, sonra dümen geri gelir');
s = sea(2); s.put(0, 0, 60, -46, V); s.put(1, 7, 60, -46, V); s.penalize(s.boats[0], 1); s.run(9); assert.notEqual(s.boats[0].mode, 'pen'); s.put(1, 80, 0, -46, V); s.run(.3); assert.equal(s.boats[0].mode, 'pen'); ok('44.2 yanında tekne varken beklenir, yer açılınca dönülür');
s = sea(1); s.put(0, 0, 80, -46, V); s.penalize(s.boats[0], 1); s.run(1); s.turns(s.boats[0]); s.run(13); assert.equal(s.boats[0].pen, 0); assert.ok(!s.log.some(e => e.y === 'auto')); ok('44.2 düğmeyle hemen dönen beklemez');
// 44.2: borçla bitirilemez
s = sea(1); s.boats[0].leg = 1; s.put(0, 0, 8, 180, 3, { pen: 1, leg: 1 }); s.run(5); assert.ok(s.log.some(e => e.y === 'owe') && !s.boats[0].done); s.boats[0].pen = 0; s.put(0, 0, 8, 180, 3); s.run(5); assert.equal(s.boats[0].done, 1); ok('44.2 cezasını dönmeyen bitiremez');
// 20: engel yokken seslenemez; engelde bilgisayar "Sen dön" der ve yer verir
s = sea(2); s.put(0, 0, 0, -46, V); s.put(1, 3, 4, -46, V); s.run(.1); s.hail(s.boats[0], 'yer'); s.run(.1); assert.ok(s.log.some(e => e.y === 'nohail')); ok('20.1 engel yokken istenemez');
s = sea(3); s.put(0, 0, 0, 46, V); s.put(1, -4, 3.4, 46, V); s.boats[1].human = false; s.put(2, 14, 1, -46, V); s.run(.1); s.boats[0].hailAt = -99; s.hail(s.boats[0], 'yer'); assert.ok(s.events.some(e => e.type === 'hail' && e.data.w === 'sendon'), JSON.stringify(s.events.map(e => e.type))); assert.ok(s.givesWay(s.boats[1], s.boats[0])); ok('20.2 engelde yer istenir, "Sen dön" cevabı gelir');
s = sea(3); s.put(0, 0, 0, 46, V); s.put(1, -4, 3.4, 46, V); s.put(2, 14, 1, -46, V); s.run(.1); s.hail(s.boats[0], 'yer'); s.run(6, () => { s.boats[2].x = 200; }); assert.ok(s.log.some(e => e.y === 'foul' && e.b === 1 && e.why === '20.2')); ok('20.2 cevap vermeyen ceza alır');
// 60: kaçınmak zorunda kalan "Protesto!" der
s = sea(2); s.put(0, -9, 0, 46, V); s.put(1, 9, 0, -46, V); s.run(8, () => { const [a, c] = s.boats; if (Math.hypot(a.x - c.x, a.y - c.y) < 9) c.steer = -1; }); if (s.first()) throw new Error('temas oldu, senaryo bozuk ' + JSON.stringify(s.first())); assert.ok(s.log.some(e => e.y === 'near' && e.b === 1), JSON.stringify(s.log)); s.hail(s.boats[1], 'protesto'); s.run(.1); is(s, 0, '10', 'dokunmadan kaçan "Protesto!" ile ceza verdirir');
s = sea(2); s.hail(s.boats[1], 'protesto'); s.run(.1); assert.ok(s.log.some(e => e.y === 'noprot')); s.hail(s.boats[0], 'constructor'); s.run(.1); assert.ok(!s.log.some(e => e.w === 'constructor')); ok('60   boşa protesto ve bilinmeyen seslenme etkisiz');
// D3.4
s = sea(4, { team: 2 }); s.order = [0, 1, 3, 2].map(i => s.boats[i]); s.order.forEach((b, i) => b.pos = i + 1); assert.equal(s.teams().lead, 1); ok('D3.4 eşitlikte birinciyi çıkaran takım kaybeder');
console.log('Kurallar tamam');
