// Deniz ve gökyüzü: dalga, su yüzeyi (Fresnel + düzlemsel yansıma), yüzerlik, köpük, serpinti.
(function () {
  if (!window.THREE) return;
  const T = THREE, { clamp } = Yelken, V3 = (x, y, z) => new T.Vector3(x, y, z);

  // ---- dalga: JS ve shader aynı formülü kullanır. kx, kz, genlik, açısal hız (derin su: w = kök(g k)) ----
  const WAVES = [[.10, .34, 1.0, 1.86], [-.22, .30, .7, 1.91], [.42, .52, .35, 2.56], [-.5, .75, .24, 2.97], [.25, 1.15, .13, 3.4], [-.85, 1.1, .09, 3.69]];
  const S = { amp: .1, now: 0, cx: 0, cz: 0 };
  const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const wave = (x, z) => { const D = Math.hypot(x - S.cx, z - S.cz); if (D > 420) return 0; let h = 0; for (const w of WAVES) h += Math.sin(x * w[0] + z * w[1] - S.now * w[3]) * w[2]; return h * S.amp * (1 - sm(150, 420, D)); };
  const U = { t: { value: 0 }, amp: { value: .1 }, wind: { value: 12 }, c: { value: V3(0, 0, 0) } };
  const f3 = v => v.toFixed(3);
  const WAVE = `uniform float t,amp;uniform vec3 c;
  float waveRaw(vec2 p){float h=0.;${WAVES.map(w => `h+=sin(p.x*${f3(w[0])}+p.y*${f3(w[1])}-t*${f3(w[3])})*${f3(w[2])};`).join('')}return h;}
  float waveH(vec2 p){return waveRaw(p)*amp*(1.-smoothstep(150.,420.,distance(p,c.xz)));}`;
  const NOISE = `
  float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+17.;a*=.5;}return s;}`;
  // gökyüzü: su da yansımada aynı fonksiyonu kullanır. Rüzgar sertleştikçe bulut artar, renk grileşir.
  const SKY = `uniform vec3 sky,hor,sun,sunC;uniform float storm;
  vec3 skyCol(vec3 v,float disk){float y=max(v.y,0.);vec3 a=mix(sky,vec3(.36,.45,.53),storm*.6),b=mix(hor,vec3(.72,.77,.8),storm*.6);
    vec3 c=mix(b,a,pow(smoothstep(0.,.6,y),.7));float s=max(dot(v,sun),0.);c+=sunC*(pow(s,900.)*1.4*disk+pow(s,24.)*.16+pow(s,5.)*.08)*(1.-storm*.55);
    vec2 q=v.xz/(y+.12);float n=fbm(q*vec2(1.1,2.4)+3.);float k=smoothstep(.52-.2*storm,.8-.12*storm,n)*smoothstep(.02,.2,y);
    return mix(c,mix(vec3(1.),vec3(.62,.67,.71)+.3*(1.-n),storm*.8),k*(.5+.35*storm));}`;
  const skyU = (P, wind) => ({ sky: { value: new T.Color(P.sky) }, hor: { value: new T.Color(P.hor) }, sun: { value: V3(...P.sun).normalize() }, sunC: { value: new T.Color(P.sunC) }, storm: { value: clamp((wind - 13) / 14, 0, 1) } });

  // env: malzemelerin yansıttığı ortam için doğrusal renk, altta deniz
  function makeSky(P, wind, env) {
    const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { ...skyU(P, wind), deep: { value: new T.Color(P.deep) } },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99999;}',
      fragmentShader: `precision highp float;uniform vec3 deep;varying vec3 d;${NOISE}${SKY}void main(){vec3 v=normalize(d);vec3 c=skyCol(v,1.);
      ${env ? 'c=mix(c,mix(hor,deep,.75),smoothstep(0.,-.12,v.y));c=pow(c,vec3(2.2));' : ''}gl_FragColor=vec4(c,1.);${env ? '\n#include <encodings_fragment>\n' : ''}}` });
    const s = new T.Mesh(new T.SphereGeometry(100, 32, 20), m); s.frustumCulled = false; s.renderOrder = -10; return s;
  }

  // döşenebilir dalgacık dokusu: rg = eğim, b = yükseklik
  let _nm;
  function ripples() {
    if (_nm) return _nm; const N = 256, h = new Float32Array(N * N), gx = new Float32Array(N * N), gy = new Float32Array(N * N), W = Math.PI * 2 / N;
    let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 64; k++) {
      const f = 2 + Math.floor(Math.pow(rnd(), 1.5) * 22), th = (rnd() - .5) * 2.4, a = Math.round(Math.sin(th) * f), b = Math.round(Math.cos(th) * f), ph = rnd() * 7, A = 1 / Math.pow(Math.hypot(a, b) || 1, 1.15);
      const cx = [], sx = [], cy = [], sy = []; for (let i = 0; i < N; i++) { cx.push(Math.cos(a * i * W)); sx.push(Math.sin(a * i * W)); cy.push(Math.cos(b * i * W + ph)); sy.push(Math.sin(b * i * W + ph)); }
      for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o++) { const s = sx[i] * cy[j] + cx[i] * sy[j], c = cx[i] * cy[j] - sx[i] * sy[j]; h[o] += A * s; gx[o] += A * a * c; gy[o] += A * b * c; }
    }
    const sd2 = q => Math.sqrt(q.reduce((s, v) => s + v * v, 0) / q.length), kh = .17 / sd2(h), kg = .17 / sd2(gy), d = new Uint8Array(N * N * 4), q = v => clamp(Math.round((v + .5) * 255), 0, 255);
    for (let o = 0; o < N * N; o++) { d[o * 4] = q(gx[o] * kg); d[o * 4 + 1] = q(gy[o] * kg); d[o * 4 + 2] = q(h[o] * kh); d[o * 4 + 3] = 255; }
    const t = _nm = new T.DataTexture(d, N, N, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }

  const SEG = 6;                                               // start, iki layline, kapı/finiş, start çizgisine bağ, yedek
  function makeWater(P, wind) {
    const A = 200, R = 150, pos = [0, 0, 0], idx = [];
    for (let j = 0; j < R; j++) { const r = 1.2 * Math.pow(6500 / 1.2, j / (R - 1)); for (let i = 0; i < A; i++) { const a = i / A * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
    for (let i = 0; i < A; i++) { const n = (i + 1) % A; idx.push(0, 1 + n, 1 + i); for (let j = 0; j < R - 1; j++) { const a = 1 + j * A + i, b = 1 + j * A + n; idx.push(a, b, a + A, b, b + A, a + A); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const v4 = n => ({ value: Array.from({ length: n }, () => new T.Vector4()) });
    const u = { ...U, ...skyU(P, wind), deep: { value: new T.Color(P.deep) }, shal: { value: new T.Color(P.shal) }, gust: v4(6), gustB: v4(6), seg: v4(SEG), segC: v4(SEG), segW: { value: new Array(SEG).fill(.14) },
      nm: { value: ripples() }, refl: { value: null }, rk: { value: 0 }, res: { value: new T.Vector2(1, 1) }, camR: { value: V3(1, 0, 0) }, camF: { value: V3(0, 0, -1) } };
    const m = new T.ShaderMaterial({
      uniforms: u,
      vertexShader: `${WAVE}varying vec3 w;varying float vh;void main(){vec2 p=position.xz+c.xz;vh=waveRaw(p);w=vec3(p.x,waveH(p),p.y);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `precision highp float;uniform float t,amp,wind,rk;uniform vec3 deep,shal,camR,camF;uniform vec2 res;uniform sampler2D nm,refl;uniform vec4 gust[6],gustB[6],seg[${SEG}],segC[${SEG}];uniform float segW[${SEG}];varying vec3 w;varying float vh;${NOISE}${SKY}
      const mat2 R1=mat2(.891,.454,-.454,.891),R2=mat2(.819,-.574,.574,.819);
      void main(){
        vec2 p=w.xz;vec3 V=cameraPosition-w;float D=length(V);V/=D;
        float g=0.;vec2 wob=(texture2D(nm,p*.017).rg-.5)*vec2(16.);            // sim.js shape() ile aynı şekil, kenarı pürüzlü
        for(int i=0;i<6;i++){vec4 G=gust[i],B=gustB[i];if(B.z==0.)continue;vec2 r=p+wob*.6-G.xy;float q=dot(r,G.zw)/B.y,l=(r.y*G.z-r.x*G.w)/B.x,L4=l*l*l*l;
          float wd=max(.2,1.05-.5*l*l+.16*sin(l*5.3+B.w*1.7)),a=abs(q+.38*sin(l*2.4+B.w)+.13*sin(l*7.9+B.w*2.3))/wd;g+=B.z*exp(-a*a*a-L4);}
        float mott=texture2D(nm,p*.011+vec2(0.,-t*.012)).b;float gv=g;g*=.45+1.1*mott;
        float wv=wind*(1.+g*1.3),rough=clamp(.16+wv*.05,.14,1.7);
        vec2 n=vec2(0.);
        ${WAVES.map(k => `n+=cos(p.x*${f3(k[0])}+p.y*${f3(k[1])}-t*${f3(k[3])})*amp*vec2(${f3(k[0] * k[2])},${f3(k[1] * k[2])});`).join('')}
        n*=1.-smoothstep(150.,420.,D);
        vec3 a=texture2D(nm,p*.085+vec2(t*.012,-t*.075)).rgb,b=texture2D(nm,R1*p*.31+vec2(-t*.03,-t*.19)).rgb,e=texture2D(nm,R2*p*.93+vec2(t*.06,-t*.42)).rgb;
        b.xy=(b.xy-.5)*R1+.5;e.xy=(e.xy-.5)*R2+.5;
        n+=((a.xy-.5)*.52+(b.xy-.5)*.42)*rough+(e.xy-.5)*.34*rough*(1.+max(g,0.)*3.);
        vec3 N=normalize(vec3(-n.x,1.,-n.y));
        float nv=max(dot(N,V),0.),F=.02+.98*pow(1.-nv,5.);F=min(F,.8)/(1.+rough*.32);F*=1.-clamp(gv*1.9,-.35,.5);
        vec3 Rr=reflect(-V,N);Rr.y=abs(Rr.y)+.01;Rr=normalize(Rr);
        vec3 Sk=skyCol(Rr,0.);
        // düzlemsel yansıma: sahne su düzleminin altından çizildi, dalga eğimiyle bozulur
        float ra=0.;
        if(rk>0.){vec2 uv=vec2(1.-gl_FragCoord.x/res.x,gl_FragCoord.y/res.y);float k=.2/(1.+D*.045)+.006;
          uv+=vec2(-dot(n,camR.xz),-abs(dot(n,camF.xz))*1.3)*k;vec4 q=texture2D(refl,clamp(uv,.002,.998),rough*1.3);q*=rk;Sk=Sk*(1.-q.a)+q.rgb;ra=q.a;}
        F=mix(F,min(F*1.5+.1,.85),ra);
        float up=clamp(vh*.2+.36+(a.b-.5)*.5+n.y*.5,0.,1.);
        vec3 body=mix(deep*.72,shal,up*up*.62);
        body+=shal*.22*pow(max(dot(-V,sun),0.),3.)*up;                                   // güneş arkadayken tepeler ışır
        body*=1.-clamp(gv*(1.1+.7*mott),-.4,.42);                                     // sağanak koyu, kesik açık
        vec3 col=mix(body,Sk,F);col*=1.-clamp(gv*(.5+mott)*.8,-.2,.22);
        // güneş parıltısı (GGX, pürüzlülük rüzgarla artar)
        vec3 H=normalize(V+sun);float al=mix(.09,.28,clamp(rough*.5+D/900.,0.,1.));al*=al;float nh=max(dot(N,H),0.),dd=nh*nh*(al*al-1.)+1.;
        col+=sunC*min(al*al/(3.14*dd*dd)*.022,2.2)*(1.-storm*.75);
        // köpüklü tepeler ve rüzgar çizgileri
        float hard=smoothstep(7.,24.,wv),fo=fbm(p*vec2(.45,1.)+vec2(0.,-t*.5));
        float cap=smoothstep(.80-hard*.34,.93-hard*.26,fo*.62+a.b*.3+vh*.085)*smoothstep(6.5,13.,wv);
        cap*=.45+.75*b.b;
        float st=smoothstep(.62,.9,noise(vec2(p.x*1.1+a.b*2.,p.y*.07+t*.05)))*smoothstep(14.,26.,wv)*(.3+b.b)*.5;
        col=mix(col,vec3(.93,.97,1.)*(1.-storm*.12),clamp(cap*.95+st,0.,.95)*(1.-smoothstep(260.,1100.,D)));
        for(int i=0;i<${SEG};i++){vec4 s=seg[i];if(segC[i].a<=0.)continue;vec2 d=s.zw-s.xy;float L=length(d);if(L<.1)continue;d/=L;
          float k=dot(p-s.xy,d),q=abs(dot(p-s.xy,vec2(-d.y,d.x))),px=D*.0011+.01;float on=step(0.,k)*step(k,L);
          if(i==1||i==2)on*=smoothstep(.12,.2,abs(fract(k/7.-t*.12)-.5));
          col=mix(col,segC[i].rgb,on*segC[i].a*(1.-smoothstep(segW[i]+px,segW[i]+px*2.6,q)));}
        float fog=1.-exp(-pow(D*(.00042+storm*.00016),2.));col=mix(col,mix(hor,vec3(.72,.77,.8),storm*.6),fog);
        gl_FragColor=vec4(col,1.);}`
    });
    const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.u = u; return mesh;
  }

  // ---- yüzerlik: gövde altındaki altı noktada Arşimet kuvveti, sönüm ve atalet ----
  class Buoyancy {
    constructor(L, B, draft) {
      this.d = draft; this.p = []; for (const f of [-.4, 0, .4]) for (const s of [-.36, .36]) this.p.push({ f: f * L, s: s * B, w: 0, v: 0, first: 1 });
      const ms = k => this.p.reduce((a, q) => a + q[k] * q[k], 0) / 6; this.kf = ms('f') * 1.2; this.ks = ms('s') * 2.2;
      this.y = this.vy = this.pitch = this.vp = this.roll = this.vr = this.slam = 0;
    }
    // sx, cz: baş yönü; lift: hızla kazanılan kaldırma 0..1
    step(dt, x, z, sx, cz, lift) {
      if (dt <= 0) return;
      for (const q of this.p) { const h = wave(x + sx * q.f - cz * q.s, z + cz * q.f + sx * q.s); q.v = q.first ? 0 : clamp((h - q.w) / dt, -4, 4); q.w = h; if (q.first) { this.y += h / 6; q.first = 0; } }
      const n = Math.max(1, Math.ceil(dt * 90)), h = dt / n, G = 9.81; this.slam *= Math.exp(-dt * 5);
      for (let i = 0; i < n; i++) {
        let F = 0, P = 0, R = 0;
        for (const q of this.p) {
          const hy = this.y + this.pitch * q.f + this.roll * q.s, hv = this.vy + this.vp * q.f + this.vr * q.s, sub = clamp((this.d + q.w - hy) / this.d, 0, 3);
          const a = G * sub + (sub > 0 ? 4.2 * (q.v - hv) : 0); F += a / 6; P += a * q.f / 6; R += a * q.s / 6;
          if (q.f > 0 && sub > 1.15) this.slam = Math.max(this.slam, clamp((q.v - hv) * .9 + sub - 1.3, 0, 2));
        }
        this.vy += (F - G * (1 - lift * .3)) * h; this.vp += P / this.kf * h; this.vr += (R / this.ks - this.vr * 2) * h;
        this.y += this.vy * h; this.pitch = clamp(this.pitch + this.vp * h, -.3, .3); this.roll = clamp(this.roll + this.vr * h, -.07, .07);
      }
    }
  }

  const BIAS = 'gl_Position.z-=.0005*gl_Position.w;';
  const wakeMat = new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: `${WAVE}attribute vec3 a;varying vec3 v;varying vec3 w;void main(){v=a;w=position;w.y=waveH(w.xz)+.035;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);${BIAS}}`,
    fragmentShader: `precision highp float;varying vec3 v;varying vec3 w;${NOISE}void main(){float e=abs(v.y-.5)*2.;float n=fbm(w.xz*3.2);float edge=smoothstep(.5,.85,e)*smoothstep(1.,.9,e);float mid=smoothstep(.85,0.,e)*.9;float k=v.x*(edge*.9+mid)*smoothstep(.3,.62,n+v.x*.25);gl_FragColor=vec4(.93,.98,1.,k*.95);}` });
  // gövde çevresi: su çizgisinde koyu temas ve baştan kıça açılan köpük
  function skirt(L, W, wide, pram) {
    const g = new T.PlaneGeometry(W * 2.6, L * 1.4, 10, 14); g.rotateX(-Math.PI / 2);
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, sp: { value: 0 }, dim: { value: V3(L, W / 2, wide) }, id: { value: Math.random() * 50 } },
      vertexShader: `${WAVE}varying vec2 l;void main(){l=position.xz;vec4 w=modelMatrix*vec4(position,1.);w.y=waveH(w.xz)+.03;gl_Position=projectionMatrix*viewMatrix*w;${BIAS}}`,
      fragmentShader: `precision highp float;uniform float t,sp,id;uniform vec3 dim;varying vec2 l;${NOISE}void main(){float k=(dim.x*.5-l.y)/dim.x,q=clamp((k-.4)/.6,0.,1.);
      float hb=dim.y*(k<.4?dim.z+(1.-dim.z)*sin(clamp(k,0.,.4)/.4*1.5708):${pram ? '1.-.48*q*q' : 'pow(max(0.,1.-pow(q,2.1)),.8)'})*.93;
      float d=abs(l.x)-hb;float out1=max(k-1.,-k)*dim.x;d=max(d,out1);
      float sh=smoothstep(.45,-.05,d)*.5;
      float wd=(.05+.62*(1.-clamp(k,0.,1.)))*sp+.03;float n=fbm(vec2(l.x*4.+id,l.y*3.-t*(2.+sp*5.)));
      float f=smoothstep(wd,wd*.15,d)*smoothstep(-.14,-.02,d)*smoothstep(.62-sp*.42,.9-sp*.4,n+.22*smoothstep(.65,1.,k));
      f*=smoothstep(.04,.35,sp)*step(k,1.05);f=clamp(f*1.3,0.,1.);
      gl_FragColor=vec4(mix(vec3(.01,.1,.15),vec3(.95,.99,1.),f),max(sh*(1.-f),f*.95));}` });
    const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1; return o;
  }

  // ---- serpinti ----
  class Spray {
    constructor(n) {
      this.n = n; this.i = 0; this.q = Array.from({ length: n }, () => ({ l: 0 })); const g = this.g = new T.BufferGeometry();
      this.p = new Float32Array(n * 3); this.a = new Float32Array(n * 2); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('a', new T.BufferAttribute(this.a, 2));
      this.m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 800 } }, vertexShader: 'attribute vec2 a;uniform float px;varying float v;void main(){v=a.x;vec4 e=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*e;gl_PointSize=min(a.y*px/max(-e.z,.5),60.);}', fragmentShader: 'precision mediump float;varying float v;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.95,.99,1.,v*smoothstep(1.,.1,d));}' });
      this.o = new T.Points(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 5;
    }
    add(x, y, z, vx, vy, vz, size, life) { const q = this.q[this.i = (this.i + 1) % this.n]; Object.assign(q, { x, y, z, vx, vy, vz, s: size, l: life, L: life }); }
    step(dt, wx, wz) {
      this.q.forEach((q, i) => { if (q.l > 0) { q.l -= dt; q.vy -= 7 * dt; q.vx += (wx - q.vx) * dt * 1.1; q.vz += (wz - q.vz) * dt * 1.1; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < -.4) q.l = 0; this.p[i * 3] = q.x; this.p[i * 3 + 1] = q.y; this.p[i * 3 + 2] = q.z; } this.a[i * 2] = q.l > 0 ? Math.min(1, q.l / q.L * 1.5) * .6 : 0; this.a[i * 2 + 1] = q.l > 0 ? q.s * (1.6 - q.l / q.L * .6) : 0; });
      this.g.attributes.position.needsUpdate = this.g.attributes.a.needsUpdate = true;
    }
  }
  Yelken.Sea = { S, U, wave, makeSky, makeWater, Buoyancy, wakeMat, skirt, Spray, NOISE };
})();
