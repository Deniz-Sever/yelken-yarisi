// Ana ekran, yarış odaları ve yarış oluştur menüsü.
// Oda sunucusu (serve.js) varsa gerçek odalar, yoksa örnek odalar gösterilir.
{
  const { BOATS } = Yelken, G = window.YelkenOyunu, $ = id => document.getElementById(id);
  const PLACE = { yalikavak: ['Yalıkavak', 'Marina, yelken kulübü', '#3a8fd0,#d9e8e6 55%,#2a9bb0 56%'], bitez: ['Bitez', 'Yeşil koy', '#3f9bd6,#dcefeb 55%,#35b0b0 56%'], bodrum: ['Bodrum', 'Kale önü', '#2f86c9,#cfe6ee 55%,#07506f 56%'], turgutreis: ['Turgutreis', 'Adalar, gün batımı', '#4a78b0,#ffd3a1 55%,#0d4562 56%'] };
  const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  // [yelken üst y, ana yelken eni, flok eni, balon]
  const RIG = { laser: [6, 24, 0, 0], optimist: [20, 22, 0, 0], '29er': [6, 20, 12, 1], '49er': [2, 24, 13, 1], '420': [10, 20, 11, 1], '470': [6, 22, 12, 1] };
  const pic = k => { const [y, f, j, b] = RIG[k]; return `<svg viewBox="0 0 72 60" aria-hidden="true">${b ? `<path d="M37 ${y + 6}C62 ${y + 6} 72 34 60 45Q50 40 38 44Z" fill="#ff5a1f"/>` : ''}<path d="M34 ${y}Q${34 - f * .75} ${y + 16} ${34 - f} 44H34Z" fill="#fff" stroke="#06283d" stroke-width="2"/>${j ? `<path d="M37 ${y + 7}L${37 + j} 45H37Z" fill="#dbe7ed" stroke="#06283d" stroke-width="2"/>` : ''}<path d="M6 48H60Q55 57 44 57H11Z" fill="#06283d"/></svg>`; };

  // ---- örnek odalar ----
  const now = Date.now(), R = (name, host, boat, place, wind, startMin, max, inn, at, team, laps) => ({ name, host, boat, place, wind, startMin, max, inn, at: now + at * 1000, team: team || 0, laps: laps || 1 });
  const rooms = [
    R('Akşam filosu', 'Ece', 'laser', 'bodrum', 14, 3, 12, 8, 95),
    R('Miniklerin yarışı', 'Kaan', 'optimist', 'bitez', 8, 2, 20, 13, 62),
    R('Meltem kupası', 'Derya', '420', 'yalikavak', 18, 5, 10, 6, 210, 0, 2),
    R('Bodrum - Bitez', 'Poyraz', '420', 'bitez', 12, 3, 4, 3, 130, 2),
    R('Hızlı tekneler', 'Selin', '49er', 'turgutreis', 20, 3, 8, 8, 150),
    R('Gün batımı', 'Tuna', '29er', 'turgutreis', 11, 5, 8, 4, 265),
    R('Sabah antrenmanı', 'Mert', '470', 'yalikavak', 10, 3, 9, 9, -48),
    R('Kulüpler arası', 'Defne', '420', 'bodrum', 15, 5, 8, 8, -95, 4),
    R('Sert hava', 'Barış', '49er', 'yalikavak', 24, 2, 10, 10, -30, 0, 2),
    R('Pazar yarışı', 'Lara', 'laser', 'bitez', 9, 3, 14, 14, -130)
  ];
  let online = null, noteT = 0;                  // online: sunucudaki odalar
  let tab = 'join', screen = 'home', shown = '';
  const left = r => (r.at - Date.now()) / 1000;
  const kind = r => r.team ? `Takım yarışı ${r.team}v${r.team}` : 'Filo yarışı';
  function list() {
    const all = online || rooms;
    if (!online) for (const r of rooms) if (left(r) < -210) { r.at = Date.now() + (90 + Math.random() * 170) * 1000; if (!r.team) r.inn = Math.max(1, r.max - 3); else r.inn = r.max - 1; }
    const J = all.filter(r => left(r) > 0).sort((a, b) => a.at - b.at), W = all.filter(r => left(r) <= 0).sort((a, b) => b.at - a.at), L = tab === 'join' ? J : W;
    $('nJoin').textContent = J.length; $('nWatch').textContent = W.length;
    const state = r => tab === 'watch' ? ['İzle', 0] : r.inn >= r.max ? ['Dolu', 1] : left(r) < (online ? 6 : 15) ? ['Start alıyor', 1] : ['Katıl', 0];
    const key = tab + L.map(r => (r.id || rooms.indexOf(r)) + state(r)[0] + r.inn + !!r.wait).join() + !!online;
    if (key !== shown) {                       // satırları yalnızca liste değişince kur, odak kaybolmasın
      shown = key; const ul = $('rooms'); ul.textContent = '';
      if (!L.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = tab === 'join' ? 'Açık yarış yok. İlkini sen kur.' : 'Şu an süren yarış yok.'; ul.append(li); }
      for (const r of L) {
        const li = document.createElement('li'), s = state(r);
        li.innerHTML = pic(r.boat) + '<div class="t"><b></b><span></span></div><div class="n"><b></b><span></span></div><div class="n"><b class="clk"></b><span></span></div><button></button>';
        const [a, b] = li.querySelectorAll('.t *'), n = li.querySelectorAll('.n *'), k = li.querySelector('button');
        a.textContent = r.name; b.textContent = `${r.host} kurdu · ${BOATS[r.boat].name} · ${PLACE[r.place][0]} · ${r.wind} knot · ${kind(r)}${r.bots === 0 ? ' · botsuz' : ''}`;
        n[0].textContent = r.inn + '/' + r.max; n[1].textContent = 'yelkenci'; n[3].textContent = r.wait ? 'bekliyor' : tab === 'join' ? 'starta' : 'yarışta';
        k.textContent = s[0]; k.disabled = !!s[1]; k.setAttribute('aria-label', s[0] + ': ' + r.name); k.onclick = () => enter(r);
        if (r.lock) { a.insertAdjacentHTML('beforeend', '<svg class="lk" viewBox="0 0 24 24" role="img" aria-label="Şifreli"><use href="#i-lock"/></svg>'); k.setAttribute('aria-label', s[0] + ': ' + r.name + ', şifreli'); }
        li._r = r; ul.append(li);
      }
    }
    if (online) L.forEach((r, i) => $('rooms').children[i]._r.at = r.at);
    for (const li of $('rooms').children) if (li._r) li.querySelector('.clk').textContent = li._r.wait ? li._r.startMin + ' dk' : mmss(Math.abs(left(li._r)));
  }
  const nick = () => $('nick').value.trim() || 'Yelkenci';
  const FAR = Yelken.Net.far; let busy = false;    // uzak sunucu uykudan uyanırken örnek odalar gösterilmez
  if (FAR) { online = []; $('who').hidden = false; $('note').textContent = 'Oda sunucusu uyanıyor, bir dakika kadar sürebilir.'; }
  async function poll() {
    if (busy) return true; busy = true; const o = await Yelken.Net.rooms(); busy = false; if (!o && !online) return false;
    online = (o ? o.rooms : []).map(r => ({ ...r, at: Date.now() - r.t * 1000 }));
    $('who').hidden = false; const l = o && o.lan && o.lan.join(' veya '); $('lan').hidden = !l; if (l) $('lanA').textContent = l; if (Date.now() > noteT) $('note').textContent = o ? 'Odalar gerçek. Startı odayı kuran verir. Botlar açıksa boş yerlerdeki tekneleri bilgisayar sürer.' : FAR ? 'Oda sunucusu uyanıyor, bir dakika kadar sürebilir.' : 'Oda sunucusuna ulaşılamıyor, yeniden deneniyor.';
    if (G.inMenu && screen === 'races') list(); return true;
  }
  // şifreli oda: doğru girilen şifre pencere açık kaldıkça hatırlanır
  const known = new Map(); let asked = null;
  function ask(r, err) { asked = { r, k: tab }; $('askT').textContent = r.name; $('askE').textContent = err || ''; $('askP').value = known.get(r.id) || $('pass').value; if (!$('ask').open) $('ask').showModal(); $('askP').select(); }
  $('askF').addEventListener('submit', e => { e.preventDefault(); const p = $('askP').value.trim(); if (!p) { $('askE').textContent = 'Şifreyi yaz'; return $('askP').focus(); } const { r, k } = asked; known.set(r.id, p); $('ask').close(); G.online({ k, id: r.id, name: nick(), pass: p }); });
  $('askX').onclick = () => $('ask').close();
  function enter(r) {
    if (online && r.lock && !known.has(r.id)) return ask(r);
    if (online) { asked = r.lock ? { r, k: tab } : null; return G.online({ k: tab, id: r.id, name: nick(), pass: known.get(r.id) }); }
    const t = left(r), c = { boat: r.boat, place: r.place, wind: r.wind, startMin: r.startMin, laps: r.laps, team: r.team, room: r.name };
    if (tab === 'watch') G.start({ ...c, count: r.max, watch: true, skip: Math.min(210, -t) });
    else { if (t < 5) return; G.start({ ...c, count: r.inn + 1, startIn: t }); }
  }

  // ---- yarış oluştur ----
  const KEY = 'yelken-ayar';
  const S = { boat: '420', startMin: 1, type: 'filo', team: 2, place: 'bodrum', wind: 12, count: 8, laps: 1, flag: 'P', bots: 'var' };
  const OK = { boat: Object.keys(BOATS), startMin: [1, 2, 3, 5], type: ['filo', 'takim'], team: [1, 2, 3, 4], place: Object.keys(PLACE), laps: [1, 2], flag: ['P', 'I', 'U', 'B'], bots: ['var', 'yok'] };
  const FLAG = { P: 'Erken çıkan geri dönüp yeniden start alır.', I: 'Son dakikada hattı geçen, hattın ucundan dolanır.', U: 'Son dakikada hattı geçen yarış dışı kalır.', B: 'Son dakikada hattı geçen yarış dışı kalır, tekrarında da yarışamaz.' };
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in S) if (OK[k] ? OK[k].includes(o[k]) : o[k] >= 1 && o[k] <= 30) S[k] = o[k]; } catch (e) { }
  const radios = (k, items) => { $('f-' + k).innerHTML = items.map(([v, h, x]) => `<label><input type="radio" name="${k}" id="${k}-${v}" value="${v}"${String(S[k]) === String(v) ? ' checked' : ''}><span${x || ''}>${h}</span></label>`).join(''); };
  radios('boat', ['laser', 'optimist', '29er', '49er', '420', '470'].map(k => [k, pic(k) + `<b>${BOATS[k].name}</b><small>${BOATS[k].crew} kişilik${BOATS[k].spin ? ', balonlu' : ''}</small>`]));
  radios('startMin', [1, 2, 3, 5].map(v => [v, v + ' dk']));
  radios('type', [['takim', 'Takım yarışı'], ['filo', 'Filo yarışı']]);
  radios('team', [1, 2, 3, 4].map(v => [v, v + 'v' + v]));
  radios('laps', [[1, '1 tur'], [2, '2 tur']]);
  radios('flag', [['P', 'P'], ['I', 'I'], ['U', 'U'], ['B', 'Siyah']]);
  radios('bots', [['var', 'Açık'], ['yok', 'Kapalı']]);
  radios('place', Object.entries(PLACE).map(([k, p]) => [k, `<b>${p[0]}</b><small>${p[1]}</small>`, ` style="--p:linear-gradient(${p[2]})"`]));
  $('wind').value = S.wind; $('count').value = S.count;
  const force = w => w < 6 ? 'hafif' : w < 13 ? 'orta' : w < 20 ? 'sert' : 'çok sert';
  function sync() {
    const t = S.type === 'takim';
    $('windO').textContent = `${S.wind} knot, ${force(S.wind)}`; $('countO').textContent = S.count === 1 ? 'yalnız sen' : (S.bots === 'yok' ? 'en çok ' : '') + S.count + ' kişi';
    $('botsO').textContent = S.bots === 'yok' ? 'Yalnız katılan oyuncular yarışır.' : 'Boş yerlerdeki tekneleri bilgisayar sürer.';
    $('g-team').hidden = !t; $('g-count').hidden = t; $('flagO').textContent = FLAG[S.flag];
    $('sum').textContent = `${BOATS[S.boat].name}, ${PLACE[S.place][0]}, ${S.wind} knot, ${t ? `${S.team}v${S.team} takım yarışı` : `${S.count} kişilik filo yarışı`}${S.bots === 'yok' ? ', botsuz' : ''}, start ${S.startMin} dakika${S.flag === 'P' ? '' : S.flag === 'B' ? ', siyah bayrak' : ', ' + S.flag + ' bayrağı'}`;
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
  }
  let pre;
  $('make').addEventListener('input', e => {
    if (e.target.id === 'pass') return;          // şifre cihaza kaydedilmez
    const k = e.target.name, v = e.target.value; S[k] = k === 'boat' || k === 'place' || k === 'type' || k === 'flag' || k === 'bots' ? v : +v; sync();
    if (k === 'boat' || k === 'place') { clearTimeout(pre); pre = setTimeout(() => G.inMenu && G.demo({ boat: S.boat, place: S.place }), 200); }
  });
  $('make').addEventListener('submit', e => { e.preventDefault(); clearTimeout(pre); const t = S.type === 'takim', c = { boat: S.boat, place: S.place, wind: S.wind, startMin: S.startMin, laps: S.laps, flag: S.flag, count: t ? S.team * 2 : S.count, team: t ? S.team : 0, bots: S.bots !== 'yok' }; if (!online && !c.bots) { c.count = 1; c.team = 0; } online ? G.online({ k: 'create', cfg: c, name: nick(), pass: $('pass').value.trim() }) : G.start(c); });
  sync();

  // ---- ekranlar ----
  function show(s) {
    screen = s; $('menu').dataset.s = s;
    for (const id of ['home', 'races', 'create']) $(id).hidden = id !== s;
    G.shift(s === 'home' ? innerWidth * .4 : $(s).offsetWidth);
    if (s === 'create') $('g-pass').hidden = !online;
    if (s === 'races') { shown = ''; list(); }
    $(s).scrollTop = 0; $(s).querySelector('h1').focus({ preventScroll: true });
  }
  const pickTab = t => { tab = t; for (const [i, k] of [['tJoin', 'join'], ['tWatch', 'watch']]) $(i).setAttribute('aria-pressed', k === t); list(); };
  $('tJoin').onclick = () => pickTab('join'); $('tWatch').onclick = () => pickTab('watch');
  $('toRaces').onclick = () => show('races'); $('toCreate').onclick = () => show('create');
  $('toRules').onclick = () => $('rules').showModal();
  $('toHelp').onclick = () => $('help').showModal(); $('helpX').onclick = () => $('help').close();
  for (const b of document.querySelectorAll('[data-to]')) b.onclick = () => show(b.dataset.to);
  addEventListener('keydown', e => { if (e.key === 'Escape' && G.inMenu && !document.querySelector('dialog[open]') && screen !== 'home') show(screen === 'create' ? 'races' : 'home'); });
  addEventListener('resize', () => { if (G.inMenu) G.shift(screen === 'home' ? innerWidth * .4 : $(screen).offsetWidth); });
  setInterval(() => { if (G.inMenu && screen === 'races') list(); }, 500);
  // takma ad: her pencerenin kendi adı olabilsin diye önce sekmeye bakılır
  try { $('nick').value = sessionStorage.getItem('yelken-ad') || localStorage.getItem('yelken-ad') || ''; } catch (e) { }
  $('nick').addEventListener('input', () => { try { sessionStorage.setItem('yelken-ad', $('nick').value); localStorage.setItem('yelken-ad', $('nick').value); } catch (e) { } });
  const again = () => setInterval(() => { if (G.inMenu && screen === 'races') poll(); }, FAR ? 3000 : 1000);
  if (FAR) { poll(); again(); } else poll().then(ok => { if (ok) again(); });
  G.onNote = m => { if (asked && /şifre/.test(m)) { const { r } = asked; known.delete(r.id); return ask(r, m); } noteT = Date.now() + 6000; $('note').textContent = m; };
  G.onMenu = s => { show(s || 'home'); if (online) poll(); };
  G.demoCfg = () => ({ boat: S.boat, place: S.place });
}
