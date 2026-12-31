// 3D sahne: deniz, tekneler, şamandıralar, kıyı. Sim'i okur, hiçbir kuralı değiştirmez.
// Three ekseni: X = sim x, Z = -sim y.
(function () {
  if (!window.THREE) return;
  const T = THREE, { clamp, RAD } = Yelken, { S, U, wave, makeSky, makeWater, Buoyancy, Spray } = Yelken.Sea, { boatKit, makeBoat, hull, person, cvs, lin, M, merge, mats, FONT } = Yelken.Boat;
  const V3 = (x, y, z) => new T.Vector3(x, y, z);

  const PLACES = {
    bodrum: { sky: '#2f86c9', hor: '#cfe6ee', sun: [-.55, .5, -.65], sunC: '#fff3d6', deep: '#07506f', shal: '#1c93a8', land: ['#8d8a5c', '#b7a678', '#6f7a4d'], h: 230, open: 1.9, houses: 420, green: .5, mark: 'castle' },
    yalikavak: { sky: '#3a8fd0', hor: '#d9e8e6', sun: [-.62, .46, .42], sunC: '#fff0cc', deep: '#0a4b74', shal: '#2a9bb0', land: ['#9a8f63', '#c0ab7e', '#7a7f52'], h: 290, open: 2.2, houses: 260, green: .35, mark: 'mills', real: window.YelkenKoy && YelkenKoy.yalikavak, fog: .00021 },
    bitez: { sky: '#3f9bd6', hor: '#dcefeb', sun: [-.3, .7, -.5], sunC: '#fffbe8', deep: '#0a5f78', shal: '#35b0b0', land: ['#6f8450', '#a9a872', '#55703f'], h: 190, open: 1.5, houses: 300, green: 1, mark: 'none' },
    turgutreis: { sky: '#4a78b0', hor: '#ffd3a1', sun: [-.72, .2, -.6], sunC: '#ffd08a', deep: '#0d4562', shal: '#3a8796', land: ['#7d6f5c', '#a88a6a', '#5e5f4e'], h: 210, open: 2.5, houses: 220, green: .42, mark: 'isles' }
  };

  // ---- şamandıra, komite ----
  function buoy(col, txt, big) {
    const g = new T.Group(), r = big ? .95 : .5, h = big ? 2.1 : 1.3;
    const t = cvs(512, 256, (c, w, H) => { c.fillStyle = col; c.fillRect(0, 0, w, H); c.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 8; i++) c.fillRect(i * w / 8, 0, 3, H); c.fillRect(0, H * .12, w, 4); c.fillRect(0, H * .86, w, 4); c.fillStyle = '#fff'; c.font = `700 140px ${FONT}`; c.textAlign = 'center'; for (const x of [.25, .75]) c.fillText(txt, w * x, H * .68); });
    const b = new T.Mesh(new T.CylinderGeometry(r * .93, r, h, 28, 6), new T.MeshStandardMaterial({ map: t, roughness: .42 })); { const p = b.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .05 * Math.cos(p.getY(i) / h * Math.PI); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } b.geometry.computeVertexNormals(); }
    b.position.y = h / 2 - .2; b.castShadow = true; g.add(b);
    const c = new T.Mesh(new T.SphereGeometry(r * .92, 24, 8, 0, 7, 0, 1.57), M(col, { roughness: .42 })); c.scale.y = .28; c.position.y = h - .22; g.add(c); g.r = r; return g;
  }
  const FLAG = {
    rc: c => { c.fillStyle = '#ff6a13'; c.fillRect(0, 0, 96, 64); },
    P: c => { c.fillStyle = '#0a3fa8'; c.fillRect(0, 0, 96, 64); c.fillStyle = '#fff'; c.fillRect(30, 20, 36, 24); },
    X: c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 96, 64); c.fillStyle = '#0a3fa8'; c.fillRect(38, 0, 20, 64); c.fillRect(0, 23, 96, 18); }
  };
  Object.assign(FLAG, {
    I: c => { c.fillStyle = '#ffd21f'; c.fillRect(0, 0, 96, 64); c.fillStyle = '#0b0f12'; c.beginPath(); c.arc(48, 32, 17, 0, 7); c.fill(); },
    U: c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 96, 64); c.fillStyle = '#d3141f'; c.fillRect(0, 0, 48, 32); c.fillRect(48, 32, 48, 32); },
    B: c => { c.fillStyle = '#0b0f12'; c.fillRect(0, 0, 96, 64); }
  });
  function flag(draw, w) { const g = new T.PlaneGeometry(w, w * .66, 8, 1); g.translate(w / 2, 0, 0); const m = new T.Mesh(g, new T.MeshStandardMaterial({ map: cvs(96, 64, draw), side: T.DoubleSide, roughness: .8 })); m.wavy = g.attributes.position.array.slice(); return m; }
  function committee(cls, prep) {
    const g = new T.Group(), h = hull(9, 2.9, 1.05, 0, .9), add = (ge, m) => { const o = new T.Mesh(ge, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    add(h.H, [mats.gel('#123a5a'), mats.white]); add(merge([...h.D, ...h.F]), mats.white);
    const box = (w, hh, d, x, y, z, m) => { const b = add(new T.BoxGeometry(w, hh, d), m); b.position.set(x, y, z); return b; };
    box(2, 1.25, 2.7, 0, 1.75, -.9, mats.white); box(2.04, .5, 2.3, 0, 2.0, -.9, M('#0c1318', { roughness: .08, metalness: .2 })); box(2.3, .1, 3.7, 0, 2.45, -.5, mats.white);
    const pole = (x, z, hh) => add(new T.CylinderGeometry(.035, .045, hh, 8), mats.alu).position.set(x, 2.4 + hh / 2, z);
    pole(-.8, .6, 4.2); pole(.8, .6, 3.2);
    for (const [x, z, s, c] of [[-.75, 2.4, 1, '#ff6a13'], [.8, 1.7, -1, '#f4f6f7']]) { const p = add(person(c, '#f4f6f7'), mats.skinned); p.position.set(x, 1.2, z); p.scale.x = s; }
    const f = { rc: flag(FLAG.rc, 1.5), cls: flag(c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 96, 64); c.fillStyle = '#c9240f'; c.font = `700 40px ${FONT}`; c.textAlign = 'center'; c.fillText(cls, 48, 46, 88); }, 1.7), P: flag(FLAG[prep] || FLAG.P, 1.5), X: flag(FLAG.X, 1.9) };
    f.rc.position.set(-.8, 6.1, .6); f.cls.position.set(.8, 5.1, .6); f.P.position.set(.8, 3.85, .6); f.X.position.set(-.8, 4.7, .6);
    for (const k in f) { f[k].rotation.y = -Math.PI / 2; g.add(f[k]); }
    g.flags = f; g.rotation.order = 'YXZ'; g.float = new Buoyancy(9, 2.9, .5); return g;
  }

  const CALM = matchMedia('(prefers-reduced-motion: reduce)');
  const LINK = { early: [1, .13, .08], now: [1, .8, 0], late: [.08, .92, .42], none: [1, 1, 1] };
  // layline perdesi: alçak kameradan da görünsün diye su üstünde yarı saydam şerit
  function curtain(c) {
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { a: { value: new T.Vector2() }, b: { value: new T.Vector2() }, t: { value: 0 }, col: { value: V3(...c) } },
      vertexShader: 'uniform vec2 a,b;varying vec2 q;varying float d;void main(){float L=distance(a,b);q=vec2(position.x*L,position.y);vec2 p=mix(a,b,position.x);vec4 e=viewMatrix*vec4(p.x,position.y*1.7-.3,p.y,1.);d=-e.z;gl_Position=projectionMatrix*e;}',
      fragmentShader: 'precision highp float;uniform vec3 col;uniform float t;varying vec2 q;varying float d;void main(){float f=fract(q.x/9.+t*.35),k=smoothstep(.0,.12,f)*smoothstep(.62,.5,f);float a=(1.-q.y)*(.3+.5*k)*smoothstep(2.,9.,d);gl_FragColor=vec4(col,a);}' });
    const g = new T.PlaneGeometry(1, 1); g.translate(.5, .5, 0); const o = new T.Mesh(g, m); o.frustumCulled = false; o.layers.set(1); o.renderOrder = 2; return o;
  }
  class View {
    constructor(canvas) {
      const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.02;
      const gl2 = r.capabilities.isWebGL2; this.rt = new T.WebGLRenderTarget(16, 16, { generateMipmaps: gl2, minFilter: gl2 ? T.LinearMipmapLinearFilter : T.LinearFilter }); this.rt.texture.encoding = T.sRGBEncoding; const touch = matchMedia('(pointer: coarse)').matches; this.rs = touch ? .33 : .5; if (touch) this.maxPR = 1.5;
      this.cam = new T.PerspectiveCamera(55, 1, .3, 9000); this.cam.layers.enable(1); this.vc = new T.PerspectiveCamera();      // katman 1: yansımaya girmeyenler
      this.yaw = 0; this.ox = 0; this.oy = 0; this.zoom = 1; this.mode = 0; this.look = V3(); this.link = null; this.clean = false; this.size();
      addEventListener('resize', () => this.size());
    }
    size() {
      const w = innerWidth, h = innerHeight, r = this.r; r.setPixelRatio(Math.min(devicePixelRatio || 1, this.maxPR || 1.75)); r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = (this.fov = w < h ? 68 : 54) + (this.wide || 0); if (this.shift && w > 900) this.cam.setViewOffset(w, h, -this.shift / 2, 0, w, h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix();
      const b = r.getDrawingBufferSize(new T.Vector2()); this.buf = b; if (this.rs) this.rt.setSize(Math.max(2, Math.round(b.x * this.rs)), Math.max(2, Math.round(b.y * this.rs)));
    }
    load(sim) {
      if (this.s) { this.s.remove(this.land); this.boats.forEach(b => b.dispose()); this.s.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.env.dispose(); }
      const c = sim.cfg, P = this.P = PLACES[c.place] || PLACES.bodrum, s = this.s = new T.Scene();
      this.sim = sim; S.amp = clamp(.02 + c.wind * .0095, .03, .27); S.cx = sim.me.x; S.cz = -sim.me.y;
      const sky = makeSky(P, c.wind), storm = sky.material.uniforms.storm.value; sky.layers.set(1);
      { const e = new T.Scene(), g = new T.PMREMGenerator(this.r); e.add(makeSky(P, c.wind, true)); this.env = g.fromScene(e, .02, .1, 300); s.environment = this.env.texture; g.dispose(); }
      s.fog = new T.FogExp2(new T.Color(P.hor).lerp(new T.Color(.72, .77, .8), storm * .6), (P.fog || .00042) + storm * .00016); s.add(sky, this.land = Yelken.makeLand(P));
      s.add(new T.HemisphereLight(0xdff1ff, 0x2f6f86, .42));
      const L = this.sun = new T.DirectionalLight(lin(P.sunC), 2.15 * (1 - storm * .55)); L.castShadow = true; L.shadow.mapSize.set(1024, 1024); Object.assign(L.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 120 }); L.shadow.bias = -.0015; L.shadow.normalBias = .03; s.add(L, L.target);
      this.sea = makeWater(P, c.wind); this.sea.layers.set(1); s.add(this.sea);
      this.curt = [[1, .2, .14], [.1, 1, .45]].map(c => { const o = curtain(c); s.add(o); return o; });
      { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(72 * 3), 3)); const o = this.ring = new T.LineLoop(g, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .7 })); o.frustumCulled = false; o.layers.set(1); s.add(o); }      // şamandıra sahası
      this.spray = new Spray(900); this.spray.o.layers.set(1); s.add(this.spray.o);
      const kit = this.kit = boatKit(c.boat);
      this.boats = sim.boats.map(b => { const g = makeBoat(kit, b, b === sim.me || sim.boats.length < 5); s.add(g, g.wake); b.col = g.tint; return g; });
      this.floats = [];
      const put = (g, x, y) => { g.position.set(x, 0, -y); s.add(g); this.floats.push(g); return g; };
      const big = Yelken.BOATS[c.boat].L > 3;
      put(buoy('#ff5a1f', '1', big), sim.mark.x, sim.mark.y);
      const pin = put(buoy('#ffb400', 'PIN', false), -sim.half, 0);
      const pf = this.pf = flag(FLAG.rc, 1.1); pf.position.set(0, 2.7, 0); pf.rotation.y = -Math.PI / 2; pin.add(pf); const pp = new T.Mesh(new T.CylinderGeometry(.03, .03, 2.2, 6), mats.alu); pp.position.y = 2; pin.add(pp);
      if (c.laps > 1) { put(buoy('#d3141f', '2S', big), -sim.gateW, sim.gateY); put(buoy('#d3141f', '2P', big), sim.gateW, sim.gateY); }
      this.rc = put(committee(Yelken.BOATS[c.boat].name, c.flag), sim.half + 2.6, 0);
      this.yaw = sim.me.h * RAD; this.look.set(sim.me.x, 1, -sim.me.y); this.ox = this.oy = 0; this.link = this.le = null;
      U.wind.value = c.wind; U.amp.value = S.amp;
    }
    // kare hızı düşükse önce yansımayı küçült, sonra çözünürlüğü azalt, en son yansımayı kapat
    pace(dt) {
      this.slow = (this.slow || .016) * .97 + dt * .03; this.fc = (this.fc || 0) + 1; if (this.fc < 90 || this.slow < .034) return; this.fc = 0;
      const p = this.r.getPixelRatio(); if (this.rs > .4) this.rs = .33; else if (p > .8) this.maxPR = Math.max(.8, p * .8); else if (this.rs) this.rs = 0; else return; this.size();
    }
    // tekneyi başka biri devralınca yelkendeki ismi yenile
    renew(i) { const o = this.boats[i], b = this.sim.boats[i], g = makeBoat(this.kit, b, b === this.sim.me); this.s.remove(o, o.wake); o.dispose(); this.s.add(g, g.wake); b.col = g.tint; this.boats[i] = g; }
    // aynadaki kamera: su düzleminin (y = h) altından bakar
    mirror(h) {
      const c = this.cam, v = this.vc, r = this.r, l = this.look, u = this.sea.u; u.rk.value = this.rs ? 1 : 0; if (!this.rs) return;
      v.position.set(c.position.x, 2 * h - c.position.y, c.position.z); v.up.set(0, -1, 0); v.lookAt(l.x, 2 * h - l.y, l.z); v.updateMatrixWorld();
      v.projectionMatrix.copy(c.projectionMatrix); v.projectionMatrix.elements[8] *= -1; v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
      const hid = this.boats.filter(b => b.visible && b.near > 170); hid.forEach(b => b.visible = false);
      r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(); r.render(this.s, v); r.setRenderTarget(null); r.shadowMap.autoUpdate = true;
      hid.forEach(b => b.visible = true); u.refl.value = this.rt.texture;
    }
    seg(i, x0, y0, x1, y1, col, a, w) { const u = this.sea.u; u.seg.value[i].set(x0, -y0, x1, -y1); u.segC.value[i].set(col[0], col[1], col[2], a); u.segW.value[i] = w || .14; }
    frame(dt, t) {
      S.now = t; const sim = this.sim, me = sim.me, u = this.sea.u, B = sim.B, px = me.x, pz = -me.y; S.cx = px; S.cz = pz;
      this.boats.forEach((g, i) => { const b = sim.boats[i]; g.visible = !b.off; if (b.off) { g.wake.visible = false; return; } g.near = Math.hypot(b.x - px, b.y - me.y); g.sync(dt, sim, this.spray, g.near); });
      const dir = sim.dirAt(px, me.y) * RAD, gale = me.tws * .5144 * .45; this.spray.step(dt, -Math.sin(dir) * gale, Math.cos(dir) * gale);
      for (const f of this.floats) if (f !== this.rc) { const x = f.position.x, z = f.position.z, e = .8; f.position.y = wave(x, z); f.rotation.x = Math.atan2(wave(x, z - e) - wave(x, z + e), 2 * e) * -.9 + Math.sin(t * 1.3 + x) * .03; f.rotation.z = Math.atan2(wave(x + e, z) - wave(x - e, z), 2 * e) * .9 + clamp(me.tws * .004, 0, .1); }
      { const r = this.rc, f = r.float; f.step(dt, r.position.x, r.position.z, Math.sin(dir), -Math.cos(dir), 0); r.position.y = f.y; r.rotation.set(f.pitch, -dir, f.roll); }
      const F = this.rc.flags, left = -sim.t; F.cls.visible = left > 0; F.P.visible = left > (sim.cfg.startMin > 1 ? 60 : 30) && left <= 240; F.X.visible = sim.t >= 0 && sim.t < 240 && sim.boats.some(b => b.ocs);
      const fw = 6 + me.tws * .35; for (const f of [F.rc, F.cls, F.P, F.X, this.pf]) if (f.visible) { const p = f.geometry.attributes.position, a = f.wavy; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(a[i * 3] * 4 - t * fw) * .12 * a[i * 3]); p.needsUpdate = true; }
      // deniz
      U.t.value = t; sim.gusts.forEach((g, i) => { const q = sim.gustAt(g); u.gust.value[i].set(q.x, -q.y, g.ux, -g.uy); u.gustB.value[i].set(g.L, g.W, g.k * q.a, g.x); });
      const h = sim.half, leg = me.done || me.leg < 0 ? '' : sim.legs[me.leg], ll = sim.laylines(), on = !this.clean, W = [1, 1, 1];
      this.seg(0, -h, 0, h, 0, W, on ? (me.leg < 0 || leg === 'fin' ? .9 : .25) : 0, .16);
      if (ll && on) { this.seg(1, ll.x, ll.y, ll.port[0], ll.port[1], [1, .2, .14], .95, .3); this.seg(2, ll.x, ll.y, ll.stbd[0], ll.stbd[1], [.1, 1, .45], .95, .3); } else u.segC.value[1].w = u.segC.value[2].w = 0;
      [ll && ll.port, ll && ll.stbd].forEach((e, i) => { const c = this.curt[i]; c.visible = !!(e && on); if (c.visible) { const v = c.material.uniforms; v.a.value.set(ll.x, -ll.y); v.b.value.set(e[0], -e[1]); v.t.value = t; } });
      this.seg(3, -sim.gateW, sim.gateY, sim.gateW, sim.gateY, W, on && leg === 'gate' ? .7 : 0);
      { const o = this.ring, R = sim.zoneR(); let q = null, d = R + 45; if (on && leg) for (const m of sim.marks(leg)) { const e = Math.hypot(m.x - me.x, m.y - me.y); if (e < d) { d = e; q = m; } }
        o.visible = !!q; if (q) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const a = i / p.count * 6.2832, x = q.x + Math.cos(a) * R, z = Math.sin(a) * R - q.y; p.setXYZ(i, x, wave(x, z) + .1, z); } p.needsUpdate = true; } }
      // tekneden start hattına bağ
      const k = this.link; if (k && on) { const s = Math.sin(me.h * RAD), c = Math.cos(me.h * RAD), e = this.le || (this.le = { x: k.x }); e.x += (k.x - e.x) * Math.min(1, dt * 5); this.seg(4, me.x + s * B.L * .55, me.y + c * B.L * .55, e.x, 0, LINK[k.c], .95, .07); } else { u.segC.value[4].w = 0; this.le = null; }
      // kamera. Hız arttıkça görüş açısı genişler, kamera suya iner; sert havada ve dalgaya vuruşta titrer
      const own = this.boats[sim.boats.indexOf(me)], kn = Math.max(0, me.v / .5144), hard = clamp((me.tws - 13) / 14, 0, 1), fast = clamp((kn - 6) / 13, 0, 1), still = this.clean || this.mode === 1 || CALM.matches;
      this.rush = (this.rush || 0) + ((still ? 0 : fast * .8 + hard * .2) - (this.rush || 0)) * Math.min(1, dt * 1.3); const ru = this.rush, fw2 = ru * 17; if (Math.abs(fw2 - (this.wide || 0)) > .03) { this.wide = fw2; this.cam.fov = this.fov + fw2; this.cam.updateProjectionMatrix(); }
      const shake = still ? 0 : hard * .022 + fast * .03 + (own ? Math.min(own.float.slam, 1.5) * .05 * (.3 + hard) : 0);
      // rüzgarın suyun üstünden savurduğu zerreler
      if (dt > 0 && !this.clean && me.tws > 15) { this.dr = (this.dr || 0) + dt * Math.min(170, (me.tws - 15) * 13); const w = me.tws * .5144 * .75, wx = -Math.sin(dir) * w, wz = Math.cos(dir) * w; while (this.dr > 1) { this.dr--; const x = px + (Math.random() - .5) * 34 - wx * .4, z = pz + (Math.random() - .5) * 34 - wz * .4; this.spray.add(x, wave(x, z) + .1 + Math.random() * .25, z, wx, .5 + Math.random() * .9, wz, .04 + Math.random() * .09, .5 + Math.random() * .4); } }
      let d = me.h * RAD - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 2.1);
      const z = this.zoom, a = this.yaw + this.ox, R = (5 + B.L * 2.3) * z * (1 - ru * .3), hgt = (2.1 + B.L * .72) * z * (1 - ru * .26), el = clamp(this.oy, -.25, 1), cam = this.cam;
      if (this.mode === 1) { const H = 62 * z; cam.position.set(px - Math.sin(a) * 26 * z, H, pz + Math.cos(a) * 26 * z); this.look.set(px + Math.sin(a) * 9 * z, 0, pz - Math.cos(a) * 9 * z); }
      else {
        const Rr = R * Math.cos(el * .9), y = hgt + R * Math.sin(Math.max(el, -.12)); cam.position.set(px - Math.sin(a) * Rr + Math.cos(a) * .9, Math.max(1.4, y), pz + Math.cos(a) * Rr + Math.sin(a) * .9);
        const f = 5 * Math.cos(clamp(this.ox, -1.5, 1.5)); this.look.set(px + Math.sin(a) * f, 1.2 + B.L * .28, pz - Math.cos(a) * f);
      }
      if (shake) { cam.position.x += Math.sin(t * 23) * shake; cam.position.y += (Math.sin(t * 17.3) + Math.sin(t * 29) * .6) * shake; cam.position.z += Math.cos(t * 19.7) * shake; }
      cam.lookAt(this.look); cam.updateMatrixWorld();
      U.c.value.set(px, 0, pz); u.res.value.copy(this.buf); const m = cam.matrixWorld.elements; u.camR.value.set(m[0], m[1], m[2]); u.camF.value.set(-m[8], 0, -m[10]).normalize();
      this.spray.m.uniforms.px.value = this.buf.y / (2 * Math.tan(cam.fov * RAD / 2));
      this.sun.target.position.set(px, 0, pz); this.sun.position.set(px + this.P.sun[0] * 60, this.P.sun[1] * 60 + 14, pz + this.P.sun[2] * 60);
      const mine = this.boats[sim.boats.indexOf(me)]; this.mirror(mine ? mine.float.y : 0);
      this.r.render(this.s, cam);
    }
    project(x, y, h) { const v = V3(x, h, -y).project(this.cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, front: v.z < 1 }; }
  }
  Yelken.View = View;
})();
