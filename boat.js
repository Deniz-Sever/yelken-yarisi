// Tekneler: gövde, donanım, yelken, ekip. Ölçüler gerçek sınıflara yakındır. Baş -Z, sancak +X.
(function () {
  if (!window.THREE) return;
  const T = THREE, { clamp, RAD, sgn } = Yelken, { S, wave, Buoyancy, wakeMat, skirt } = Yelken.Sea, V3 = (x, y, z) => new T.Vector3(x, y, z);
  const lin = c => new T.Color(c).convertSRGBToLinear(), FONT = '"Barlow Condensed","Arial Narrow",sans-serif';

  // ---- PBR malzemeler ----
  const M = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: lin(c), roughness: .5, metalness: 0, side: T.DoubleSide }, o));
  const gel = c => new T.MeshPhysicalMaterial({ color: lin(c), roughness: .32, metalness: 0, clearcoat: .9, clearcoatRoughness: .08, side: T.DoubleSide });   // jelkotlu polyester
  const white = gel('#f4f6f5'), grip = M('#c3cbd0', { roughness: .92 }), alu = M('#b9c0c6', { roughness: .34, metalness: .95 }), dark = M('#15191d', { roughness: .62 }), wood = M('#b98a4e', { roughness: .45 }), skinned = new T.MeshStandardMaterial({ vertexColors: true, roughness: .78, side: T.DoubleSide }), ropeM = M('#dfe5e8', { roughness: .9 }), wireM = M('#8d979e', { roughness: .4, metalness: .8 });

  // ---- geometri yardımcıları ----
  function geo(pos, uv, idx) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }
  // parçaları tek geometride topla (az çizim çağrısı). parça: geometri ya da [geometri, renk]
  function merge(list) {
    const p = [], n = [], c = [], ix = []; let base = 0;
    for (const e of list) {
      const [g, col] = Array.isArray(e) ? e : [e], P = g.attributes.position, N = g.attributes.normal, k = col && lin(col);
      for (let i = 0; i < P.count; i++) { p.push(P.getX(i), P.getY(i), P.getZ(i)); n.push(N.getX(i), N.getY(i), N.getZ(i)); if (k) c.push(k.r, k.g, k.b); }
      if (g.index) for (const i of g.index.array) ix.push(i + base); else for (let i = 0; i < P.count; i++) ix.push(i + base); base += P.count;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); if (c.length) g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g;
  }
  const UP = V3(0, 1, 0), _q = new T.Quaternion(), _m = new T.Matrix4(), ONE = V3(1, 1, 1);
  const at = (g, x, y, z, rx, ry, rz) => g.applyMatrix4(_m.makeRotationFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)).setPosition(x, y, z));
  const box = (w, h, d, x, y, z, rx, ry, rz) => at(new T.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  // iki nokta arasında boru
  function tube(a, b, r1, r2, n) { a = V3(...a); b = V3(...b); const d = b.clone().sub(a), g = new T.CylinderGeometry(r2 == null ? r1 : r2, r1, d.length(), n || 7); _q.setFromUnitVectors(UP, d.clone().normalize()); return g.applyMatrix4(_m.compose(a.addScaledVector(d, .5), _q, ONE)); }
  const ball = (r, x, y, z, sy) => { const g = new T.SphereGeometry(r, 12, 9); if (sy) g.scale(1, sy, 1); return at(g, x, y, z); };
  function strip(a, b, n, t0, t1) { const p = [], ix = []; for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; p.push(...a(t), ...b(t)); if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } return geo(p, null, ix); }

  // Yuvarlak karinalı gövde: kesitler ortada dolgun, başta V. Renk şeridi ayrı grup.
  function hull(L, B, fb, pram, wide) {
    const hb = t => B / 2 * (t < .4 ? wide + (1 - wide) * Math.sin(t / .4 * Math.PI / 2) : pram ? 1 - .48 * Math.pow((t - .4) / .6, 2) : Math.pow(Math.max(0, 1 - Math.pow((t - .4) / .6, 2.1)), .8));
    const z = t => L / 2 - t * L, sh = t => fb + .72 * fb * Math.pow(Math.max(0, t - .5), 2), rk = t => (pram ? .3 : .12) * Math.pow(Math.max(0, t - .55) / .45, 2) + .05 * Math.max(0, .3 - t);
    const NT = 34, NV = 24, p = [], wi = [], ti = [];
    for (let i = 0; i <= NT; i++) { const t = 1 - Math.pow(1 - i / NT, 1.25), e = 2 / (3.3 - (pram ? .5 : 1.5) * clamp((t - .5) / .5, 0, 1)), k = -.15 + rk(t);
      for (let j = 0; j <= NV; j++) { const v = j / NV * 2 - 1, a = Math.abs(v) * Math.PI / 2; p.push(sgn(v) * hb(t) * Math.pow(Math.sin(a), e) * (.94 + .06 * Math.abs(v)), k + (sh(t) - k) * (1 - Math.pow(Math.max(0, Math.cos(a)), e)), z(t));
        if (i < NT && j < NV) { const q = i * (NV + 1) + j, m = Math.abs((j + .5) / NV * 2 - 1); (m > .74 && m < .92 ? ti : wi).push(q, q + 1, q + NV + 1, q + 1, q + NV + 2, q + NV + 1); } } }
    for (const i of pram ? [0, NT] : [0]) for (let j = 1; j < NV; j++) { const o = i * (NV + 1); wi.push(o, o + j, o + j + 1); }   // ayna
    const H = geo(p, null, wi.concat(ti)); H.addGroup(0, wi.length, 0); H.addGroup(wi.length, ti.length, 1);
    const E = s => t => [s * hb(t), sh(t), z(t)], inn = s => t => [s * hb(t) * .64, sh(t) + .03, z(t)], fl = s => t => [s * hb(t) * .56, sh(t) - fb * .62, z(t)], mid = f => t => { const q = f(t); return [0, q[1] + .06, q[2]]; };
    const c0 = .05, c1 = pram ? .8 : .56, D = [], F = [];
    for (const s of [-1, 1]) { D.push(strip(E(s), inn(s), 18, 0, c1), strip(E(s), mid(E(1)), 14, c1, 1), strip(E(s), mid(E(1)), 1, 0, c0)); F.push(strip(inn(s), fl(s), 14, c0, c1)); }
    F.push(strip(fl(-1), fl(1), 6, c0, c1));
    const across = t => { const a = [inn(-1), inn(1), fl(-1), fl(1)].map(f => f(t)); return geo([...a[0], ...a[1], ...a[2], ...a[3]], null, [0, 1, 2, 1, 3, 2]); };
    D.push(across(c1), across(c0));
    const rail = []; for (const s of [-1, 1]) for (let i = 0; i < 16; i++) { const a = E(s)(i / 16), b = E(s)((i + 1) / 16 * .999); rail.push(tube(a, b, .021, .021, 6)); }
    return { H, D, F, rail, hb, sh, z, c0, c1 };
  }
  // yelken yüzeyi: tack/clew/head köşeleri, w(v): enine doluluk, b: torbalanma yönü, tw: üstte açılma (twist)
  function sail(tack, clew, head, w, b, nu, nv, tw) {
    const p = [], uv = [], ix = [], q = V3(), r = V3();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv;
      q.copy(tack).lerp(head, v); r.copy(clew).sub(tack).multiplyScalar(u * w(v)); q.add(r);
      const d = 4 * Math.pow(u, .7) * (1 - u) * (.35 + .65 * Math.sin(Math.PI * Math.min(1, .18 + v * .8))) * w(v); q.addScaledVector(b, d);
      q.x += (tw || 0) * u * v * Math.sin(Math.min(1, v * 1.15) * Math.PI * .62);
      p.push(q.x, q.y, q.z); uv.push(u * w(v), v);
      if (i < nu && j < nv) { const k = j * (nu + 1) + i; ix.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
    }
    return geo(p, uv, ix);
  }
  const cvs = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; };

  // trap: trapezdeki kişi sayısı, em: sınıf amblemi rengi
  const RIG = {
    optimist: { fb: .36, pram: 1, wide: .82, mz: -.72, luff: 1.9, foot: 1.9, boom: .52, top: .62, peak: .75, em: '#1c2a86' },
    laser: { fb: .3, wide: .78, mz: -1.05, luff: 5.0, foot: 2.6, boom: .62, top: .06, em: '#c8161d' },
    '420': { fb: .4, wide: .8, mz: -.6, luff: 4.9, foot: 2.3, boom: .75, top: .1, jib: [-1.85, 3.9, 1.5], trap: 1, em: '#1b3f9c' },
    '470': { fb: .42, wide: .78, mz: -.7, luff: 5.6, foot: 2.55, boom: .78, top: .1, jib: [-2.15, 4.5, 1.7], trap: 1, em: '#1b3f9c' },
    '29er': { fb: .38, wide: .95, mz: -.55, luff: 5.7, foot: 2.1, boom: .72, top: .3, jib: [-2.0, 4.6, 1.5], sprit: 1.7, trap: 1, em: '#111418', film: 1 },
    '49er': { fb: .4, wide: .95, mz: -.6, luff: 7.4, foot: 2.5, boom: .78, top: .42, jib: [-2.25, 5.9, 1.75], sprit: 1.9, wing: 1, trap: 2, em: '#111418', film: 1 }
  };
  const HUES = ['#ff5a1f', '#0a5cff', '#00a05a', '#e0115f', '#ffb400', '#5b2bd6', '#00a5c8', '#8a1538', '#1b2a41', '#7ac100', '#ff8fa3', '#a8572a'];

  function boatKit(key) {
    const B = Yelken.BOATS[key], R = RIG[key], hw = R.wing ? 1.75 : B.B, h = hull(B.L, hw, R.fb, R.pram, R.wide), fb = R.fb, mz = R.mz, by = fb + R.boom, luff = R.luff, floor = fb * .4;
    const mastH = luff + R.boom + .1, hd = fb + mastH, wMain = v => 1 - (1 - R.top) * Math.pow(v, 1.35), end = B.L / 2;
    const kit = { key, B, R, h, by, hw, mastH, floor };
    kit.main = sail(V3(0, 0, 0), V3(0, .06, R.foot), V3(0, luff - .1, .12 + luff * .015), wMain, V3(R.foot * .125, 0, 0), 14, 20, R.foot * .3);
    if (R.peak) { const p = kit.main.attributes.position; for (let i = 0; i < p.count; i++) { const v = i / p.count; p.setY(i, p.getY(i) + R.peak * v * clamp(p.getZ(i) / R.foot, 0, 1) * 1.1); } kit.main.computeVertexNormals(); }
    if (R.jib) kit.jib = sail(V3(0, 0, 0), V3(0, .12, R.jib[2]), V3(0, R.jib[1], mz - R.jib[0] - .12), v => 1 - v * .97, V3(R.jib[2] * .12, 0, 0), 8, 14, R.jib[2] * .22);
    if (B.kite === 'sym') {
      kit.spin = sail(V3(-B.L * .33, .25, -.35), V3(B.L * .36, .25, -.2), V3(-B.L * .02, R.jib[1] + .35, .55), v => Math.sqrt(Math.max(0, 1 - Math.pow(v, 2.6))) * (1 + .15 * Math.sin(v * 3)), V3(0, .25, -B.L * .42), 14, 16);
      const p = kit.spin.attributes.position, uv = kit.spin.attributes.uv; for (let j = 0; j <= 16; j++) { const v = j / 16, w = Math.sqrt(Math.max(0, 1 - Math.pow(v, 2.6))); for (let i = 0; i < 15; i++) { const k = j * 15 + i, u = i / 14 - .5; p.setX(k, u * B.L * .74 * w * (1 + .2 * Math.sin(v * 3))); uv.setX(k, .5 + u * w); } } kit.spin.computeVertexNormals();
    }
    if (B.kite === 'asym') kit.spin = sail(V3(0, 0, 0), V3(B.L * .28, .35, B.L * .95), V3(0, luff * .92, R.sprit + B.L / 2 + mz - .1), v => Math.sqrt(Math.max(0, 1 - Math.pow(v, 2.1))) * (1 + .18 * Math.sin(v * 3)), V3(B.L * .36, 0, -B.L * .2), 14, 18);
    const film = R.film; kit.film = film;

    // güverte ve kokpit
    const deck = h.D.slice(), wz = z => clamp((end - z) / B.L, 0, 1), beam = z => h.hb(wz(z));
    if (B.crew > 1 && !R.wing) deck.push(box(beam(mz + 1.1) * 1.3, .05, .3, 0, fb - .03, mz + 1.1));                          // oturak
    if (R.pram) deck.push(box(beam(-.1) * 1.3, .04, .2, 0, fb - .06, -.1), box(beam(mz) * 1.8, .04, .16, 0, fb + .02, mz));
    if (key !== 'laser') deck.push(box(.09, fb * .55, 1.15, 0, floor + fb * .25, mz + .85));                                  // salma kasası
    if (R.wing) for (const s of [-1, 1]) deck.push(box(.66, .06, 2.1, s * 1.13, fb + .11, .85, 0, 0, s * .16));
    kit.deck = merge(deck); kit.floor2 = merge(h.F);
    // koyu parçalar: borda lastiği, ayak kayışları, makaralar, kıç rayı, salma başı
    const D = h.rail.slice(), st = [];
    for (const s of [-1, 1]) { D.push(box(.05, .012, B.L * .32, s * .16, floor + .1, end - B.L * .25)); D.push(box(.07, .05, .09, s * beam(mz + .9) * .8, fb + .05, mz + .9)); if (R.wing) D.push(tube([s * 1.47, fb + .18, -.2], [s * 1.47, fb + .18, 1.9], .03)); }
    D.push(box(.03, .16, .3, 0, fb + .08, mz + .75), box(.12, .04, .14, 0, floor + .04, mz + R.foot * .72)); D.push(ball(.045, 0, fb + .07, mz + R.foot * .72));
    kit.dark = merge(D);
    // direk, gurcata, teller
    const metal = [tube([0, floor, mz], [0, hd, mz], R.pram ? .024 : .038, R.pram ? .022 : .024, 10)], sp = fb + mastH * .46, hound = R.jib ? fb + R.jib[1] + .3 : 0; kit.hound = hound || fb + mastH * .7;
    if (R.jib) { for (const s of [-1, 1]) { const tip = [s * .34, sp, mz + .14], foot = [s * hw * .46, fb, mz + .32]; metal.push(tube([0, sp, mz], tip, .012)); st.push(tube(foot, tip, .0055, .0055, 5), tube(tip, [0, hound, mz], .0055, .0055, 5)); } st.push(tube([0, fb + .06, R.jib[0] - .03], [0, hound, mz], .006, .006, 5)); }
    if (R.sprit) metal.push(tube([0, fb + .1, -end + .5], [0, fb + .1, -end - R.sprit + .05], .034, .028));
    kit.metal = merge(metal); if (st.length) kit.wires = merge(st);
    // bumba ve palanga (ana yelkenle döner)
    kit.boom = merge([tube([0, -.05, 0], [0, -.05, R.foot + .1], .034, .03, 9), tube([0, -.07, R.foot * .32], [0, -R.boom * .72, .05], .011, .011, 5)]);
    if (R.peak) kit.sprit = tube([-.03, .1, .02], [-.03, luff + R.peak - .1, R.foot * .6], .014);
    kit.rudder = merge([box(.032, .82, .25, 0, -.38, .13, .08), box(.05, .3, .16, 0, .02, .03)]);
    kit.tiller = merge([tube([0, .17, .05], [0, .2, -Math.min(1.05, B.L * .24)], .018, .014, 6)]); kit.tl = Math.min(1.05, B.L * .24);
    kit.vane = merge([[tube([0, -.1, 0], [0, .02, 0], .006), '#9aa3a9'], [at(new T.ConeGeometry(.035, .16, 5), 0, .02, -.16, -Math.PI / 2), '#e8251a'], [tube([0, .02, -.1], [0, .02, .16], .006), '#22282c'], [box(.004, .1, .12, 0, .03, .19), '#e8251a']]);
    return kit;
  }

  // ---- ekip: oturan ve trapezde duran beden. Rüzgar üstü = -X ----
  const SK = '#c08a64', SUIT = '#14181c', _people = {};
  function person(vest, cap, trap) {
    const key = vest + cap + !!trap; if (_people[key]) return _people[key]; const L = [], add = (g, c) => L.push([g, c]);
    const head = (x, y, z) => { add(tube([x, y - .2, z], [x, y - .08, z], .055, .05), SK); add(ball(.105, x, y, z, 1.18), SK); add(at(new T.SphereGeometry(.118, 12, 6, 0, 7, 0, 1.45), x, y + .025, z), cap); add(box(.05, .015, .16, x, y + .04, z - .15, .15), cap); add(box(.16, .035, .02, x, y + .015, z - .1), '#0b0d0f'); };
    if (trap) {
      for (const s of [-1, 1]) { const z = s * .16; add(box(.1, .06, .25, 0, .03, z), '#0b0d0f'); add(tube([0, .06, z], [.05, .5, z * .85], .05, .066), SUIT); add(ball(.066, .05, .5, z * .85), SUIT); add(tube([.05, .5, z * .85], [0, .95, z * .55], .068, .088), SUIT); }
      add(ball(.15, 0, .97, 0, .8), SUIT); add(tube([0, .95, 0], [-.03, 1.42, 0], .14, .18, 10), vest); add(ball(.17, -.03, 1.4, 0, .55), vest); add(box(.09, .13, .26, .13, .98, 0), '#23292e');
      for (const s of [-1, 1]) { add(ball(.07, -.03, 1.4, s * .2), SUIT); add(tube([-.03, 1.4, s * .2], [.18, 1.18, s * .26], .055, .045), SUIT); add(tube([.18, 1.18, s * .26], [.38, 1.3, s * .1], .043, .033), SUIT); add(ball(.042, .4, 1.31, s * .1), '#1d2226'); }
      head(-.03, 1.68, 0);
    } else {
      for (const s of [-1, 1]) { const z = s * .11; add(tube([0, .1, z], [.42, .15, z * 1.2], .09, .068), SUIT); add(ball(.068, .42, .15, z * 1.2), SUIT); add(tube([.42, .15, z * 1.2], [.5, -.24, z * 1.1], .062, .046), SUIT); add(box(.25, .07, .1, .56, -.27, z * 1.1), '#0b0d0f'); }
      add(ball(.15, 0, .12, 0, .8), SUIT); add(tube([0, .14, 0], [-.17, .56, 0], .145, .18, 10), vest); add(ball(.172, -.17, .55, 0, .55), vest);
      for (const s of [-1, 1]) { add(ball(.07, -.17, .55, s * .2), SUIT); add(tube([-.17, .55, s * .2], [.02, .32, s * .27], .056, .045), SUIT); add(tube([.02, .32, s * .27], [.26, .34, s * .12], .043, .033), SUIT); add(ball(.04, .28, .345, s * .11), '#1d2226'); }
      head(-.23, .84, 0);
    }
    return _people[key] = merge(L);
  }

  // ışık geçiren yelken bezi: arkadan gelen güneş kumaştan süzülür. fs: atlasın hangi yüzü
  function cloth(map, o, atlas) {
    const m = new T.MeshStandardMaterial(Object.assign({ map, side: T.DoubleSide, roughness: .58, metalness: 0, envMapIntensity: .8 }, o)), fs = { value: 1 }; m.fs = fs;
    m.onBeforeCompile = s => {
      s.uniforms.fs = fs;
      s.fragmentShader = 'uniform float fs;\n' + s.fragmentShader.replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n#if NUM_DIR_LIGHTS > 0\n{float bk=max(dot(-geometry.normal,directionalLights[0].direction),0.);reflectedLight.directDiffuse+=material.diffuseColor*directionalLights[0].color*bk*.42;}\n#endif\n');
      if (atlas) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor*=mapTexelToLinear(texture2D(map,vec2(clamp(vUv.x,.002,.996)*.5+((gl_FrontFacing==(fs>0.))?0.:.5),vUv.y)));');
    };
    m.customProgramCacheKey = () => 'cloth' + !!atlas; return m;
  }

  function sailArt(kit, b, tint, W, H) {
    const { R, B } = kit, num = String(100 + (b.id * 37 + 61) % 800) + (b.id % 10), wd = v => 1 - (1 - R.top) * Math.pow(v, 1.35);
    return cvs(W * 2, H, c => {
      for (const side of [0, 1]) {
        c.save(); if (side) { c.translate(W * 2, 0); c.scale(-1, 1); }   // sağ yarı ayna: sancaktan bakınca yazı düz okunur
        const X = u => side ? W - u * W : u * W, Y = v => H - v * H, k = H / 1024;
        const line = (u0, v0, u1, v1) => { c.beginPath(); c.moveTo(X(u0), Y(v0)); c.lineTo(X(u1), Y(v1)); c.stroke(); };
        if (kit.film) { c.fillStyle = '#d5dbd9'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(40,50,56,.35)'; c.lineWidth = 1.6 * k; for (let i = 0; i < 26; i++) { line(1, i / 13 - .5, 0, i / 13 + .1); line(1, i / 13 - .2, 0, i / 13 - .5); } }
        else { c.fillStyle = '#f7f7f3'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(120,140,150,.05)'; for (let i = 0; i < 40; i++) c.fillRect(0, i * H / 40, W, H / 80); }
        c.strokeStyle = 'rgba(70,90,104,.4)'; c.lineWidth = 2 * k; for (let v = .1; v < .98; v += .115) { line(0, v + .025, .5, v); line(.5, v, 1, v - .035); }                 // panel dikişleri
        c.strokeStyle = 'rgba(70,90,104,.22)'; for (const a of [.12, .22, .34]) { line(1, 0, 1 - a * 1.5, .3); line(0, 0, a, .24); }
        c.lineCap = 'round'; const full = kit.film || R.top > .25;                                                                  // çıtalar
        for (const v of full ? [.16, .3, .44, .58, .72, .86] : [.24, .43, .62, .8]) { const e = wd(v), s = full && !R.peak ? 0 : e * (v > .7 ? .25 : .62); c.strokeStyle = kit.film ? '#20262a' : 'rgba(150,165,174,.75)'; c.lineWidth = 11 * k; line(s, v + (full ? .02 : .012), e * .985, v - .006); c.strokeStyle = kit.film ? '#5a646a' : 'rgba(255,255,255,.8)'; c.lineWidth = 5 * k; line(s, v + (full ? .02 : .012), e * .985, v - .006); }
        c.strokeStyle = 'rgba(90,108,120,.45)'; c.lineWidth = 9 * k; c.beginPath(); for (let v = 0; v <= 1; v += .05) c.lineTo(X(wd(v) * .992), Y(v)); c.stroke();             // güngörmez dikişi
        if (B.crew > 1 && !kit.film) { c.fillStyle = 'rgba(150,185,200,.55)'; c.fillRect(Math.min(X(.12), X(.46)), Y(.235), W * .34, H * .1); }                                  // pencere
        const txt = (s, u, v, px, col) => { c.fillStyle = col; c.font = `700 ${px * k}px ${FONT}`; c.fillText(s, X(u), Y(v)); };
        c.textAlign = 'center'; c.textBaseline = 'middle'; const dv = side ? .075 : 0;                                                                                    // sancak numarası üstte
        txt(B.name === 'Laser' ? '✺' : B.name === 'Optimist' ? 'IO' : B.name, wd(.8) * .46, .79, B.name.length > 4 ? 46 : 62, R.em);
        const nc = kit.film ? '#111418' : R.em === '#c8161d' ? '#15306e' : '#c4141c'; txt('TUR', wd(.6) * .47, .565 + dv, 76, nc); txt(num, wd(.5) * .47, .495 + dv, 76, nc);
        c.fillStyle = tint; c.fillRect(0, H * .905, W, H * .095); txt(b.name.toLocaleUpperCase('tr'), .45, .046, 74, '#fff');
        c.restore();
      }
    });
  }

  const cyl1 = new T.CylinderGeometry(1, 1, 1, 6), _a = V3(), _b = V3();
  function makeBoat(kit, b, own) {
    const { B, R, h } = kit, G = new T.Group(), body = new T.Group(), junk = G.junk = []; G.add(body); body.rotation.order = 'XZY';
    const tint = b.team >= 0 ? (b.team ? '#0a5cff' : '#ff5a1f') : b.me ? '#ff5a1f' : HUES[1 + (b.id + HUES.length - 2) % (HUES.length - 1)]; G.tint = tint;
    const mesh = (g, m, p, sh) => { const o = new T.Mesh(g, m); o.castShadow = sh !== false; o.receiveShadow = true; (p || body).add(o); return o; }, keep = m => { junk.push(m); if (m.map) junk.push(m.map); return m; };
    mesh(h.H, [white, keep(gel(tint))]); mesh(kit.deck, white); mesh(kit.floor2, grip, body, false); mesh(kit.dark, dark); mesh(kit.metal, alu); if (kit.wires) mesh(kit.wires, wireM, body, false);
    const rud = new T.Group(); rud.position.set(0, R.fb - .08, B.L / 2 + .03 + (R.wing ? .22 : 0)); body.add(rud); mesh(kit.rudder, white, rud); mesh(kit.tiller, dark, rud, false);
    // ana yelken
    const big = own ? 1 : 2, tex = sailArt(kit, b, tint, 512 / big, 1024 / big), ma = keep(cloth(tex, null, true));
    const main = new T.Group(); main.position.set(0, kit.by, R.mz + .04); body.add(main); const ms = new T.Group(); main.add(ms); mesh(kit.main, ma, ms); mesh(kit.boom, alu, main); if (kit.sprit) mesh(kit.sprit, alu, ms);
    let jib = null, js = null;
    if (kit.jib) {
      const jt = cvs(128, 256, (c, w, H) => { c.fillStyle = kit.film ? '#d5dbd9' : '#f7f7f3'; c.fillRect(0, 0, w, H); c.strokeStyle = kit.film ? 'rgba(40,50,56,.35)' : 'rgba(70,90,104,.35)'; for (let i = 1; i < 9; i++) { c.beginPath(); c.moveTo(0, H * i / 9 - 8); c.lineTo(w, H * i / 9 + 6); c.stroke(); } c.lineWidth = 4; c.strokeStyle = 'rgba(90,108,120,.5)'; c.beginPath(); c.moveTo(w, H); c.lineTo(w * .03, 0); c.stroke(); });
      jib = new T.Group(); jib.position.set(0, R.fb + .1, R.jib[0]); body.add(jib); js = new T.Group(); jib.add(js); mesh(kit.jib, keep(cloth(jt)), js);
    }
    // balon
    let spin = null, pole = null;
    if (kit.spin) {
      const kt = cvs(256, 256, (c, w, H) => { c.fillStyle = tint; c.fillRect(0, 0, w, H); c.fillStyle = '#fbfbf8'; c.fillRect(0, H * .5, w, H * .16); c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 1.5; for (let i = 1; i < 7; i++) { c.beginPath(); c.moveTo(w * i / 7, H * .5); c.lineTo(w / 2, 0); c.moveTo(0, H * (.45 + i * .08)); c.lineTo(w, H * (.45 + i * .08)); c.stroke(); } });
      spin = new T.Group(); spin.position.set(0, R.fb + .35, B.kite === 'asym' ? -B.L / 2 - R.sprit + .1 : -B.L / 2 - .1); body.add(spin); const sg = new T.Group(); spin.add(sg); spin.inner = sg;
      mesh(kit.spin, keep(cloth(kt, { roughness: .42, transparent: true, opacity: .95 })), sg);
      if (B.kite === 'sym') { pole = new T.Group(); body.add(pole); pole.position.set(0, kit.by + .3, R.mz); mesh(new T.CylinderGeometry(.024, .024, 1.7, 8), alu, pole).position.z = -.85; pole.children[0].rotation.x = Math.PI / 2; }
    }
    const rod = (r, m) => { const o = mesh(cyl1, m || ropeM, body, false); o.set = (a, c) => { _b.copy(c).sub(a); const l = _b.length() || .01; o.scale.set(r, l, r); o.position.copy(a).addScaledVector(_b, .5); o.quaternion.setFromUnitVectors(UP, _b.divideScalar(l)); }; return o; };
    // ekip
    const vests = [tint, tint === '#ffb400' ? '#0a5cff' : '#ffd23c'], crew = [];
    for (let i = 0; i < B.crew; i++) { const k = R.pram ? .8 : .97, on = R.trap && i >= B.crew - R.trap, c = { sit: mesh(person(vests[i], i ? '#20262b' : '#f4f6f7'), skinned), tz: 0, k }; if (on) { c.hang = mesh(person(vests[i], i ? '#20262b' : '#f4f6f7', true), skinned); c.wire = rod(.006, wireM); } crew.push(c); }
    const sheet = rod(.0075), ext = rod(.011, dark);
    const vane = new T.Group(); vane.position.set(0, R.fb + kit.mastH + .1, R.mz); body.add(vane); mesh(kit.vane, skinned, vane, false);
    const sk = skirt(B.L, kit.hw, R.wide, R.pram); junk.push(sk.material, sk.geometry); sk.layers.set(1); G.add(sk);

    // köpük izi
    const N = 46, wg = new T.BufferGeometry(), wp = new Float32Array(N * 6), wa = new Float32Array(N * 6), ix = [];
    for (let i = 0; i < N - 1; i++) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    wg.setAttribute('position', new T.BufferAttribute(wp, 3)); wg.setAttribute('a', new T.BufferAttribute(wa, 3)); wg.setIndex(ix); junk.push(wg);
    const wake = new T.Mesh(wg, wakeMat); wake.frustumCulled = false; wake.renderOrder = 2; wake.layers.set(1);
    const trail = [], fl = G.float = new Buoyancy(B.L, kit.hw, .2 + B.L * .012);
    G.wake = wake; G.dispose = () => { for (const j of junk) j.dispose(); };

    let lean = sgn(b.twa) || 1, bAng = 0, em = 0;
    G.sync = (dt, sim, spray, near) => {
      const now = S.now, x = b.x, z = -b.y, hr = b.h * RAD, sx = Math.sin(hr), cz = -Math.cos(hr), kn = b.v / .5144, plane = clamp(kn - 7, 0, 8) / 8;
      G.position.set(x, 0, z); G.rotation.y = -hr;
      if (near < 400) fl.step(dt, x, z, sx, cz, plane);
      // rüzgarla yatma yok: baş-kıç, iniş-çıkış ve dalganın küçük yalpası var
      body.position.y = fl.y + plane * .05; body.rotation.x = fl.pitch + plane * .07; body.rotation.z = fl.roll;
      const am = Math.abs(b.twa), s = b.twa >= 0 ? 1 : -1; 
      const luffing = am < 36 || b.sheet < .5, target = b.human && b.trim != null ? Math.min(b.trim, am * .95) : b.sheet < .5 ? clamp(am * .95, 0, 88) : clamp((am - 32) * .62 + 7, 3, 82), gale = clamp((b.tws - 12) / 14, 0, 1);
      bAng += ((am < 24 ? b.twa * .6 : s * target) - bAng) * Math.min(1, dt * 4.5);
      const w = luffing ? Math.sin(now * (17 + gale * 8) + b.id) * .8 : 1 + Math.sin(now * (2.3 + gale * 5) + b.id) * (.04 + gale * .05);
      main.rotation.y = bAng * RAD + (luffing ? Math.sin(now * 11 + b.id) * .05 : 0); ms.scale.x = s * w || .01; ma.fs.value = sgn(ms.scale.x);
      if (jib) { jib.rotation.y = (bAng * .72 + s * 6) * RAD; js.scale.x = s * (luffing ? Math.sin(now * 19 + b.id * 2) * .8 : 1) || .01; jib.visible = !(b.spin > .5 && B.kite === 'asym'); }
      const ry = rud.rotation.y = clamp(b.rate / 60, -1, 1) * .6;
      if (spin) {
        const k = b.spin; spin.visible = k > .02;
        const puff = k * (am < 78 ? .5 + .4 * Math.sin(now * 13 + b.id) : 1 + .05 * Math.sin(now * 3.1 + b.id));
        if (B.kite === 'asym') { spin.inner.scale.set(s * Math.max(.05, puff), Math.max(.05, k), Math.max(.12, .3 + .7 * k)); spin.rotation.y = s * clamp((am - 90) * .25, 0, 14) * RAD; }
        else { spin.inner.scale.set(s * Math.max(.05, k), Math.max(.05, k), Math.max(.05, puff)); spin.rotation.y = s * -clamp((180 - am) * .55, 0, 48) * RAD; pole.visible = k > .3; pole.rotation.y = s * clamp((am - 80) * .75, 8, 75) * RAD; }
      }
      // ekip: hafif havada içeride, sertte asılır; trapezli sınıflarda trapeze çıkar
      lean += (s - lean) * Math.min(1, dt * 2.6);
      const sym = b.spin > .5 && B.kite === 'sym', hike = clamp((b.tws - 5) / 9, 0, 1) * (am < 125 && !sym ? 1 : .35) * (b.sheet < .5 ? .2 : 1), edge = R.wing ? 1.45 : kit.hw * .46, sL = sgn(lean);
      crew.forEach((c, i) => {
        const wside = i === 1 && B.kite === 'sym' && am > 130 ? -.4 : 1, pz = i ? R.mz + 1.35 : Math.min(B.L * .22, R.mz + (B.crew > 1 ? 2.1 : 1.75)), out = (.6 + .4 * hike) * edge * wside;
        const want = c.hang && b.tws > 8.5 && am < (R.wing || R.sprit ? 150 : 122) && !sym && b.sheet > .5 && Math.abs(lean) > .8 && !(b.done) ? 1 : 0; c.tz += clamp(want - c.tz, -dt * 1.8, dt * 1.1);
        const up = c.tz > .05; c.sit.visible = !up; if (c.hang) c.hang.visible = c.wire.visible = up;
        if (up) {
          const a = (12 + 50 * c.tz + clamp((b.tws - 12) * 1.2, 0, 9) + Math.sin(now * 1.7 + i) * 1.5) * RAD, e = R.wing ? 1.45 : kit.hw * .47, y0 = R.fb + (R.wing ? .2 : .05);
          c.hang.position.set(-sL * e, y0, pz); c.hang.scale.set(sL * c.k, c.k, c.k); c.hang.rotation.z = sL * a;
          c.wire.set(_a.set(0, kit.hound, R.mz), _p.set(-sL * (e + Math.sin(a) * .98 * c.k - .12), y0 + Math.cos(a) * .98 * c.k + .08, pz)); c.hx = -sL * (e + Math.sin(a) * 1.1); c.hy = y0 + Math.cos(a) * 1.2;
        } else {
          c.sit.position.set(-lean * out, R.fb + .03 + (1 - Math.abs(lean)) * -.18, pz); c.sit.scale.set(c.k * (lean * wside >= 0 ? 1 : -1), c.k, c.k); c.sit.rotation.z = lean * hike * (R.trap ? .45 : .62) * wside; c.hx = -lean * (out - .24); c.hy = R.fb + .36;
        }
        c.pz = pz;
      });
      const far = near > 90; sheet.visible = ext.visible = !far;
      if (!far) {
        const l = R.foot * .74, r = main.rotation.y; sheet.set(_a.set(Math.sin(r) * l, kit.by - .06, R.mz + Math.cos(r) * l), _p.set(0, kit.floor + .08, R.mz + R.foot * .72));
        const tz = kit.tl; ext.set(_a.set(-Math.sin(ry) * tz, rud.position.y + .2, rud.position.z - Math.cos(ry) * tz), _p.set(crew[0].hx, crew[0].hy, crew[0].pz + .1));
      }
      vane.rotation.y = b.twa * RAD; sk.material.uniforms.sp.value = clamp(b.v / 5, 0, 1);
      // serpinti: hız ve dalgaya vuruş
      if (near < 70 && dt > 0) {
        em += dt * (clamp(kn - 4.5, 0, 16) * 7 * (1 + gale * 1.4) + fl.slam * (95 + 60 * gale)) * (near > 20 ? .4 : 1); const jet = clamp((kn - 9) / 9, 0, 1); const wd = sim.dirAt(b.x, b.y) * RAD;
        while (em > 1) { em--; if (Math.random() < jet * .45) { const w = (Math.random() - .5) * kit.hw * .7, f = -B.L * .52; spray.add(x + sx * f - cz * w, fl.y + .1, z + cz * f + sx * w, sx * b.v * .35 - cz * w, 1 + jet * (1 + Math.random() * 1.6), cz * b.v * .35 + sx * w, .12 + Math.random() * .22, .5 + Math.random() * .6); continue; } const p = Math.random() < .5 ? -1 : 1, f = B.L * (.2 + Math.random() * .25), hs = kit.hw * .3, k = .6 + Math.random() * (.8 + fl.slam + plane + jet); spray.add(x + sx * f - cz * p * hs, fl.y + .12, z + cz * f + sx * p * hs, sx * b.v * .55 - cz * p * k * 1.3, .7 + k * 1.1, cz * b.v * .55 + sx * p * k * 1.3, (.05 + Math.random() * .1) * (1 + jet * 1.3 + fl.slam * .5), .4 + Math.random() * .5); }
      }
      // iz
      const last = trail[0], ex = x - sx * B.L * .42, ez = z - cz * B.L * .42;
      if (!last || Math.hypot(last.x - ex, last.z - ez) > .55 + b.v * .09) { trail.unshift({ x: ex, z: ez, nx: -cz, nz: sx, v: b.v, t: now }); if (trail.length > N - 1) trail.pop(); }
      wake.visible = near < 420; if (!wake.visible) return;
      let D = 0, px = ex, pz = ez;
      for (let i = 0; i < N; i++) {
        const q = i ? trail[Math.min(i - 1, trail.length - 1)] : { x: ex, z: ez, nx: -cz, nz: sx, v: b.v, t: now };
        D += Math.hypot(q.x - px, q.z - pz); px = q.x; pz = q.z;
        const age = now - q.t, wdt = kit.hw * .32 + age * (.22 + q.v * .035), al = i > trail.length ? 0 : clamp(q.v / 4.2, 0, 1) * Math.exp(-age * .42) * (1 - i / N) * clamp((trail.length - i) / 5, 0, 1);
        for (const e of [0, 1]) { const o = (i * 2 + e) * 3, n = e ? wdt : -wdt; wp[o] = q.x + q.nx * n; wp[o + 2] = q.z + q.nz * n; wa[o] = al; wa[o + 1] = e; wa[o + 2] = D; }
      }
      wg.attributes.position.needsUpdate = wg.attributes.a.needsUpdate = true;
    };
    return G;
  }
  const _p = V3();
  Yelken.Boat = { boatKit, makeBoat, hull, person, cvs, lin, M, merge, mats: { white, grip, alu, dark, skinned, gel }, FONT };
})();
