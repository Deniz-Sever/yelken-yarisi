// Kıyı: arazi, çam, maki, servi, kaya, ev. Tekrarlanan her şey GPU instancing ile çizilir:
// tür başına tek geometri, kıyı dilimlere bölünür ve kameranın görmediği dilim çizilmez.
(function () {
  if (!window.THREE) return;
  const T = THREE, { clamp } = Yelken, { lin, merge, cvs, FONT } = Yelken.Boat, { NOISE } = Yelken.Sea;
  const h1 = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const n1 = x => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return h1(i) * (1 - k) + h1(i + 1) * k; };
  const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
  const st = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const DEPTH = 900, SECT = 20;

  // Lambert + kendi renginden dolgu ışığı: güneş karanın arkasındayken de renkler okunur
  function mat(fill, edit) {
    const m = new T.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=diffuseColor.rgb*${fill.toFixed(2)};`); if (edit) edit(s); };
    m.customProgramCacheKey = () => 'kara' + fill + (edit ? 'z' : ''); return m;
  }
  // arazi: eğime, yüksekliğe ve gürültüye göre kum, kuru toprak, maki, kaya
  function ground(P) {
    const u = { c0: P.land[0], c1: P.land[1], c2: P.land[2], rk: '#a39a86', sa: '#dccfa6' };
    return mat(.16, s => {
      for (const k in u) s.uniforms[k] = { value: lin(u[k]) }; s.uniforms.gr = { value: P.green };
      s.vertexShader = 'varying vec3 vW,vG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vG=normal;');
      s.fragmentShader = `varying vec3 vW,vG;uniform vec3 c0,c1,c2,rk,sa;uniform float gr;${NOISE}\n` + s.fragmentShader.replace('#include <color_fragment>', `
        float n=fbm(vW.xz*.011),m=noise(vW.xz*.07),f=noise(vW.xz*.23),sl=1.-normalize(vG).y;
        vec3 c=mix(c0,c1,smoothstep(.3,.62,n));c=mix(c,c2,smoothstep(.62-gr*.25,.86-gr*.2,m*.5+n*.55+f*.15));
        c=mix(c,rk*(.62+.55*noise(vec2((vW.x+vW.z)*.05,vW.y*.22))),smoothstep(.07,.2,sl+(m-.5)*.08));
        c*=.86+.28*f;c=mix(sa,c,max(1.-vColor.r,smoothstep(2.5,6.5,vW.y+m*2.)));c=mix(vec3(.62,.55,.43),c,vColor.g);c*=mix(.5,1.,smoothstep(.1,1.6,vW.y));float lu=dot(c,vec3(.3,.59,.11));diffuseColor.rgb=max(mix(vec3(lu),c,1.25),0.)*.74;`);
    });
  }
  const at = (g, x, y, z) => { g.translate(x, y, z); return g; };
  // yumuşak ışık için normaller merkezden dışarı bakar
  function blob(w, h, d, y) { const g = new T.IcosahedronGeometry(.5, 0), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) n.setXYZ(i, p.getX(i) * 1.6, p.getY(i) * 1.6 + .25, p.getZ(i) * 1.6); g.scale(w, h, d); for (let i = 0; i < n.count; i++) { const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) || 1; n.setXYZ(i, n.getX(i) / l, n.getY(i) / l, n.getZ(i) / l); } return at(g, 0, y, 0); }
  // alt tarafı koyulaştır: sahte gölge
  function shade(g, lo, y0, y1) { const p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const k = lo + (1 - lo) * st(y0, y1, p.getY(i)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } return g; }
  const bx = (w, h, d, x, y, z, c) => [at(new T.BoxGeometry(w, h, d), x, y, z), c];
  let _K;
  function kit() {                                             // hepsi yaklaşık 1 birim; ölçek örnekte verilir
    if (_K) return _K;
    const pane = (x, y, z, w, h) => [at(new T.PlaneGeometry(w, h), x, y, z), '#8b9aa0'], W = '#ffffff';
    const house = merge([bx(1, .56, .8, 0, .2, 0, W), bx(.56, .4, .62, -.2, .66, -.08, W), bx(.4, .05, .26, .27, .5, .28, '#c8a27a'), bx(1.02, .035, .82, 0, .49, 0, '#e9e4d8'),
      pane(-.3, .24, .402, .13, .2), pane(-.02, .24, .402, .13, .2), pane(.3, .2, .402, .2, .3), pane(-.32, .68, .232, .12, .18), pane(-.1, .68, .232, .12, .18), bx(.02, .3, .02, .45, .36, .39, W)]);
    return _K = {
      pine: { g: shade(merge([[at(new T.CylinderGeometry(.035, .06, .5, 4, 1, true), 0, .2, 0), '#7a5a3e'], [blob(.95, .55, .9, .62), W], [blob(.55, .42, .6, .9), W]]), .42, .3, .95), m: mat(.22), up: 1 },
      bush: { g: shade(merge([[blob(1, .8, 1, .25), W]]), .5, -.1, .55), m: mat(.24), up: 1 },
      cypress: { g: shade(merge([[at(new T.CylinderGeometry(.05, .2, .75, 6, 1, true), 0, .55, 0), W], [at(new T.ConeGeometry(.2, .22, 6, 1, true), 0, .08, 0).rotateX(0), W]]), .5, 0, .7), m: mat(.2), up: 1 },
      rock: { g: shade(merge([[(() => { const g = new T.DodecahedronGeometry(.5, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * .7); g.computeVertexNormals(); return g; })(), W]]), .6, -.3, .2), m: mat(.28), up: 1 },
      house: { g: house, m: mat(.72), up: 0 },
      mill: { m: mat(.46), up: 0, g: merge([[at(new T.CylinderGeometry(.4, .47, 1, 14), 0, .48, 0), W], [at(new T.ConeGeometry(.47, .45, 14), 0, 1.2, 0), '#8a5a3c'], bx(.14, .3, .03, 0, .15, .46, '#5b4634'), ...[0, 1, 2, 3].map(q => { const g = new T.BoxGeometry(.06, 1.6, .03); g.rotateZ(q * Math.PI / 4); return [at(g, 0, .98, .56), '#f3eee2']; })]) }
    };
  }

  // bir türün örneklerini dilimlere ayırıp InstancedMesh kurar
  function plant(G, kind, list, up) {
    const K = kit()[kind], by = new Map(), o = new T.Object3D(), c = new T.Color();
    for (const e of list) { const k = Math.floor((Math.atan2(e.x, -e.z) / Math.PI + 1) / 2 * SECT); (by.get(k) || by.set(k, []).get(k)).push(e); }
    for (const L of by.values()) {
      const g = new T.BufferGeometry(); for (const k in K.g.attributes) g.setAttribute(k, K.g.attributes[k]); g.setIndex(K.g.index);
      const im = new T.InstancedMesh(g, K.m, L.length), b = new T.Box3(), v = new T.Vector3();
      L.forEach((e, i) => { o.position.set(e.x, e.y, e.z); o.rotation.set(0, e.r, 0); o.scale.set(e.w, e.h, e.d || e.w); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.copy(e.c)); b.expandByPoint(v.set(e.x, e.y, e.z)); });
      g.boundingSphere = b.getBoundingSphere(new T.Sphere()); g.boundingSphere.radius += 40;      // kırpma, örneklerin gerçekten durduğu yere göre
      if (K.up || up) im.layers.set(1);                              // bitki ve kaya suya yansıtılmaz
      im.matrixAutoUpdate = false; G.add(im);
    }
  }

  // ---- gerçek koy: kıyı ve yükseklik haritadan (yalikavak.js), z = -y ----
  const flat = (pos, col, ix, m) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); return new T.Mesh(g, m); };
  // teknelerin ortak gövdesi: x ekseni boyunca, pruva +x, boy 1
  function hullBox(w, h, y) { const g = new T.BoxGeometry(1, h, w, 6, 1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = x > 0 ? 1 - Math.pow(x * 2, 2.4) * .97 : 1, lo = p.getY(i) < 0; p.setZ(i, p.getZ(i) * k * (lo ? .72 : 1)); if (lo && x > .4) p.setX(i, x - .1); } g.computeVertexNormals(); return at(g, 0, y, 0); }
  // eğimli üst yapı: ön ve arka yüzü yatık kutu
  function cab(w, h, d, x, y, f, b, c) { const g = new T.BoxGeometry(w, h, d), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) + (p.getX(i) > 0 ? -f : b)); p.setZ(i, p.getZ(i) * .93); } g.computeVertexNormals(); return [at(g, x, y, 0), c]; }
  // borda: pruvaya doğru yükselen güverte, altta koyu su hattı
  function yacht(w, h, rise) { const g = hullBox(w, h, h / 2 - .01), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > h * .4 && p.getX(i) > 0) p.setY(i, p.getY(i) + rise * p.getX(i) * p.getX(i) * 4); g.computeVertexNormals(); return g; }
  let _R;
  function realKit() {
    if (_R) return _R; const W = '#ffffff', GL = '#33434d', TR = '#ddd0b4', m = mat(.42), K = kit();
    const frond = [0, 1, 2, 3, 4, 5, 6].map(i => { const g = new T.ConeGeometry(.055, .52, 3, 1, true); g.rotateZ(-1.95 + (i % 2) * .3); g.translate(.24, .93, 0); g.rotateY(i * .9); return [g, i % 2 ? '#5d7d3a' : '#4c6b30']; });
    const sail = new T.BufferGeometry(); sail.setAttribute('position', new T.Float32BufferAttribute([.08, .3, .01, -.36, .34, .1, .02, 1.42, .01, .08, .3, 0, .02, 1.42, 0, -.36, .34, .09], 3)); sail.computeVertexNormals();
    return _R = Object.assign(K, {
      deck: { g: merge([bx(1, 1, 1, 0, 0, 0, W)]), m, up: 1 },
      motor: { m: mat(.62), up: 1, g: merge([[yacht(.22, .085, .03), W], [hullBox(.224, .014, .006), '#25384a'], bx(.42, .012, .2215, -.08, .052, 0, GL),
        cab(.6, .042, .185, -.1, .096, .05, .01, W), cab(.52, .022, .188, -.1, .1, .03, .01, GL), cab(.46, .034, .16, -.13, .134, .05, .012, W), cab(.41, .018, .163, -.13, .137, .03, .01, GL), cab(.27, .026, .12, -.15, .164, .04, .02, W), cab(.24, .013, .123, -.15, .167, .03, .015, GL), bx(.2, .006, .13, -.17, .18, 0, W), cab(.025, .05, .07, -.17, .205, .01, -.01, W), bx(.12, .003, .16, -.43, .092, 0, '#b98f5e')]) },
      sail: { g: merge([[hullBox(.27, .13, .05), W], bx(.42, .05, .16, -.02, .14, 0, '#e8ecee'), bx(.36, .025, .165, -.02, .145, 0, GL), bx(.014, 1.25, .014, .06, .74, 0, '#c9d0d4'), bx(.42, .035, .035, -.15, .27, 0, '#2f5f94'), bx(.008, .008, .2, .06, .85, 0, '#c9d0d4')]), m, up: 1 },
      dinghy: { g: merge([[hullBox(.36, .12, .1), W], bx(.012, 1.3, .012, .07, .78, 0, '#c9d0d4'), [sail, '#fbfdff']]), m: mat(.5), up: 0 },
      pav: { g: merge([bx(.9, .74, .8, 0, .37, 0, '#64757c'), bx(1.08, .12, 1, 0, .8, 0, TR), bx(.12, .8, .94, -.46, .4, 0, TR), bx(.12, .8, .94, .46, .4, 0, TR), bx(.1, .8, .94, 0, .4, 0, TR)]), m, up: 0 },
      palm: { g: merge([[at(new T.CylinderGeometry(.018, .03, .95, 5, 1, true), 0, .46, 0), '#8d7558'], ...frond]), m: mat(.3), up: 1 }
    });
  }
  function buildReal(P, K, dens) {
    realKit(); const G = new T.Group(), soil = ground(P), S = K.shoreAt; let sd = 48990; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, R = (a, b) => a + (b - a) * rnd(), col = (a, b) => lin(a).lerp(lin(b), rnd()), gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.2;
    const inP = (Q, x, y) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > y) !== (Q[j][1] > y) && x < (Q[j][0] - Q[i][0]) * (y - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c; return c; };
    const mar = (x, y) => x > -170 && x < 560 && y > -1000 && y < -220 && inP(K.marina, x, y);
    const H = (x, y, d) => { if (d === undefined) d = S(x, y); if (d <= 0) return Math.max(-7, d * .3 - .3); const e = K.demAt(x, y); return 2 * st(0, 14, d) - .3 + e * st(0, 110, d) + (n2(x / 95, y / 95) - .5) * Math.min(16, e * .22) * st(20, 160, d) + (n2(x / 31 + 7, y / 31) - .5) * Math.min(5, e * .09) * st(20, 90, d); };
    const shorePts = [];
    // arazi: koyda sık, uzakta seyrek ızgara; suyun altında kalan hücreler atılır
    {
      const f = dens < 1 ? 27 : 15, axis = (a, b, lo, hi) => { const r = []; for (let v = a; v <= b; v += f) r.push(v); for (let v = r[r.length - 1], s = f; v < hi;) { s = Math.min(150, s * 1.22); v = Math.min(hi, v + s); r.push(v); } for (let v = a, s = f; v > lo;) { s = Math.min(150, s * 1.22); v = Math.max(lo, v - s); r.unshift(v); } return r; };
      const X = axis(-1650, 1500, -4180, 4580), Y = axis(-1450, 1650, -4540, 4280), w = X.length, p = [], c = [], D = [], ix = [];
      for (const y of Y) for (const x of X) { const d = S(x, y), v = mar(x, y) && d > 0; D.push(d); p.push(x, H(x, y, d), -y); c.push(1 - st(7, 24, d), v ? 0 : 1, 1); }
      for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + 1, q = a + w, r = q + 1, hi = Math.max(D[a], D[b], D[q], D[r]); if (hi < -12) continue; ix.push(a, b, q, b, r, q); if (hi > 0 && Math.min(D[a], D[b], D[q], D[r]) < 0 && Math.abs(X[i]) < 1600 && Math.abs(Y[j]) < 1600) shorePts.push([X[i], Y[j]]); }
      G.add(flat(p, c, ix, soil));
    }
    // marina: rıhtım duvarı ve üstündeki yürüyüş yolu
    const stone = mat(.34);
    for (const q of K.quay) {
      const p = [], c = [], ix = [], A = lin('#b9ad95'), B = lin('#d8ccb2');
      for (let i = 1; i < q.length; i++) { const [x0, y0] = q[i - 1], [x1, y1] = q[i], l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * 13, ny = (x1 - x0) / l * 13, o = p.length / 3; for (const [x, y, z, k] of [[x0, y0, -2, A], [x1, y1, -2, A], [x0, y0, 2.1, A], [x1, y1, 2.1, A], [x0, y0, 2.1, B], [x1, y1, 2.1, B], [x0 + nx, y0 + ny, 2.1, B], [x1 + nx, y1 + ny, 2.1, B]]) { p.push(x, z, -y); c.push(k.r, k.g, k.b); } ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3, o + 4, o + 6, o + 5, o + 5, o + 6, o + 7); }
      const m = flat(p, c, ix, stone); G.add(m);
    }
    const deck = [], boats = { motor: [], sail: [] }, taken = [], free = (x, y, nx, ny, L, b) => { const s = []; for (let t = 2; t <= L + 2; t += 4) { const u = x + nx * t, v = y + ny * t; if (S(u, v) > -3) return false; s.push([u, v, b / 2 + .4]); } for (const a of s) for (const k of taken) if (Math.hypot(a[0] - k[0], a[1] - k[1]) < a[2] + k[2]) return false; taken.push(...s); return true; };
    // kıçtan kara bağlı yatlar
    const moor = (x0, y0, x1, y1, lo, hi, sides, off) => { const l = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l, uy = (y1 - y0) / l; for (const s of sides) for (let t = 4; t < l - 3;) { const L = R(lo, hi), b = L * .27, nx = -uy * s, ny = ux * s; t += b / 2; if (rnd() < .93 && t < l - 2) { const x = x0 + ux * t + nx * off, y = y0 + uy * t + ny * off; if (free(x, y, nx, ny, L, b) && rnd() < (dens < 1 ? .72 : 1)) { const m = L > 20 || rnd() < .45; boats[m ? 'motor' : 'sail'].push({ x: x + nx * L / 2, y: 0, z: -(y + ny * L / 2), r: Math.atan2(ny, nx), w: L, h: L * R(.9, 1.1), c: rnd() < .12 ? lin('#7f95ad') : col('#ffffff', '#eef1f2') }); } } t += b / 2 + .9; } };
    const inner = K.piers.filter(s => mar((s[0] + s[2]) / 2, (s[1] + s[3]) / 2)), len = s => Math.hypot(s[2] - s[0], s[3] - s[1]), outer = s => (s[1] + s[3]) / 2 > -470 && len(s) > 60;
    for (const s of K.piers) { const l = len(s), m = inner.includes(s), w = m ? outer(s) ? 7 : 3.4 : 2.6; deck.push({ x: (s[0] + s[2]) / 2, y: m ? .55 : .8, z: -(s[1] + s[3]) / 2, r: Math.atan2(s[3] - s[1], s[2] - s[0]), w: l + 1, h: m ? .9 : .5, d: w, c: lin(m ? '#d9d3c4' : '#a98a63') }); }
    for (const s of inner.filter(outer)) moor(...s, 32, 58, [1, -1], 4);
    for (const s of inner.filter(s => !outer(s) && len(s) > 14).sort((a, b) => len(b) - len(a))) moor(...s, 11, 19, [1, -1], 2.4);
    for (const q of K.quay) for (let i = 1; i < q.length; i++) if (mar((q[i][0] + q[i - 1][0]) / 2, (q[i][1] + q[i - 1][1]) / 2) && Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]) > 12) moor(...q[i - 1], ...q[i], 22, 40, [-1], 1.5);
    // demirdeki birkaç yat, parkurun dışında
    for (const [x, y, L] of [[620, -260, 24], [700, -120, 14], [760, 60, 12], [-620, -420, 46], [-760, -180, 28], [640, 330, 13], [-560, 900, 15], [560, 900, 14], [720, 480, 18]]) boats[L > 20 ? 'motor' : 'sail'].push({ x, y: 0, z: -y, r: Math.PI / 2 + R(-.25, .25), w: L, h: L, c: lin('#ffffff') });
    // alışveriş binası: altta cam, üstte traverten, dik kanatlar
    {
      const sh = new T.Shape(K.avm.map(p => new T.Vector2(p[0], p[1]))), ex = (y, h) => { const g = new T.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; }, L = [[ex(1.5, 4.7), '#5e7078'], [ex(6.2, 4.6), '#ddd0b4']];
      for (let i = 1; i < K.avm.length; i++) { const [x0, y0] = K.avm[i - 1], [x1, y1] = K.avm[i], l = Math.hypot(x1 - x0, y1 - y0); for (let t = 0; t < l; t += 6) { const g = new T.BoxGeometry(1, 9.4, 1.6); g.rotateY(Math.atan2(y1 - y0, x1 - x0)); L.push([at(g, x0 + (x1 - x0) * t / l, 6.2, -(y0 + (y1 - y0) * t / l)), '#efe5cd']); } }
      const tx = -62, ty = -440; L.push(bx(5, 17, 5, tx, 9, -ty, '#efe9da'), bx(8, 3.4, 8, tx, 19, -ty, '#3b4b55'), bx(9, .8, 9, tx, 21, -ty, '#efe9da'), bx(.3, 7, .3, tx, 25, -ty, '#c9d0d4'));      // liman kulesi
      G.add(new T.Mesh(merge(L), mat(.42)));
    }
    // evler: haritadaki binalar yerinde, kalanı mahallelere dağıtılır
    const house = [], far = [], pav = [], cyp = [], bush = [], pines = [], rock = [], palm = [], cell = new Set(), key = (x, y) => Math.floor(x / 17) + ',' + Math.floor(y / 17), club = K.club, clear = (x, y) => Math.hypot(x - club[0], y - club[1]) > 75;
    const put = (x, y, w) => { cell.add(key(x, y)); const d = S(x, y), a = Math.atan2(x, y); (d < 160 ? house : far).push({ x, y: H(x, y, d) - 1, z: -y, r: -a + R(-.3, .3), w, h: R(9, 13), d: w * R(.8, 1), c: col('#fffdf8', '#f6ead4') }); };
    for (const [x, y] of K.bld) { const d = S(x, y); if (inP(K.avm, x, y) || d < 5) continue; if (mar(x, y) || (x < 0 && x > -170 && y < -380 && y > -1000)) pav.push({ x, y: 1.7, z: -y, r: R(-.05, .05) + .9, w: R(15, 21), h: R(6, 8), d: R(11, 14), c: lin('#ffffff') }); else put(x, y, R(12, 19)); }
    const tw = K.town.reduce((s, t) => s + t[3], 0);
    for (let i = 0, t = 0; i < 2300 * (dens < 1 ? .36 : 1) && t < 14000; t++) {
      let q = rnd() * tw, k = 0; while (q > K.town[k][3]) q -= K.town[k++][3]; const T0 = K.town[k], x = T0[0] + gauss() * T0[2], y = T0[1] + gauss() * T0[2], d = S(x, y); if (d < 22 || cell.has(key(x, y)) || mar(x, y) || !clear(x, y)) continue; const e = K.demAt(x, y); if (e > 175 || Math.abs(K.demAt(x + 20, y) - e) + Math.abs(K.demAt(x, y + 20) - e) > 13) continue;
      put(x, y, R(11, 18)); i++; if (rnd() < .28) cyp.push({ x: x + R(-14, 14), y: H(x, y, d) - .8, z: -y + R(8, 14), r: 0, w: R(6, 9), h: R(10, 16), c: col('#2f4a2c', '#46602f') }); if (rnd() < .4) bush.push({ x: x + R(-12, 12), y: H(x, y, d), z: -y + R(6, 12), r: rnd() * 6, w: R(4, 7), h: R(3, 5), c: lin(rnd() < .4 ? '#c2347e' : '#5f7d3a') });
    }
    // bitki örtüsü: koya yakın yamaçlarda sık
    const scatter = (n, f) => { for (let i = 0, t = 0; i < n && t < n * 6; t++) { const r = 700 + 2300 * Math.pow(rnd(), 1.3), a = R(0, 6.283), x = Math.sin(a) * r, y = Math.cos(a) * r; if (x > 4500 || y < -4400) continue; const d = S(x, y); if (d < 16 || mar(x, y) || cell.has(key(x, y)) || !clear(x, y)) continue; const e = K.demAt(x, y), k = (Math.abs(K.demAt(x + 25, y) - e) + Math.abs(K.demAt(x, y + 25) - e)) / 25; if (f(x, y, H(x, y, d), k, n2(x / 110 + 3, y / 110))) i++; } };
    scatter(3600 * dens, (x, y, h, k, n) => n > .52 && pines.push({ x, y: h - .5, z: -y, r: rnd() * 6, w: R(6, 11), h: R(7, 13), c: col('#45653a', '#74874a') }));
    scatter(8500 * dens, (x, y, h, k, n) => rnd() < .35 + n * .6 && bush.push({ x, y: h - .4, z: -y, r: rnd() * 6, w: R(3, 7), h: R(2, 5), c: col('#66733f', rnd() < .3 ? '#a39a63' : '#55703c') }));
    scatter(500 * dens, (x, y, h, k) => k > .25 && rock.push({ x, y: h, z: -y, r: rnd() * 6, w: R(4, 9), h: R(3, 7), c: col('#a79d88', '#837a68') }));
    for (const [x0, y0] of shorePts) { if (mar(x0, y0)) continue; const town = x0 > 380 && y0 < 520 && y0 > -900, x = x0 + R(0, 15), y = y0 + R(0, 15), d = S(x, y); if (!clear(x, y)) continue; if (town ? rnd() < .3 : false) { const g = (S(x + 5, y) - S(x - 5, y)) / 10, h = (S(x, y + 5) - S(x, y - 5)) / 10, u = x + g * (16 - d), v = y + h * (16 - d); palm.push({ x: u, y: H(u, v) - .2, z: -v, r: rnd() * 6, w: R(8, 11), h: R(8, 12), c: lin('#ffffff') }); } else if (!town && Math.abs(d) < 9 && n2(x / 120, y / 120) > .42) for (let i = 0; i < 2; i++) rock.push({ x: x + R(-5, 5), y: R(-.6, .5), z: -y + R(-5, 5), r: rnd() * 6, w: R(3, 8), h: R(2, 5), c: col('#a2967f', '#776d5f') }); }
    for (const q of K.quay) for (let i = 1; i < q.length; i++) { const [x0, y0] = q[i - 1], [x1, y1] = q[i], l = Math.hypot(x1 - x0, y1 - y0) || 1; for (let t = rnd() * 12; t < l; t += 13) palm.push({ x: x0 + (x1 - x0) * t / l - (y1 - y0) / l * 9, y: 2, z: -(y0 + (y1 - y0) * t / l + (x1 - x0) / l * 9), r: rnd() * 6, w: R(8, 11), h: R(8, 12), c: lin('#ffffff') }); }
    // yelken kulübü: denize sıfır, güneye bakar
    const ding = [];
    {
      const [cx, cy] = club, gx = (S(cx + 12, cy) - S(cx - 12, cy)) / 24, gy = (S(cx, cy + 12) - S(cx, cy - 12)) / 24, gl = Math.hypot(gx, gy) || 1, ix = gx / gl, iy = gy / gl, d0 = S(cx, cy), Q = new T.Group(), B = '#1f5fa8', Wd = '#b98f5e', L = [];
      const bxx = cx + ix * (30 - d0), byy = cy + iy * (30 - d0), base = Math.max(2, H(bxx, byy)), local = (u, v) => [bxx + iy * u - ix * v, byy - ix * u - iy * v];                    // u: kıyı boyunca, v: denize doğru
      Q.position.set(bxx, base, -byy); Q.rotation.y = Math.atan2(-ix, iy);
      L.push(bx(46, 5, 34, 0, -2.4, 3, '#cdbf9f'), bx(30, 4.6, 9, 0, 2.4, -5, '#fbfaf5'), bx(31.4, .7, 10.4, 0, 5, -5, B), bx(24, 2.6, .3, -1, 1.7, -.4, '#40545f'), bx(12, 3.4, 7, 8, 7, -5.5, '#fbfaf5'), bx(13, .5, 8, 8, 8.9, -5.5, B), bx(10, 1.8, .3, 8, 7.2, -1.9, '#40545f'), bx(34, .4, 11, 0, .3, 5.4, Wd));
      for (let i = 0; i < 6; i++) L.push(bx(.35, 3.6, .35, -15 + i * 6, 2, 10, '#f4f1e6')); for (let i = 0; i < 12; i++) L.push(bx(.3, .25, 11, -15.5 + i * 2.8, 3.9, 5, Wd)); for (const x of [-20, -16.5, 20]) L.push(bx(.28, 15, .28, x, 7.5, 9, '#e9edef'));
      Q.add(new T.Mesh(merge(L), mat(.46)));
      const pic = (w, h, x, y, z, c) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map: c, emissive: 0x555555, emissiveMap: c, side: T.DoubleSide })); m.position.set(x, y, z); Q.add(m); };
      pic(27, 2.7, 0, 6.9, .3, cvs(1024, 102, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); c.fillStyle = '#17508f'; c.font = `700 78px ${FONT}`; c.textAlign = 'center'; c.fillText('YALIKAVAK YELKEN KULÜBÜ', w / 2, 80, w - 30); }));
      pic(6, 4, 23.2, 12.8, 9, cvs(192, 128, (c, w, h) => { c.fillStyle = '#e30a17'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 64, 32, 0, 7); c.fill(); c.fillStyle = '#e30a17'; c.beginPath(); c.arc(72, 64, 25.6, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 5; i++) { const a = Math.PI + i * Math.PI * .8; c.lineTo(108 + 16 * Math.cos(a), 64 + 16 * Math.sin(a)); } c.fill(); }));
      pic(4.5, 3, -14.1, 13.3, 9, cvs(96, 64, c => { c.fillStyle = '#17508f'; c.fillRect(0, 0, 96, 64); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(50, 8); c.lineTo(50, 48); c.lineTo(22, 48); c.moveTo(55, 16); c.lineTo(55, 48); c.lineTo(74, 48); c.fill(); }));
      G.add(Q);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 17; i++) { const u = -42 + i * 5.2, [x, y] = local(u, 16 + r * 6.5), d = S(x, y); if (d < 4) continue; const o = i % 3 === 0; ding.push({ x, y: H(x, y, d) + .25, z: -y, r: Math.atan2(iy, ix) + R(-.12, .12) + Math.PI / 2, w: o ? 3.2 : 4.4, h: o ? 3 : 4.6, c: lin('#ffffff') }); }
      for (const [x, y] of [[-46, -30], [-22, -52], [8, -38], [34, -58], [60, -34]].map(q => [cx + q[0], cy + q[1]])) if (S(x, y) < -8) ding.push({ x, y: 0, z: -y, r: R(0, 6), w: 3.2, h: 3.2, c: lin('#ffffff') });   // kulüp önünde optimist dersi
    }
    { const [x, y] = K.mosque, h = H(x, y), L = [bx(18, 9, 18, x, h + 4, -y, '#f3eee0'), [at(new T.SphereGeometry(8, 16, 6, 0, 6.3, 0, 1.57), x, h + 8.5, -y), '#9fb0b4'], [at(new T.CylinderGeometry(1.1, 1.3, 30, 10), x + 12, h + 14, -y), '#f7f3e8'], [at(new T.CylinderGeometry(2, 1.5, 1.4, 10), x + 12, h + 23, -y), '#efe8d6'], [at(new T.ConeGeometry(1.4, 6, 10), x + 12, h + 32, -y), '#6f8088']]; G.add(new T.Mesh(merge(L), mat(.42))); }
    // Geriş sırtındaki rüzgar türbinleri; kanatlar döner
    { const w = mat(.5), tower = merge([[at(new T.CylinderGeometry(1.3, 2.4, 78, 10, 1), 0, 38, 0), '#f4f6f7'], bx(4, 4, 11, 0, 79, 0, '#f4f6f7')]), rot = merge([0, 1, 2].map(i => { const g = new T.BoxGeometry(2.4, 44, .6); g.translate(0, 23, 0); g.rotateZ(i * 2.0944); return [g, '#f8fafb']; })); K.wt.forEach(([x, y], i) => { const t = new T.Mesh(tower, w), r = new T.Mesh(rot, w), h = H(x, y); t.position.set(x, h, -y); r.position.set(x, h + 79, -y - 6.5); r.onBeforeRender = () => { r.rotation.z = performance.now() * .0011 + i * 1.3; }; G.add(t, r); }); }
    plant(G, 'mill', K.mill.map(([x, y], i) => ({ x, y: H(x, y) - 1, z: -y, r: i ? 0 : -Math.PI / 2, w: 15, h: 15, c: lin('#fffdf6') })));
    plant(G, 'deck', deck); plant(G, 'motor', boats.motor); plant(G, 'sail', boats.sail); plant(G, 'dinghy', ding); plant(G, 'pav', pav); plant(G, 'palm', palm); plant(G, 'house', house); plant(G, 'house', far, true); plant(G, 'cypress', cyp); plant(G, 'bush', bush); plant(G, 'pine', pines); plant(G, 'rock', rock);
    G.count = { yat: boats.motor.length + boats.sail.length, ev: house.length + far.length, cam: pines.length, maki: bush.length, palmiye: palm.length, kaya: rock.length, kulupTeknesi: ding.length }; return G;
  }

  function build(P, dens) {
    if (P.real) return buildReal(P, P.real, dens);
    const G = new T.Group(), seed = P.h * 1.7, lim = Math.min(Math.PI, P.open + .12); let sd = Math.round(P.h * 97 + P.houses); const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, R = (a, b) => a + (b - a) * rnd();
    const shore = a => 1230 + 260 * n1(a * 3.1 + seed * 3) + 60 * n1(a * 13 + seed) + 16 * n1(a * 57 + seed);
    const ridge = a => (.35 + .75 * n1(a * 2.2 + seed) + .35 * n1(a * 6.1 + seed * 2)) * clamp((P.open - Math.abs(a)) * 2.6, -.2, 1);
    const H = (x, z, s, a) => {
      const e = ridge(a), k = Math.max(0, e), q = Math.pow(Math.max(0, s), .9), f = 1 - Math.abs(2 * n2(x / 270 + seed, z / 270) - 1), g = 1 - Math.abs(2 * n2(x / 105, z / 105 + seed) - 1);
      return -4 + 6 * st(0, .022, s) + P.h * (e * q * .8 + Math.sqrt(k) * Math.pow(Math.max(0, s), .7) * (f * f * .34 + g * .13 - .1)) - (e < 0 ? 12 : 0);
    };
    const pt = (a, s) => { const r = shore(a) + s * DEPTH, x = Math.sin(a) * r, z = -Math.cos(a) * r; return [x, H(x, z, s, a), z]; };
    const soil = ground(P);
    // arazi
    {
      const N = Math.round(lim * (dens < 1 ? 120 : 210)), M = dens < 1 ? 26 : 40, p = [], ix = [];
      for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) p.push(...pt((i / N * 2 - 1) * lim, Math.pow(j / M, 1.4)));
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(p.length).fill(1), 3)); g.setIndex(ix); g.computeVertexNormals(); G.add(new T.Mesh(g, soil));
    }
    // arkada puslu ikinci sıradağ
    {
      const N = 220, far = lin(P.land[0]).lerp(lin(P.land[2]), .5).multiplyScalar(.8).toArray(), p = [], ix = [], w = P.open * .86; for (let i = 0; i <= N; i++) { const a = (i / N * 2 - 1) * w, e = clamp((w - Math.abs(a)) * 3, 0, 1), h = P.h * e * (.75 + 1.1 * n1(a * 3.3 + seed * 5) + .3 * n1(a * 11 + seed) + .08 * n1(a * 41)); for (const [r, y] of [[2500, -5], [2950, h]]) p.push(Math.sin(a) * r, y, -Math.cos(a) * r); }
      for (let i = 0; i < N; i++) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(p.map((_, q) => far[q % 3]), 3)); g.setIndex(ix); g.computeVertexNormals(); G.add(new T.Mesh(g, mat(.2)));
    }
    const pines = [], bush = [], cyp = [], rock = [], house = [], col = (a, b) => lin(a).lerp(lin(b), rnd());
    // evler: koylarda kümelenir, denize bakar, yamaca basamak basamak çıkar
    const cell = new Set(), key = (x, z) => Math.floor(x / 17) + ',' + Math.floor(z / 17), near = (x, z) => cell.has(key(x, z));
    for (let i = 0, t = 0; i < P.houses * 2.6 * (.45 + .55 * dens) && t < 9000; t++) {
      const cl = Math.floor(rnd() * 5) - 2, a = cl * .34 + (rnd() + rnd() - 1) * .3; if (Math.abs(a) > P.open - .3) continue; const s = .024 + .26 * Math.pow(rnd(), 1.7), p = pt(a, s); if (p[1] < 3 || near(p[0], p[2])) continue;
      cell.add(key(p[0], p[2])); const w = R(13, 23); house.push({ x: p[0], y: p[1] - 1, z: p[2], r: -a + R(-.3, .3), w, h: R(12, 17), d: w * R(.8, 1), c: col('#fffdf8', '#f6ead4') }); i++;
      if (rnd() < .32) { const q = R(0, 7), r = w * .8, x = p[0] + Math.sin(q) * r, z = p[2] + Math.cos(q) * r; cyp.push({ x, y: p[1] - 1, z, r: q, w: R(9, 13), h: R(14, 22), c: col('#2f4a2c', '#46602f') }); }
      if (rnd() < .3) bush.push({ x: p[0] - Math.sin(a) * w * .6, y: p[1], z: p[2] + Math.cos(a) * w * .6, r: rnd() * 6, w: R(4, 7), h: R(4, 6), c: lin(rnd() < .55 ? '#c2347e' : '#5f7d3a') });   // begonvil
    }
    // bitki ve kaya: eğim ve gürültüye göre serpilir
    const scatter = (n, f) => { for (let i = 0, t = 0; i < n && t < n * 5; t++) { const a = R(-P.open, P.open), s = Math.pow(rnd(), 1.25), p = pt(a, s); if (p[1] < 3.5 || near(p[0], p[2])) continue; const q = pt(a, s + .012), k = Math.abs(q[1] - p[1]) / 10.8; if (f(p, k, s, n2(p[0] / 95 + seed, p[2] / 95))) i++; } };
    const leaf = P.green > .8 ? ['#3f6b34', '#6d8f45'] : ['#4d6a38', '#7c8a4c'];
    scatter(5200 * P.green * dens, (p, k, s, n) => n > .74 - P.green * .36 && k < .75 && pines.push({ x: p[0], y: p[1] - .6, z: p[2], r: rnd() * 6, w: R(9, 15), h: R(10, 17), c: col(...leaf) }));
    scatter(8000 * dens, (p, k, s, n) => rnd() < .35 + n * .6 && k < 1 && bush.push({ x: p[0], y: p[1] - .4, z: p[2], r: rnd() * 6, w: R(4, 9), h: R(3, 6), c: col('#6a7743', rnd() < .3 ? '#a39a63' : '#55703c') }));
    scatter(700 * dens, (p, k) => k > .3 && rock.push({ x: p[0], y: p[1], z: p[2], r: rnd() * 6, w: R(5, 13), h: R(5, 12), c: col('#a79d88', '#837a68') }));
    for (let i = 0; i < 900 * dens; i++) { const a = R(-P.open + .05, P.open - .05), p = pt(a, R(.002, .02)); if (n1(a * 19 + seed) > .42) rock.push({ x: p[0], y: Math.max(-.5, p[1] - .5), z: p[2], r: rnd() * 6, w: R(4, 12), h: R(3, 8), c: col('#9a8f7a', '#6f675a') }); }   // kayalık kıyı

    if (P.mark === 'castle') {                                 // Bodrum Kalesi: tek geometri
      const S = '#cdb98f', D = '#bfa97c', L = [], rk = new T.CylinderGeometry(118, 168, 36, 26, 4), p = rk.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = .86 + .3 * n2(x / 30 + 9, z / 30 + p.getY(i) / 14); p.setXYZ(i, x * k, p.getY(i) + (n2(x / 18, z / 18) - .5) * 8, z * k * .6); } rk.computeVertexNormals(); L.push([at(rk, 0, 9, 0), '#9c9070']);
      const teeth = (w, d, x, y, z, n) => { for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const q = (i + .25) / n - .5 + .25 / n; L.push(bx(w / n * .55, 6, 4, x + q * w, y + 3, z + e * (d / 2 - 2), D)); } };
      L.push(bx(210, 38, 92, 0, 40, 0, S), bx(122, 28, 62, 10, 70, 0, S)); teeth(210, 92, 0, 59, 0, 17); teeth(122, 62, 10, 84, 0, 10);
      for (const [x, w, h] of [[-92, 34, 84], [-30, 30, 112], [38, 38, 124], [98, 30, 80]]) { L.push(bx(w, h, w, x, 24 + h / 2, 8, S), bx(w * 1.1, 4, w * 1.1, x, 23 + h, 8, D)); teeth(w * 1.1, w * 1.1, x, 25 + h, 8, 4); for (const y of [.45, .72]) L.push(bx(3, 9, 1, x, 24 + h * y, 8.5 + w / 2, '#4a4030')); }
      L.push(bx(1.4, 28, 1.4, 38, 164, 8, '#e6e2d8'), bx(20, 12, 1, 48.7, 172, 8, '#d8202a'));
      const g = merge(L), k = new T.Mesh(g, mat(.4)); k.position.set(110, 0, -1090); k.scale.setScalar(.8); G.add(k);
      for (let i = 0; i < 46; i++) { const q = R(0, 6.28), r = R(104, 120); bush.push({ x: 110 + Math.cos(q) * r, y: R(4, 17), z: -1090 + Math.sin(q) * r * .62, r: q, w: R(6, 12), h: R(5, 9), c: col('#4c6636', '#6f8044') }); }
    }
    if (P.mark === 'mills') { const L = []; for (let i = 0; i < 6; i++) { const a = -.32 + i * .085, p = pt(a, .1); L.push({ x: p[0], y: p[1] - 1, z: p[2], r: -a, w: 38, h: 42, c: lin('#fffdf6') }); } plant(G, 'mill', L); }
    if (P.mark === 'isles') for (const [x0, z0, r0, h] of [[-700, -760, 190, 80], [-1050, -300, 240, 110], [620, -900, 130, 50], [-330, -1100, 90, 34]]) {
      const Y = (x, z) => { const q = Math.atan2(z - z0, x - x0), d = Math.hypot(x - x0, z - z0) / (r0 * (.78 + .34 * n1(q * 1.6 + 7 + h) * Math.min(1, Math.abs(Math.PI - Math.abs(q)) * 2) + .1 * n2(x / 25, z / 25))); return d > 1 ? -4 : h * Math.pow(1 - d * d, .8) * (.62 + .6 * n2(x / 60 + h, z / 60)) - 1; };
      const A = 56, M = 18, p = [], ix = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= A; i++) { const q = i / A * Math.PI * 2, r = j / M * r0 * 1.25, x = x0 + Math.cos(q) * r, z = z0 + Math.sin(q) * r; p.push(x, Y(x, z), z); }
      for (let j = 0; j < M; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(p.length).fill(1), 3)); g.setIndex(ix); g.computeVertexNormals(); G.add(new T.Mesh(g, soil));
      for (let i = 0; i < r0 * 3.2 * dens; i++) { const q = R(0, 6.28), r = r0 * Math.sqrt(rnd()), x = x0 + Math.cos(q) * r, z = z0 + Math.sin(q) * r, y = Y(x, z); if (y < 4) { if (y > -3 && rnd() < .5) rock.push({ x, y: Math.max(y, -.5), z, r: q, w: R(4, 10), h: R(4, 8), c: col('#9a8f7a', '#6f675a') }); continue; } bush.push({ x, y: y - .4, z, r: q, w: R(4, 9), h: R(3, 6), c: col('#66733f', '#8a8a55') }); }
    }
    plant(G, 'pine', pines); plant(G, 'bush', bush); plant(G, 'cypress', cyp); plant(G, 'rock', rock); plant(G, 'house', house);
    G.count = { cam: pines.length, maki: bush.length, servi: cyp.length, kaya: rock.length, ev: house.length }; return G;
  }

  // Aynı koyda yeniden yarışınca kıyı baştan kurulmaz.
  let last = null, lastP = null;
  Yelken.makeLand = P => {
    if (lastP === P) return last;
    if (last) last.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) o.geometry.dispose(); });
    lastP = P; return last = build(P, matchMedia('(pointer: coarse)').matches ? .45 : 1);
  };
})();
