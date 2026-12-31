// Oyun döngüsü, göstergeler, kontroller, ses.
// Menü (menu.js) yarışı YelkenOyunu.start({boat, startMin, wind, count, laps, place, team, watch}) ile başlatır.
{
  const { Sim, BOATS, clamp, RAD, KN } = Yelken, $ = id => document.getElementById(id);
  const f1 = v => v.toFixed(1).replace('.', ','), txt = (e, s) => { if (e._t !== s) { e._t = s; e.textContent = s; } };
  const mmss = s => { s = Math.max(0, s); return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
  const BASE = { boat: '420', startMin: 1, wind: 12, count: 8, laps: 1, place: 'bodrum', team: 0 };
  let cfg = BASE, inMenu = true, net = null;
  let view, sim, paused = false, acc = 0, prev = 0, clock = 0, hudT = 0, msgT = 0;
  const keys = { l: 0, r: 0, e: 0, i: 0 };                       // sola, sağa, ıskota boşla, al

  // ---- ses ----
  let ac, windG, windF, washG, air0, muted = false;
  function audio() {
    if (ac) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try {
      ac = new C(); const n = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = n.getChannelData(0); let l = 0;
      for (let i = 0; i < d.length; i++) { l = l * .97 + (Math.random() * 2 - 1) * .03; d[i] = l * 5; }
      const s = ac.createBufferSource(); s.buffer = air0 = n; s.loop = true; const f = windF = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; windG = ac.createGain(); windG.gain.value = 0; s.connect(f); f.connect(windG); windG.connect(ac.destination);
      const w = ac.createBiquadFilter(); w.type = 'bandpass'; w.frequency.value = 1500; w.Q.value = .5; washG = ac.createGain(); washG.gain.value = 0; s.connect(w); w.connect(washG); washG.connect(ac.destination); s.start();      // gövdenin yardığı su
    } catch (e) { ac = null; }
  }
  function tone(fr, len, vol, type) {
    if (!ac || muted) return; const t = ac.currentTime, g = ac.createGain(); g.connect(ac.destination); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.setValueAtTime(vol, t + len - .06); g.gain.linearRampToValueAtTime(0, t + len);
    for (const k of [1, 1.26]) { const o = ac.createOscillator(); o.type = type || 'sawtooth'; o.frequency.value = fr * k; o.connect(g); o.start(t); o.stop(t + len); if (type) break; }
  }
  const horn = len => tone(233, len || 1.1, .09);
  // hakem düdüğü: içindeki bilye yüzünden titreyen iki tiz ses ve biraz hava
  let whT = 0;
  function whistle(len, vol) {
    if (!ac || muted || ac.currentTime < whT) return; const t = ac.currentTime, g = ac.createGain(), a = ac.createGain(), l = ac.createOscillator(), d = ac.createGain(), f = ac.createGain(); whT = t + .35;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .025); g.gain.setValueAtTime(vol, t + len - .07); g.gain.linearRampToValueAtTime(0, t + len); g.connect(ac.destination);
    a.gain.value = .62; a.connect(g); l.frequency.value = 36; d.gain.value = .38; f.gain.value = 70; l.connect(d); d.connect(a.gain); l.connect(f); l.start(t); l.stop(t + len);
    for (const [q, w, y] of [[2780, .6, 'triangle'], [3140, .35, 'sine'], [5560, .1, 'sine']]) { const o = ac.createOscillator(), k = ac.createGain(); o.type = y; o.frequency.setValueAtTime(q * .9, t); o.frequency.exponentialRampToValueAtTime(q, t + .05); f.connect(o.frequency); k.gain.value = w; o.connect(k); k.connect(a); o.start(t); o.stop(t + len); }
    const n = ac.createBufferSource(), b = ac.createBiquadFilter(), h = ac.createGain(); n.buffer = air0; n.loop = true; b.type = 'bandpass'; b.frequency.value = 3000; b.Q.value = 2; h.gain.value = 1.2; n.connect(b); b.connect(h); h.connect(a); n.start(t); n.stop(t + len);
  }

  // ---- mesajlar ----
  function say(s, cls, sec) { const m = $('msg'); m.textContent = s; m.className = 'hud card show ' + (cls || ''); msgT = sec || 3.2; }
  // hangi kural, cezayı alana ne denir
  const WHY = {
    10: 'iskele kontra, sancak kontraya yol verir', 11: 'rüzgar üstündeki tekne yol verir', 12: 'arkadaki tekne öndekine yol verir', 13: 'tramola atarken herkese yol verirsin',
    15: 'yol hakkını yeni aldın, kaçacak yer bırakmalıydın', 16.1: 'yol hakkı sendeyken de dönerken yer bırakmalısın', 16.2: 'altından geçen iskelenin üstüne kapanamazsın', 17: 'rüzgar altından yetiştin, rotanın üstüne orsalayamazsın',
    18: 'iç tekneye şamandıra yeri ver', 18.3: 'şamandıra dibinde tramola atıp sancağı zorladın', 19: 'engelde iç tekneye yer ver', 20: 'tramola yeri isteyene yer ver', 20.2: 'yer isteyene cevap vermedin',
    21.1: 'fodepardan dönerken herkese yol verirsin', 21.2: 'ceza dönerken herkese yol verirsin', 21.3: 'geri giderken herkese yol verirsin', 22: 'karaya oturan tekneden kaçın', 23.2: 'başka bacaktaki tekneye karışma'
  };
  const DQ = { UFD: 'U bayrağı', BFD: 'Siyah bayrak' }, far = b => Math.hypot(b.x - sim.me.x, b.y - sim.me.y);
  let penT = 0, protT = 0, askT = 0;                                    // "Protesto!" ve "Sen dön!" önerisinin bitişi (saniye)
  function event(e) {
    if (inMenu) return;
    const me = e.b === sim.me && !cfg.watch;
    if (e.type === 'hail') return heard(e.b, e.data.w, e.data.other);
    if (e.type === 'foul' || e.type === 'touch' || e.type === 'dsq') {
      const mine = me || e.data.other === sim.me; whistle(e.type === 'dsq' ? .9 : .55, mine ? .16 : clamp(.12 - far(e.b) * .0004, .035, .12));
      if (!mine && msgT <= 0) say(e.b.name + (e.type === 'dsq' ? ' yarış dışı: ' + DQ[e.data.why] : e.type === 'touch' ? ' ceza aldı: kural 31' : ' ceza aldı: kural ' + e.data.why), '', 2);
    }
    if (e.type === 'horn') return horn(1.4);                    // ağda düdük kendi saatinle, fodepar kararı sunucudan
    if (e.type === 'gun') { if (!net) horn(1.4); if (!sim.boats.some(b => b.ocs)) say('Start! Temiz çıkış', 'good'); return; }
    if (e.type === 'count') { if (e.data >= 30) { horn(.5); say(e.data >= 60 ? e.data / 60 + ' dakika' : e.data + ' saniye', '', 1.6); } else tone(e.data === 1 ? 880 : 620, .12, .12, 'sine'); return; }
    if (e.type === 'ocs') { whistle(1.1, .16); if (me) say(sim.me.round ? 'Fodepar! Hattın ucundan dolanıp tekrar çık' : 'Fodepar! Hattın altına dön ve tekrar çık', 'bad', 6); else if (cfg.watch || !sim.me.ocs) say('Fodepar: ' + sim.boats.filter(b => b.ocs).map(b => b.name).join(', '), '', 4); return; }
    if (cfg.watch) { if (e.type === 'finish') { if (e.b.done === 1) horn(.9); say(`${e.b.name} ${e.b.done}. bitirdi`); if (sim.finished >= sim.fleet) setTimeout(results, 1400); } return; }
    if (e.type === 'foul' && !me && e.data.other === sim.me) return say(`${e.b.name} ceza aldı: kural ${e.data.why}`, 'good');
    if (!me) return; if (e.type === 'foul' || e.type === 'touch') penT = clock + Yelken.PEN;
    const S = {
      auto: ['Ceza dönüşün kendiliğinden başladı', 'bad', 2.5],
      clear: ['Temiz. Şimdi yeniden start al', 'good', 4], start: ['Start aldın. İyi rüzgarlar', 'good'], outside: ['Komite ile pin arasından geçmelisin', 'bad', 4],
      round: ['Şamandırayı döndün', 'good'], gate: ['Kapıdan geçtin, birini dönüp orsaya çık', 'good', 4], wrong: ['Yanlış taraf: şamandırayı iskelende bırak', 'bad', 5],
      near: [`${e.data && e.data.other ? e.data.other.name : ''} seni kaçmak zorunda bıraktı. "Protesto!" diyebilirsin`, 'bad', 5], noprot: ['Hakem: ceza yok', '', 2.5], nohail: ['Yakında engel yok, tramola yeri istenmez', 'bad', 3],
      served: ['Cezan bitti', 'good', 2.5], owe: ['Cezanı dönmeden bitiremezsin. Hattın üstüne çık, dön, tekrar geç', 'bad', 6], exon: ['Yer verilmedi: şamandıraya dokunman ceza değil', 'good'], meddle: ['Yarışın bitti, yarışanlara karışma (kural 23.1)', 'bad', 4],
      iflag: ['I bayrağı: son dakikada hattı geçtin. Ucundan dolanıp altına in', 'bad', 6], rounded: ['Tamam, hattın altındasın', 'good'],
      missgate: ['Kapının içinden geçmelisin', 'bad', 4], regate: ['Şamandırayı dışından dönmelisin. Kapıdan tekrar geç', 'bad', 5], missfin: ['Finiş hattının dışından geçtin', 'bad', 4]
    }[e.type];
    if (S) say(...S);
    if (e.type === 'near') protT = clock + 9;
    if (e.type === 'foul') say(`Ceza, kural ${e.data.why}: ${WHY[e.data.why]}. ${e.data.n} dönüş, hemen at`, 'bad', 6);
    if (e.type === 'touch') say((e.data.mark ? 'Ceza, kural 31: şamandıraya dokundun' : 'Ceza, kural 31: komite botuna dokundun') + '. 1 dönüş, hemen at', 'bad', 5);
    if (e.type === 'dsq') { say(DQ[e.data.why] + ': son dakikada hattı geçtin, yarış dışısın', 'bad', 8); setTimeout(results, 2600); }
    if (e.type === 'finish') { horn(.9); setTimeout(results, 1400); }
  }
  // ---- seslenme: balon teknenin üstünde durur; uzaktaki sözler duyulmaz, emojiler herkese gider ----
  const { HAILS } = Yelken, bubs = [];
  function heard(b, w, to) {
    const me = b === sim.me && !cfg.watch, emo = w[0] === 'e' && w.length === 2, d = far(b); if (!HAILS[w] || !emo && !me && d > 110) return;
    for (let i = bubs.length; i--;) if (bubs[i].b === b || bubs.length > 7 && !i) { bubs[i].e.remove(); bubs.splice(i, 1); }
    const e = document.createElement('div'); e.className = 'bub' + (emo ? ' emo' : '') + (me ? ' mine' : ''); if (!me) { const s = document.createElement('small'); s.textContent = b.name; e.append(s); } e.append(HAILS[w]); $('bubs').append(e); bubs.push({ b, e, t: 3.2, w: e.offsetWidth, h: e.offsetHeight });
    tone(emo ? 760 : 440, .09, me ? .05 : .08, 'sine');
    if (w === 'yer' && to === sim.me && !cfg.watch) { askT = clock + 5; say(b.name + ' tramola yeri istiyor: tramola at ya da "Sen dön!" de', 'bad', 5); }
  }
  function drawBubs(dt) {
    for (let i = bubs.length; i--;) {
      const q = bubs[i]; if ((q.t -= dt) <= 0 || inMenu || !sim.boats.includes(q.b)) { q.e.remove(); bubs.splice(i, 1); continue; }
      const p = view.project(q.b.x, q.b.y, sim.B.L * 1.45 + .6), w = q.w / 2; let x = p.x, y = p.y - q.h; if (!p.front) { x = p.x < innerWidth / 2 ? innerWidth : 0; y = innerHeight * .4; }
      q.e.style.transform = `translate(${Math.round(clamp(x, w + 8, innerWidth - w - 8) - w)}px,${Math.round(clamp(y, tiny() ? 56 : 104, innerHeight - (tiny() ? 110 : 140)))}px)`; q.e.style.opacity = Math.min(1, q.t * 3);
    }
  }
  let hailT = -9, tip = null, tipT = 0;
  function hail(w) { if (cfg.watch || inMenu || clock - hailT < 1.05) return; hailT = clock; net ? net.hail(w) : sim.hail(sim.me, w); if (w === 'protesto') protT = 0; if (w === 'sendon') askT = 0; talk(false); tip = null; tipT = 0; $('quick').hidden = true; }
  function talk(on) { $('say').hidden = !on; $('talk').classList.toggle('on', on); $('talk').setAttribute('aria-expanded', on); if (on) $('quick').hidden = true; }
  // o anda söylenmesi doğru olan söz düğmenin yanında belirir
  function advise() {
    const w = clock < askT ? 'sendon' : clock < protT ? 'protesto' : sim.hint(sim.me); if (w) { if (w !== tip) tipT = clock; tip = w; } else if (clock - tipT > 1.5) tip = null; if (w) tipT = Math.max(tipT, clock - .3);
    const q = $('quick'), off = !tip || !$('say').hidden || clock - hailT < 4; if (q.hidden !== off) q.hidden = off; if (tip) { txt(q, HAILS[tip]); q._w = tip; } for (const b of $('say').querySelectorAll('[data-w]')) b.classList.toggle('hint', b.dataset.w === tip);
  }
  for (const w in HAILS) { const b = document.createElement('button'); b.dataset.w = w; b.textContent = HAILS[w]; b.onclick = () => { audio(); hail(w); b.blur(); }; $(w[0] === 'e' && w.length === 2 ? 'sayE' : 'sayW').append(b); }
  $('talk').onclick = e => { audio(); talk($('say').hidden); e.currentTarget.blur(); }; $('quick').onclick = e => { audio(); hail(e.currentTarget._w); e.currentTarget.blur(); };

  function results() {
    if (inMenu || !(cfg.watch ? sim.finished >= sim.fleet : sim.me.done)) return;
    sim.rank(); const tm = cfg.team && sim.teams(), all = sim.finished >= sim.fleet, NM = ['Turuncu', 'Mavi'];
    $('resT').hidden = !tm; if (tm) $('resT').textContent = `${NM[tm.lead]} takım ${all ? 'kazandı' : 'önde'}. Turuncu ${tm.p[0]} puan, Mavi ${tm.p[1]} puan` + (cfg.team === 2 ? ' (sonuncu tekne kimdeyse o takım kaybeder)' : ' (az puan kazanır)');
    $('again').hidden = !!cfg.watch || !!net;
    $('resH').textContent = cfg.watch ? 'Yarış bitti' : sim.me.dq ? 'Yarış dışı: ' + DQ[sim.me.dq] : sim.me.done === 1 ? 'Kazandın!' : sim.me.done + '. bitirdin';
    const L = $('resL'); L.textContent = '';
    for (const b of sim.order) { const li = document.createElement('li'); if (b.me) li.className = 'me'; if (b.team >= 0) li.style.boxShadow = `inset 7px 0 ${b.me ? '#fff' : b.col}`; for (const s of [b.pos + '.', b.name, b.dq || (b.done ? mmss(b.time) : 'denizde')]) { const x = document.createElement('span'); x.textContent = s; li.append(x); } L.append(li); }
    if (!$('res').open && !$('pause').open) $('res').showModal();
  }

  // ---- start hattına kaç saniye ----
  function startLink() {
    const b = sim.me; if (cfg.watch || inMenu || sim.wait || b.done || b.leg >= 0) return view.link = null;
    if (b.ocs) return view.link = { x: clamp(b.x, 1 - sim.half, sim.half - 1), c: 'early', s: null, back: true };
    const r = sim.toLine(b), left = Math.max(0, -sim.t);
    if (r.over) return view.link = { x: r.x, c: 'early', s: null, back: true };
    const d = r.s == null ? null : r.s - left;                // eksi: tabancadan önce varır, fodepar
    view.link = { x: r.x, s: r.s, d, c: d == null ? 'none' : d < 0 ? 'early' : d < 1 ? 'now' : 'late' };
  }
  // ---- rüzgarın sertliği ----
  const AIR = [[1, 'Sakin', '#e6eef2'], [4, 'Esinti', '#d9edf2'], [7, 'Hafif', '#bfe6ea'], [11, 'Tatlı', '#93dcc8'], [17, 'Orta', '#ffd76a'], [22, 'Sert', '#ff9d3c'], [28, 'Kuvvetli', '#f0532d'], [99, 'Fırtınamsı', '#b3122a']];
  function air(b) {
    const p = sim.puff(b.x, b.y), w = sim.wind(b.x, b.y), i = AIR.findIndex(a => w < a[0]), d = Math.round(p.s * cfg.wind), e = $('air');
    txt(e, Math.abs(p.s) > .07 ? (p.d > 0 ? 'Sağdan ' : 'Soldan ') + (d < 0 ? '−' : '+') + Math.abs(d) + ' kn' : AIR[i][1] + ' ' + Math.round(w) + ' kn');
    if (e._c !== i) { e._c = i; e.style.background = AIR[i][2]; e.style.color = i > 5 ? '#fff' : '#06283d'; }
  }

  // ---- gösterge ----
  const sym = (e, i, name) => { if (e._t === name) return; e._t = name; e.setAttribute('aria-label', name); e.querySelector('use').setAttribute('href', '#i-' + i); };
  const tiny = () => innerWidth <= 560 || innerHeight <= 560;
  // ıskota çubuğu: solu boş, sağı sıkı (düğmeler gibi). Yeşil, rotaya uyan açı; beyaz çizgi, ıskotanın yeri. Yanlışsa basılacak düğme sararır
  function sheet(b, am) {
    if (b.trim == null) return; const { SHEET: H, trimFor, autoTrim } = Yelken, w = trimFor(am), d = b.trim - w, at = v => clamp((H.max - v) / (H.max - H.min) * 100, 0, 100), [g, m] = $('trim').children, on = !b.done && am > 34 && !autoTrim(b);
    const a = at(w + H.ok), c = at(w - H.ok); g.style.left = a + '%'; g.style.width = c - a + '%'; m.style.left = at(b.trim) + '%';
    $('pull').classList.toggle('hint', on && d > H.ok + 2); $('ease').classList.toggle('hint', on && d < -H.ok - 2);
  }
  const rows = []; let restT = 0;
  for (const n of ['pointerdown', 'wheel', 'touchmove']) $('rest').addEventListener(n, () => { restT = performance.now() + 6000; }, { passive: true });
  function hud() {
    const b = sim.me, t = sim.t, am = Math.abs(b.twa), kn = Math.max(0, b.v / KN);
    txt($('kn'), f1(kn));
    const c = $('clock');
    c.classList.toggle('hot', t < 0 && t > -10 || b.ocs || b.pen > 0 && !b.done);
    txt($('time'), t < 0 ? mmss(Math.ceil(-t)) : mmss(b.done && !b.dq ? b.time : t));
    const L = sim.legs, li = b.leg; if (document.body.classList.contains('wait') !== !!sim.wait) document.body.classList.toggle('wait'); $('begin').hidden = !sim.host;
    if (sim.wait) { c.classList.remove('hot'); txt($('time'), cfg.startMin + ':00'); } const boss = sim.wait && sim.boats[sim.wait - 1];
    txt($('leg'), sim.wait ? (sim.host ? 'Startı sen vereceksin' : boss.name + ' başlatacak') : b.dq ? 'Yarış dışı' : b.pen > 0 && !b.done ? (b.mode === 'pen' || cfg.watch || Math.abs(b.rot) > 50 ? 'Ceza: ' + Math.ceil(b.pen) + ' dönüş' : penT > clock ? 'Ceza: ' + Math.ceil(b.pen) + ' dönüş · ' + Math.ceil(penT - clock) + ' sn' : 'Ceza: yer açılınca') : b.round && t < 0 ? 'Ucundan dolan' : b.done ? (cfg.watch ? 'Bitirdi: ' : 'Bitirdin: ') + b.pos + '.' : t < 0 ? 'Starta kalan' : b.ocs ? (cfg.watch ? 'Fodepar' : 'Fodepar: geri dön') : li < 0 ? 'Hattı geç' : (L[li] === 'up' ? 'Orsa bacağı' : L[li] === 'gate' ? 'Pupa, kapıya' : 'Pupa, finişe') + (L.length > 2 ? ' · tur ' + (li < 2 ? 1 : 2) : ''));
    sym($('tack'), am < 90 ? 'tack' : 'gybe', am < 90 ? 'Tramola' : 'Kavança');
    $('vmg').classList.toggle('on', b.mode === 'vmg'); $('vmg').setAttribute('aria-pressed', b.mode === 'vmg');
    sym($('kite'), 'kite', b.spinOn ? 'Balon indir' : 'Balon bas'); $('kite').classList.toggle('on', b.spinOn); $('kite').querySelector('u').style.width = b.spin * 100 + '%';
    { const e = $('pen'), n = b.done || cfg.watch ? 0 : Math.ceil(b.pen); if (e._n !== n) { e._n = n; e.hidden = !n; txt(e.querySelector('b'), String(n)); e.setAttribute('aria-label', 'Ceza dönüşü yap, kalan ' + n); } e.classList.toggle('on', b.mode === 'pen'); }
    if (!cfg.watch) { advise(); sheet(b, am); }
    // öndeki
    const i = b.pos - 1, A = sim.order[i - 1], N = sim.order[i + 1];
    const tm = cfg.team && sim.teams(); $('teams').hidden = !tm; if (tm) { txt($('tp0'), tiny() ? (t < 0 ? '–' : String(tm.p[0])) : 'Turuncu' + (t < 0 ? '' : ' ' + tm.p[0])); txt($('tp1'), tiny() ? (t < 0 ? '–' : String(tm.p[1])) : 'Mavi' + (t < 0 ? '' : ' ' + tm.p[1])); $('tp0').className = t < 0 || tm.lead ? '' : 'on'; $('tp1').className = t > 0 && tm.lead ? 'on' : ''; }
    if (cfg.watch) { txt($('aName'), 'İzlediğin: ' + b.name); txt($('aGap'), b.pos + '. sıra'); }
    else if (t < 0) { const y = -sim.bow(b); txt($('aName'), y < 0 ? (tiny() ? 'Hat üstü' : 'Hat üstündesin') : tiny() ? 'Hatta' : 'Hatta mesafen'); txt($('aGap'), Math.abs(Math.round(y)) + ' m'); }
    else if (b.ocs) { txt($('aName'), tiny() ? 'Hat üstü' : 'Hat üstündesin'); txt($('aGap'), Math.max(0, Math.round(sim.bow(b))) + ' m'); }
    else if (A && !b.done) { txt($('aName'), tiny() ? 'Öndeki' : 'Öndeki: ' + A.name); txt($('aGap'), A.done ? 'bitirdi' : Math.round(b.gap) + ' m'); }
    else if (b.done) { txt($('aName'), 'Sonucun'); txt($('aGap'), b.dq || b.done + '. sıra'); }
    else { txt($('aName'), N ? (tiny() ? 'Arkadaki' : 'Arkadaki: ' + N.name) : 'Tek başınasın'); txt($('aGap'), N ? (N.ocs ? 'fodepar' : Math.round(N.gap) + ' m') : '–'); }
    // sıralama: ilk üç sabit, gerisi kaydırılır; kaydırmazsan liste seni izler
    const n = sim.order.length;
    while (rows.length < n) { const e = document.createElement('li'); e.innerHTML = '<span></span><i></i><span></span><span></span>'; $(rows.length < 3 ? 'rows' : 'rest').append(e); rows.push(e); e.onclick = () => { if (cfg.watch && e._b) { sim.me = e._b; hudT = 0; } }; }
    while (rows.length > n) rows.pop().remove();
    sim.order.forEach((q, k) => { const e = rows[k], s = e.children, cl = q === b ? 'me' : ''; e._b = q; if (e.className !== cl) e.className = cl; txt(s[0], String(q.pos)); const cc = q === b ? '#fff' : q.col; if (s[1]._c !== cc) s[1].style.background = s[1]._c = cc; txt(s[2], (q.pen > 0 && !q.done ? '↻ ' : '') + q.name); txt(s[3], q.dq ? q.dq : q.ocs ? 'fodepar' : q.done ? mmss(q.time) : t < 0 ? '' : k ? '+' + Math.round(q.gap) + ' m' : 'lider'); });
    const R = $('rest'); R.hidden = n < 4; if (n > 3 && performance.now() > restT) { const e = rows[Math.max(3, i)]; R.scrollTop = i < 3 ? 0 : e.offsetTop - R.offsetTop - (R.clientHeight - e.offsetHeight) / 2; }
    air(b); startLink(); map();
  }
  // sağanağın haritadaki lekesi: denizdekiyle aynı şekil, içi benekli
  const blots = new Map();
  function blot(q) {
    const id = q.x + '|' + q.c; let c = blots.get(id); if (c) return c; if (blots.size > 12) blots.clear();
    const w = 96, h = 176, f = q.x, s = Math.sin; c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), I = x.createImageData(w, h), d = I.data, C = q.k > 0 ? [2, 22, 44] : [176, 226, 238];
    for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) {
      const a = (i / w - .5) * 4, l = (j / h - .5) * 2.8, n = s(a * 5 + l * 3 + f) + s(a * 3.1 - l * 9 + f * 2) * .8 + s(a * 11 + l * 15 + f * 3) * .6 + s(a * 17 - l * 23) * .4;
      d[o] = C[0]; d[o + 1] = C[1]; d[o + 2] = C[2]; d[o + 3] = 255 * clamp(Yelken.shape(a + n * .05, l + n * .025, f) * (.82 + n * .11), 0, 1);
    }
    x.putImageData(I, 0, 0); blots.set(id, c); return c;
  }
  // gerçek koyda kıyı ve marina, haritada zemin olarak
  const grounds = {};
  function land(place) {
    const K = window.YelkenKoy && YelkenKoy[place]; if (!K) return null; if (grounds[place]) return grounds[place];
    const N = K.near, q = 5, w = (N.w - 1) * N.s / q, h = (N.h - 1) * N.s / q, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w; c.height = h; const I = x.createImageData(w, h), d = I.data;
    for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) { const e = K.shoreAt(N.x + (i + .5) * q, N.y + (h - j - .5) * q); if (e < -4) continue; const s = e < 3; d[o] = s ? 240 : 178; d[o + 1] = s ? 232 : 172; d[o + 2] = s ? 205 : 128; d[o + 3] = 255 * clamp((e + 4) / 5, 0, 1); }
    x.putImageData(I, 0, 0); const X = v => (v - N.x) / q, Y = v => h - (v - N.y) / q; x.strokeStyle = '#eef3f4'; x.lineWidth = 1.1; for (const p of K.piers) { x.beginPath(); x.moveTo(X(p[0]), Y(p[1])); x.lineTo(X(p[2]), Y(p[3])); x.stroke(); }
    return grounds[place] = { c, x: N.x, y: N.y + h * q, w: w * q, h: h * q, tags: [['Yelken kulübü', K.club[0], K.club[1] + 25], ['Marina', 200, -640], ['Yalıkavak', 960, -560]] };
  }
  // Harita: kuzey yukarıda. Koyu leke sağanak, açık leke kesik; yeşil sancak, kırmızı iskele layline'ı.
  // v: {x, y: ortadaki nokta (m), k: piksel/m}, u: çizgi ölçeği
  function chart(g, W, H, v, u, big) {
    const k = v.k, X = x => W / 2 + (x - v.x) * k, Y = y => H / 2 - (y - v.y) * k, m = sim.me; g.clearRect(0, 0, W, H); g.setLineDash([]); g.lineJoin = 'round';
    const label = (s, x, y, c, px) => { g.font = `700 ${px * u}px "Barlow Condensed","Arial Narrow",sans-serif`; g.textAlign = 'center'; g.lineWidth = 3 * u; g.strokeStyle = 'rgba(6,40,61,.75)'; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); };
    const G = land(sim.cfg.place); if (G) g.drawImage(G.c, X(G.x), Y(G.y), G.w * k, G.h * k);
    if (big && k / u > .3) { g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = u; g.beginPath(); for (let x = Math.ceil((v.x - W / 2 / k) / 50) * 50; X(x) < W; x += 50) { g.moveTo(X(x), 0); g.lineTo(X(x), H); } for (let y = Math.ceil((v.y - H / 2 / k) / 50) * 50; Y(y) > 0; y += 50) { g.moveTo(0, Y(y)); g.lineTo(W, Y(y)); } g.stroke(); }
    for (const q of sim.gusts) {
      const p = sim.gustAt(q); if (p.a <= 0) continue; g.save(); g.globalAlpha = p.a * Math.min(1, .45 + Math.abs(q.k) * 1.6); g.translate(X(p.x), Y(p.y)); g.rotate(Math.atan2(-q.uy, q.ux)); g.drawImage(blot(q), -q.W * 2 * k, -q.L * 1.4 * k, q.W * 4 * k, q.L * 2.8 * k); g.restore();
    }
    const line = (x0, y0, x1, y1, c, w, d) => { g.strokeStyle = c; g.lineWidth = w * u; g.setLineDash((d || []).map(q => q * u)); g.beginPath(); g.moveTo(X(x0), Y(y0)); g.lineTo(X(x1), Y(y1)); g.stroke(); g.setLineDash([]); };
    if (big && G) for (const [n, a, b] of G.tags) label(n, X(a), Y(b), '#fff', 15);
    const l = sim.laylines(), s = big ? 1.4 : 1; if (l) { line(l.x, l.y, l.port[0], l.port[1], '#ff7a68', 2 * s, [6, 3]); line(l.x, l.y, l.stbd[0], l.stbd[1], '#4dfb9a', 2 * s, [6, 3]); }
    line(-sim.half, 0, sim.half, 0, '#fff', 2.4 * s);
    const dot = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(X(x), Y(y), r * s * u, 0, 7); g.fill(); };
    dot(sim.mark.x, sim.mark.y, 4, '#ff5a1f'); if (sim.legs.length > 2) { dot(-sim.gateW, sim.gateY, 2.8, '#ff5a1f'); dot(sim.gateW, sim.gateY, 2.8, '#ff5a1f'); }
    // şamandıra sahası (3 tekne boyu, takım yarışında 2)
    if (m.leg >= 0 && !m.done) { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = u; g.setLineDash([3 * u, 3 * u]); for (const q of sim.marks(sim.legs[m.leg])) { g.beginPath(); g.arc(X(q.x), Y(q.y), sim.zoneR() * k, 0, 7); g.stroke(); } g.setLineDash([]); }
    const boat = (b, x, y, c, z) => { g.save(); g.translate(x, y); g.rotate(b.h * RAD); g.fillStyle = c; g.strokeStyle = '#06283d'; g.lineWidth = 1.5 * u; g.beginPath(); g.moveTo(0, -8 * z * u); g.lineTo(5 * z * u, 6 * z * u); g.lineTo(-5 * z * u, 6 * z * u); g.closePath(); g.stroke(); g.fill(); g.restore(); };
    for (const b of sim.boats) if (b !== m && !b.off) { const c = b.team === 0 ? '#ff8a55' : b.team === 1 ? '#8fb8ff' : '#e4f1f6'; if (big) { boat(b, X(b.x), Y(b.y), b.team < 0 ? b.col : c, .8); if (k / u > 2.2) label(b.name, X(b.x), Y(b.y) + 20 * u, '#fff', 13); } else dot(b.x, b.y, 2.5, c); }
    let x = X(m.x) - W / 2, y = Y(m.y) - H / 2; if (!big) { const R = Math.hypot(x, y), q = Math.min(1, (W / 2 - 9 * u) / (R || 1)); x *= q; y *= q; } boat(m, W / 2 + x, H / 2 + y, '#ffcf3f', big ? 1.2 : 1);
    // rüzgar oku: teknenin bulunduğu yerdeki yön
    g.save(); if (big) g.translate(W / 2, 30 * u); else g.translate(W / 2, H / 2); g.rotate(sim.dirAt(m.x, m.y) * RAD); const e = big ? -16 * u : -H / 2 + 3 * u, z = big ? 2 : 1; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, e + 9 * z * 1.6 * u); g.lineTo(4.5 * z * u, e); g.lineTo(0, e + 3 * z * u); g.lineTo(-4.5 * z * u, e); g.fill(); g.restore();
  }
  const fit = (w, pad) => { const top = sim.mark.y + 30, bot = -80; return { x: 0, y: (top + bot) / 2, k: (w - pad) / Math.max(top - bot, (sim.half + 12) * 2) }; };
  function map() { const e = $('map'); chart(e.getContext('2d'), 256, 256, fit(256, 28), 256 / (e.clientWidth || 128), false); }

  // ---- büyük harita: tekerlek, iki parmak veya + − ile yaklaş; sürükleyince gezer ----
  const big = { on: false, x: 0, y: 0, z: 1, own: false }, bigC = $('bigC'), fingers = new Map();
  function bigView() { const r = bigC.clientWidth || 300, u = Math.min(devicePixelRatio || 1, 2), W = Math.round(r * u), f = fit(W, 40 * u); if (bigC.width !== W) bigC.width = bigC.height = W; return { W, u, k: f.k * big.z, f }; }
  function bigDraw() { const v = bigView(); if (big.own) { big.x = sim.me.x; big.y = sim.me.y; } chart(bigC.getContext('2d'), v.W, v.W, { x: big.x, y: big.y, k: v.k }, v.u, true); txt($('bigT'), $('time').textContent); }
  function bigShow(on) { big.on = on; $('big').hidden = !on; $('mapB').setAttribute('aria-expanded', on); fingers.clear(); if (on) { const v = bigView(); Object.assign(big, { x: v.f.x, y: v.f.y, z: 1, own: false }); bigDraw(); } }
  // (px, py): ekranda sabit kalacak nokta, tuvalin ortasına göre css pikseli
  function bigZoom(f, px, py) { const a = bigView(), z = clamp(big.z * f, land(sim.cfg.place) ? .14 : .7, 12), q = a.k / a.u, r = q * z / big.z; big.x += px / q - px / r; big.y -= py / q - py / r; big.z = z; }
  const at = e => { const r = bigC.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  bigC.addEventListener('wheel', e => { e.preventDefault(); big.own = false; bigZoom(Math.exp(-e.deltaY * .0016), ...at(e)); }, { passive: false });
  bigC.addEventListener('pointerdown', e => { fingers.set(e.pointerId, at(e)); try { bigC.setPointerCapture(e.pointerId); } catch (_) { } });
  bigC.addEventListener('pointermove', e => {
    const p = fingers.get(e.pointerId); if (!p) return; const c = at(e), v = bigView(), q = v.k / v.u; big.own = false;
    if (fingers.size === 1) { big.x -= (c[0] - p[0]) / q; big.y += (c[1] - p[1]) / q; }
    else { const o = [...fingers].find(f => f[0] !== e.pointerId)[1], d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(c[0] - o[0], c[1] - o[1]); if (d0 > 8 && d1 > 8) bigZoom(d1 / d0, (c[0] + o[0]) / 2, (c[1] + o[1]) / 2); }
    fingers.set(e.pointerId, c);
  });
  for (const n of ['pointerup', 'pointercancel']) bigC.addEventListener(n, e => fingers.delete(e.pointerId));
  $('mapB').onclick = e => { bigShow(!big.on); e.currentTarget.blur(); }; $('bigX').onclick = () => bigShow(false);
  const step = f => e => { if (big.z === 1 && f > 1) big.own = true; bigZoom(f, 0, 0); e.currentTarget.blur(); };
  $('bigIn').onclick = step(1.6); $('bigOut').onclick = step(1 / 1.6); $('bigMe').onclick = e => { big.own = true; if (big.z < 2) big.z = 3; e.currentTarget.blur(); };
  function tag() {
    const T = sim.target(), e = $('tag'); if (inMenu || !T || big.on) { e.style.display = 'none'; return; }
    const K = view.link; if (K && !K.back) {
      if (K.s == null || K.s > 25) { e.style.display = 'none'; return; }
      const D = Math.abs(K.d), s = (K.s < 10 ? f1(K.s) : Math.round(K.s)) + ' sn', n = K.c === 'now' ? 'tam zamanında' : (D < 10 ? f1(D) : Math.round(D)) + ' sn ' + (K.d < 0 ? 'erken' : 'geç');
      if (e._s !== s + n) { e._s = s + n; e.className = 'hud card ' + K.c; e.textContent = ''; const q = document.createElement('b'); q.textContent = s; e.append(q, ' ' + n); e._w = e.offsetWidth; }
      e.style.display = 'block'; const m = sim.me, x1 = view.le ? view.le.x : K.x, p = view.project((m.x + x1) / 2, m.y / 2, .4), w = (e._w || 130) / 2, sm = innerWidth < 560, lw = !sm && innerHeight <= 480;
      const x = p.front ? clamp(p.x, w + 12, innerWidth - w - 12) : innerWidth / 2, y = p.front ? clamp(p.y - 46, sm ? 205 : lw ? 96 : 130, innerHeight - (sm ? 130 : lw ? 100 : 150)) : innerHeight * .62;
      e.style.transform = `translate(${Math.round(x - w)}px,${Math.round(y)}px)`; return;
    }
    e.className = 'hud card' + (K ? ' early' : '');
    const b = sim.me, d = T.n === 'Start hattı' ? Math.abs(sim.bow(b)) : Math.hypot(T.x - b.x, T.y - b.y);
    const s = T.n + '|' + Math.round(d); if (e._s !== s) { e._s = s; e.textContent = T.n + ' '; const q = document.createElement('b'); q.textContent = Math.round(d) + ' m'; e.append(q); e._w = e.offsetWidth; }
    e.style.display = 'block';
    const p = view.project(T.x, T.y, 4.2), w = (e._w || 150) / 2; let x = p.x, y = p.y - 34;
    if (!p.front) { x = x < innerWidth / 2 ? innerWidth : 0; y = innerHeight * .4; }
    const small = innerWidth <= 560, lo = (small ? 12 : 14) + w, hi = innerWidth - lo;
    x = clamp(x, lo, hi); const lw = !small && innerHeight <= 480; y = clamp(y, small ? 205 : lw ? 96 : 130, innerHeight - (lw ? 96 : 140));
    if (lw) x = clamp(x, w + 110, innerWidth - w - 80); else if (!small) x = clamp(x, w + (innerWidth > 820 ? 250 : 206), innerWidth - w - (innerWidth > 820 ? 205 : 180));
    e.style.transform = `translate(${Math.round(x - w)}px,${Math.round(y)}px)`;
  }

  function load(c, made) {
    cfg = Object.assign({}, BASE, c); if (cfg.skip != null) cfg.startIn = 45;
    sim = made || new Sim(cfg); game.sim = sim; acc = 0; hudT = 0; paused = false; keys.l = keys.r = keys.e = keys.i = 0;
    if (cfg.skip != null) { while (sim.t < cfg.skip) sim.step(1 / 30); sim.events.length = 0; }   // sürmekte olan yarışa gir
    view.load(sim); view.zoom = 1; view.mode = 0;
    restT = 0; talk(false); $('quick').hidden = true; tip = null; penT = protT = askT = 0; hailT = -9; for (const q of bubs) q.e.remove(); bubs.length = 0; bigShow(false); msgT = 0; $('msg').classList.remove('show'); for (const d of document.querySelectorAll('dialog[open]')) d.close();
  }
  // menünün arkasında kendi kendine süren yarış
  function demo(c) { load({ wind: 13, count: 7, ...c, watch: true, skip: 22 }); }
  const hangUp = () => { if (net) net.close(); net = null; };
  // oda sunucusundaki yarış: first = {k:'create'|'join'|'watch', ...}
  function online(first) {
    hangUp(); const me = net = Yelken.Net.connect(first, {
      init(s, c, again) { if (net !== me) return; start(c, s); if (again) say('Yeniden bağlandın, dümen sende', 'good'); },
      person(i) { view.renew(i); if (sim.boats[i].human) say(sim.boats[i].name + ' yarışa katıldı'); },
      go() { if (net !== me) return; penT = protT = askT = 0; horn(1.1); say('Start sayımı başladı: ' + cfg.startMin + ' dakika', 'good', 4); hudT = 0; },
      weak() { say('Bağlantı zayıf, veri gecikiyor', 'bad', 2.5); },
      lost() { say('Bağlantı koptu, yeniden deneniyor', 'bad', 20); },
      fail(m) { net = null; if (!inMenu) menu('races'); game.onNote(m); },
      end() { net = null; menu('races'); game.onNote('Yarış odası kapandı'); }
    });
  }
  function start(c, made) {
    if (!made) hangUp();
    inMenu = false; shift(0); $('menu').hidden = true;
    load(c, made); document.body.className = cfg.watch ? 'watch' : 'race';
    $('kite').style.display = sim.B.spin ? '' : 'none';
    if (sim.wait && !cfg.watch) say(sim.host ? 'Herkes gelince "Startı başlat"a bas' : 'Start verilene kadar serbestçe dolaş', '', 6); else say(cfg.watch ? 'İzliyorsun: ' + cfg.room : (cfg.room ? cfg.room + '. ' : '') + 'Komite botu ile pin arasından start al' + ({ I: '. I bayrağı: son dakikada hattı geçme', U: '. U bayrağı: son dakikada hattı geçen yarış dışı', B: '. Siyah bayrak: son dakikada hattı geçen yarış dışı' }[cfg.flag] || ''), '', 5);
    hud(); if (document.activeElement) document.activeElement.blur();
  }
  function menu(s) { hangUp(); inMenu = true; document.body.className = 'menu'; if (windG) windG.gain.value = washG.gain.value = 0; $('menu').hidden = false; demo(game.demoCfg()); game.onMenu(s); }
  function shift(w) { view.shift = w; view.size(); }
  const follow = d => { const o = sim.order; sim.me = o[(sim.me.pos - 1 + d + o.length) % o.length]; hudT = 0; };
  function frame(ms) {
    requestAnimationFrame(frame);
    const dt = Math.min(.1, (ms - prev) / 1000 || 0); prev = ms; if (!sim) return; view.pace(dt);
    if (!paused && (net || !upright())) {
      const b = sim.me; if (!cfg.watch) { b.steer = keys.r - keys.l; b.pull = keys.e - keys.i; if (net) net.input(b.steer, b.pull); }
      if (inMenu) { view.ox = .7 + clock * .05; view.oy = .06; view.zoom = 1.25; if (b.done) sim.me = sim.order.find(q => !q.done) || b; if (sim.finished >= sim.fleet) return demo(cfg); }
      acc += dt; clock += dt; let n = 0;
      while (acc >= 1 / 60 && n++ < 7) { sim.step(1 / 60); acc -= 1 / 60; } if (n > 6) acc = 0;
      for (const e of sim.events) event(e); sim.events.length = 0;
      if (msgT > 0 && (msgT -= dt) <= 0) $('msg').classList.remove('show');
      if (!inMenu && (hudT -= dt) <= 0) { hudT = .1; hud(); if (sim.me.shore && !cfg.watch && msgT <= 0) say('Kıyıya dayandın, denize dön', 'bad'); if (windG) { const n = ac.currentTime, kn = Math.max(0, b.v / KN); windG.gain.setTargetAtTime(muted ? 0 : .012 + b.tws * .0016 + b.tws * b.tws * .00022 + b.v * .006, n, .3); windF.frequency.setTargetAtTime(520 + b.tws * 42, n, .4); washG.gain.setTargetAtTime(muted ? 0 : clamp(kn - 3, 0, 20) * .016, n, .25); } if ($('res').open) results(); }
    }
    if (big.on && !inMenu) bigDraw();
    view.clean = inMenu; view.frame(paused ? 0 : dt, clock); tag(); drawBubs(paused ? 0 : dt);
  }

  // ---- telefon: yatay ekran ----
  // Android'de tam ekrana geçip yatay kilitler. iPhone buna izin vermez; orada #turn "yan çevir" der, tek başına yarış o sırada bekler.
  const phone = () => matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) <= 600, root = document.documentElement;
  const upright = () => !inMenu && phone() && innerHeight > innerWidth && !root.classList.contains('tall');
  async function wide() {
    try { const f = root.requestFullscreen || root.webkitRequestFullscreen; if (f && !document.fullscreenElement) await f.call(root, { navigationUI: 'hide' }); } catch (_) { }
    try { await screen.orientation.lock('landscape'); } catch (_) { }
  }
  addEventListener('click', e => { if (!inMenu || document.fullscreenElement || !phone() || root.classList.contains('tall') || !e.target.closest || !e.target.closest('button')) return; wide(); }, true);      // menüde; yarışın ortasında zorlamaz
  $('wide').onclick = wide; if (!root.requestFullscreen || !screen.orientation || !screen.orientation.lock) $('wide').hidden = true;
  $('stay').onclick = () => { root.classList.add('tall'); try { screen.orientation.unlock(); } catch (_) { } };

  // ---- kontroller ----
  const act = {
    tack: () => { sim.tack(sim.me); if (net) net.cmd('tack'); },
    vmg: () => { const m = sim.me; m.mode === 'vmg' ? m.mode = 'hold' : sim.vmg(m); if (net) net.cmd(m.mode); hudT = 0; },
    pen: () => { const m = sim.me; if (m.pen <= 0 || m.done) return; sim.turns(m); if (net) net.cmd('turns'); hudT = 0; },
    kite: () => { const m = sim.me; if (!sim.B.spin) return; if (!m.spinOn && Math.abs(m.twa) < 78) say('Balon için önce apaza aç', 'bad'); else { sim.kite(m); if (net) net.cmd('kite'); hudT = 0; } }
  };
  for (const k in act) $(k).onclick = e => { audio(); act[k](); e.currentTarget.blur(); };
  $('begin').onclick = e => { audio(); if (net && sim.host) net.begin(); e.currentTarget.blur(); };
  const hold = (id, k) => { const e = $(id), off = () => { keys[k] = 0; e.classList.remove('on'); }; e.addEventListener('pointerdown', x => { audio(); x.preventDefault(); if (cfg.watch) { if (k === 'l' || k === 'r') follow(k === 'l' ? -1 : 1); return; } try { e.setPointerCapture(x.pointerId); } catch (_) { } keys[k] = 1; e.classList.add('on'); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(n, off); };
  hold('left', 'l'); hold('right', 'r'); hold('ease', 'e'); hold('pull', 'i');
  const map2 = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowDown: 'e', KeyS: 'e', ArrowUp: 'i', KeyW: 'i' };
  addEventListener('keydown', e => {
    if (inMenu || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey) return; const k = map2[e.code];
    if (k && cfg.watch) { e.preventDefault(); if (!e.repeat && (k === 'l' || k === 'r')) follow(k === 'l' ? -1 : 1); return; }
    if (k) { keys[k] = 1; audio(); e.preventDefault(); return; }
    if (e.code === 'Space') e.preventDefault(); if (e.repeat) return;
    if (cfg.watch && /Space|Key[TVBZQY]|Digit/.test(e.code)) return;
    if (/^Digit[1-6]$/.test(e.code)) { audio(); return hail(Object.keys(HAILS)[e.code[5] - 1]); }
    ({ KeyZ: act.pen, KeyQ: () => { if (!$('quick').hidden) hail($('quick')._w); }, KeyY: () => talk($('say').hidden), Space: act.tack, KeyT: act.tack, KeyV: act.vmg, KeyB: act.kite, KeyC: () => { view.mode ^= 1; view.zoom = 1; }, KeyM: () => { muted = !muted; say(muted ? 'Ses kapalı' : 'Ses açık', '', 1.2); }, KeyP: open, KeyH: () => bigShow(!big.on), Escape: () => { bigShow(false); talk(false); } }[e.code] || (() => { }))(); audio();
  });
  addEventListener('keyup', e => { const k = map2[e.code]; if (k) keys[k] = 0; });
  addEventListener('blur', () => { keys.l = keys.r = keys.e = keys.i = 0; });
  let drag = null; const gl = $('gl');
  gl.addEventListener('pointerdown', e => { audio(); talk(false); drag = [e.clientX, e.clientY]; gl.setPointerCapture(e.pointerId); });
  gl.addEventListener('pointermove', e => { if (!drag) return; view.ox += (e.clientX - drag[0]) * .006; view.oy = clamp(view.oy + (e.clientY - drag[1]) * .005, -.2, 1); drag = [e.clientX, e.clientY]; });
  gl.addEventListener('pointerup', () => drag = null); gl.addEventListener('pointercancel', () => drag = null);
  gl.addEventListener('dblclick', () => { view.ox = view.oy = 0; view.zoom = 1; });
  gl.addEventListener('wheel', e => { e.preventDefault(); view.zoom = clamp(view.zoom * Math.exp(e.deltaY * .001), .6, 3); }, { passive: false });

  function open() { audio(); if ($('res').open) $('res').close(); $('pH').textContent = cfg.watch ? 'İzliyorsun' : net ? 'Yarış sürüyor' : 'Yarış durdu'; $('pRe').hidden = !!cfg.watch || !!net; paused = !net; keys.l = keys.r = keys.e = keys.i = 0; $('pause').showModal(); }
  const again = () => { const c = { ...cfg }; delete c.startIn; start(c); };
  $('pRules').onclick = () => $('rules').showModal(); $('rulesX').onclick = () => $('rules').close();
  $('gear').onclick = open; $('pGo').onclick = () => $('pause').close(); $('pRe').onclick = again; $('again').onclick = again; $('resX').onclick = () => $('res').close();
  $('pMenu').onclick = () => menu('home'); $('pRaces').onclick = $('resSet').onclick = () => menu('races');
  $('pause').addEventListener('close', () => { paused = false; });

  const game = window.YelkenOyunu = { start, online, demo, menu, onNote() { }, shift, get inMenu() { return inMenu; }, get config() { return cfg; }, sim: null, keys };
  const boot = () => {
    try { view = new Yelken.View($('gl')); game.view = view; } catch (e) { $('loadt').textContent = 'Bu tarayıcıda WebGL açılamadı. Donanım hızlandırmayı açıp sayfayı yenile.'; return; }
    menu('home'); $('load').remove(); requestAnimationFrame(frame);
  };
  if (!window.THREE) $('loadt').textContent = '3D kütüphanesi yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.';
  else Promise.race([document.fonts ? document.fonts.load('700 40px "Barlow Condensed"') : 0, new Promise(r => setTimeout(r, 1500))]).catch(() => { }).then(() => document.readyState === 'loading' ? new Promise(r => addEventListener('DOMContentLoaded', r)) : 0).then(boot);
}
