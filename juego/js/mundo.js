// ============================================================
//  MUNDO 3D: el cielo, las nubes, el campo, el vehículo y los rayos.
//  Las nubes no son dibujos: para cada punto de la pantalla se recorre un rayo
//  de luz por adentro de la nube y se suma lo que encuentra ("raymarching").
// ============================================================
window.Mundo = (function () {
  const T = THREE, MAXC = 3, MAXF = 4;
  let R, escena, camara, rt, quadEscena, quadCam, uCielo, fondo, suelo, uSuelo, sol, hemi, auto, ruedas = [], luces, embudo, polvo, lluviaM, granizoM;
  let escala = .5, tamCel = -1, objetos = {}, tEstrella = 0, bolts = [], flashes = [], globoM, ancho = 1, alto = 1, pueblos = [];
  const niebla = new T.FogExp2(0xffffff, .0002);

  // ---------- Ruido 3D que se repite ----------
  function textura3D() {
    const N = 64, d = new Uint8Array(N * N * N * 2); let semilla = 7;
    const rnd = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
    const grilla = n => { const g = new Float32Array(n * n * n); for (let i = 0; i < g.length; i++) g[i] = rnd(); return g; };
    const suma = new Float32Array(N * N * N), wor = new Float32Array(N * N * N);
    let amp = .5;
    for (const n of [4, 8, 16, 32]) {
      const g = grilla(n), I = [], F = [];
      for (let x = 0; x < N; x++) { const u = x * n / N, i = Math.floor(u), f = u - i; I.push(i); F.push(f * f * (3 - 2 * f)); }
      let p = 0;
      for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, p++) {
        const a = I[x], b = (a + 1) % n, c = I[y] * n, e = ((I[y] + 1) % n) * n, h = I[z] * n * n, k = ((I[z] + 1) % n) * n * n, fx = F[x], fy = F[y], fz = F[z];
        const m = (i, j) => i + (j - i) * fx;
        const q = m(g[a + c + h], g[b + c + h]), r = m(g[a + e + h], g[b + e + h]), s = m(g[a + c + k], g[b + c + k]), t = m(g[a + e + k], g[b + e + k]);
        const v = q + (r - q) * fy, w = s + (t - s) * fy; suma[p] += amp * (v + (w - v) * fz);
      }
      amp *= .5;
    }
    // "Bolitas": distancia al punto más cercano. Da el aspecto de coliflor.
    amp = .6;
    for (const n of [5, 11]) {
      const gx = grilla(n), gy = grilla(n), gz = grilla(n); let p = 0;
      for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, p++) {
        const X = x * n / N, Y = y * n / N, Z = z * n / N, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z); let m = 9;
        for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          const q = (i + a + n) % n + ((j + b + n) % n) * n + ((k + c + n) % n) * n * n;
          const dx = i + a + gx[q] - X, dy = j + b + gy[q] - Y, dz = k + c + gz[q] - Z, e = dx * dx + dy * dy + dz * dz; if (e < m) m = e;
        }
        wor[p] += amp * (1 - Math.min(1, Math.sqrt(m)));
      }
      amp = .4;
    }
    for (let i = 0; i < suma.length; i++) { d[i * 2] = Math.min(255, suma[i] / .94 * 255); d[i * 2 + 1] = Math.min(255, wor[i] * 255); }
    const t = new T.Data3DTexture(d, N, N, N);
    t.format = T.RGFormat; t.type = T.UnsignedByteType; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  }

  // Color del cielo despejado: lo usan las nubes, la niebla y el suelo
  const CIELO = `
    uniform vec3 uSol; uniform float uOsc;
    vec3 horizonte(){ float a=uSol.y; vec3 d=mix(vec3(.97,.58,.33),vec3(.70,.80,.88),smoothstep(.03,.38,a)); return mix(vec3(.05,.065,.12),d,smoothstep(-.16,.07,a))*mix(1.,.5,uOsc); }
    vec3 colorSol(){ return mix(vec3(1.,.42,.16),vec3(1.,.95,.86),smoothstep(.02,.4,uSol.y))*smoothstep(-.08,.06,uSol.y); }
    vec3 cielo(vec3 d){
      float a=uSol.y; vec3 cen=mix(vec3(.16,.21,.42),vec3(.17,.38,.70),smoothstep(.02,.4,a)); cen=mix(vec3(.012,.018,.05),cen,smoothstep(-.16,.12,a))*mix(1.,.45,uOsc);
      float lado=dot(normalize(d.xz+1e-4),normalize(uSol.xz+1e-4))*.5+.5; vec3 hor=horizonte(); hor=mix(hor*vec3(.72,.78,.98),hor,mix(1.,lado,1.-smoothstep(.1,.45,a)));
      vec3 c=mix(hor,cen,pow(clamp(d.y,0.,1.),.55)); float s=max(0.,dot(d,uSol));
      return c+colorSol()*(pow(s,9.)*.22+pow(s,900.)*1.6)*(1.-.75*uOsc);
    }`;
  const V_QUAD = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }`;
  const F_NUBES = `
    precision highp float; precision highp sampler3D;
    varying vec2 vUv; uniform sampler3D uRuido; uniform mat4 uInvP,uMundo; uniform vec3 uCam; uniform float uT,uBase,uTecho,uLluvia,uVerde; uniform vec2 uDir; uniform float uPasos;
    uniform vec4 uC[${MAXC}]; uniform vec4 uF[${MAXF}]; uniform float uGiro[${MAXC}]; uniform int uN;
    ${CIELO}
    // Forma de la nube sin detalle: positiva adentro, negativa afuera
    float forma(vec3 p){
      float s=-9.; vec2 per=vec2(-uDir.y,uDir.x);
      for(int i=0;i<${MAXC};i++){ if(i>=uN)break; vec4 c=uC[i]; float r=c.z,I=c.w; float top=uBase+(uTecho-uBase)*mix(.45,1.,smoothstep(.25,.7,I)); float H=(p.y-uBase)/(top-uBase);
        vec2 q=p.xz-c.xy; vec2 qt=q-uDir*H*H*r*.45;
        float rt=r*(mix(.95,.68,smoothstep(0.,.4,H))+.2*smoothstep(.6,.9,H));
        float to=1.-length(qt)/rt; to=min(to,(H+.01)*7.); to-=smoothstep(.86,1.1,H)*1.6;
        vec2 a=q-uDir*r*1.25; float an=1.-length(vec2(dot(a,uDir)/(r*2.7),dot(a,per)/(r*1.7)));
        an=min(an*1.3,(1.-abs(H-.9)/(.05+.10*clamp(an,0.,1.)))*.7)-(1.-smoothstep(.35,.65,I));
        s=max(s,max(to,an*.85));
        if(uGiro[i]>.05){ vec2 w=q+uDir*r*.42; float wa=min(1.-length(w)/(r*.23),(p.y-(uBase-.42*uBase*uGiro[i]))/28.); if(p.y<uBase+30.) s=max(s,wa*.8); }
      } return s; }
    float agua(vec3 p){ if(p.y>uBase*1.05) return 0.; float s=0.;
      for(int i=0;i<${MAXC};i++){ if(i>=uN)break; vec4 c=uC[i]; vec2 q=p.xz-c.xy-uDir*c.z*(.35-.12*(1.-p.y/uBase)); s=max(s,c.w*exp(-dot(q,q)/(c.z*c.z*.26))); } return s; }
    float azar(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
    void main(){
      vec4 v=uInvP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize((uMundo*vec4(normalize(v.xyz),0.)).xyz), ro=uCam;
      vec3 col=cielo(rd);
      if(uSol.y<.0&&rd.y>0.){ vec3 e=floor(rd*190.); float h=fract(sin(dot(e,vec3(12.98,78.2,37.7)))*43758.5); col+=step(.9975,h)*smoothstep(.0,-.2,uSol.y)*(1.-uOsc)*.7; }
      // Nubes altas y finitas
      if(rd.y>.015){ vec2 q=(ro.xz+rd.xz/rd.y*900.)*.00022; float n=texture(uRuido,vec3(q*vec2(1.,2.2),uT*.0006)).r*.65+texture(uRuido,vec3(q*vec2(3.,7.),.4)).r*.35; float k=smoothstep(.52,.78,n)*smoothstep(.015,.2,rd.y)*.42; col=mix(col,horizonte()*1.08+colorSol()*.12,k); }
      // Entre qué distancias puede haber nube
      float t0=1e9,t1=-1.;
      for(int i=0;i<${MAXC};i++){ if(i>=uN)break; vec4 c=uC[i]; vec2 o=ro.xz-c.xy-uDir*c.z*1.2; float R=c.z*3.; float A=dot(rd.xz,rd.xz),B=dot(o,rd.xz),C=dot(o,o)-R*R,D=B*B-A*C; if(D>0.){ D=sqrt(D); if((-B+D)/A>0.){ t0=min(t0,max(0.,(-B-D)/A)); t1=max(t1,(-B+D)/A); } } }
      if(rd.y>.001) t1=min(t1,(uTecho*1.04-ro.y)/rd.y); else if(rd.y<-.0005) t1=min(t1,-ro.y/rd.y);
      vec3 luz=vec3(0.); float tr=1.; vec3 cs=colorSol(); vec3 hor=horizonte(); float dist=0.,peso=0.;
      vec3 arriba=mix(hor,cielo(vec3(0.,1.,0.)),.55); float noche=smoothstep(-.1,.1,uSol.y);
      if(t1>t0){
        float t=t0, j=azar(gl_FragCoord.xy); bool pri=true; float dt=0.;
        for(int i=0;i<110;i++){
          if(float(i)>uPasos||t>t1||tr<.03) break;
          vec3 p=ro+rd*(t+dt*j); float s=forma(p); float w=agua(p);
          dt=clamp(t*.02,9.,95.); if(s<-.45&&w<.01) dt*=2.6; else if(s>.5) dt*=1.4;
          float d=0.;
          if(s>-.42){ vec3 q=p*.00135+vec3(0.,-uT*.0035,uT*.001); vec2 n=texture(uRuido,q).rg; vec2 m=texture(uRuido,q*3.7+.3).rg; float nn=n.g*.5+m.g*.27+n.r*.23; d=smoothstep(.0,.22,s+(nn-.47)*1.15);
            if(p.y<uBase) d*=.8; }
          if(d>.01){
            float al=1.-exp(-d*dt*.028); float som=0.;
            for(int k=1;k<=3;k++) som+=clamp(forma(p+uSol*float(k*k)*70.)+.12,0.,.8);
            float H=clamp((p.y-uBase)/(uTecho-uBase),0.,1.);
            float sol=exp(-som*2.3)*(.35+.65*smoothstep(-.1,.35,uSol.y+H*.35));
            float s0=max(0.,dot(rd,uSol));
            vec3 amb=mix(hor*vec3(.20,.24,.30),arriba*.78+.05*noche,smoothstep(0.,.75,H)); amb=mix(amb,amb*vec3(.72,1.12,.98)+vec3(0.,.018,.012)*noche,uVerde*(1.-H));
            float hueco=mix(.62,1.12,smoothstep(.05,.5,d));
            vec3 c=amb*hueco+cs*sol*(.80+.55*pow(s0,6.))*mix(.75,1.,hueco);
            for(int k=0;k<${MAXF};k++){ if(uF[k].w>.01){ float g=length(p-uF[k].xyz); c+=vec3(.72,.78,1.)*uF[k].w*exp(-g/260.)*1.5; } }
            luz+=tr*al*c; dist+=tr*al*t; peso+=tr*al; tr*=1.-al;
          }
          if(w>.01){ float cor=texture(uRuido,vec3(p.x*.004,p.y*.0004+uT*.05,p.z*.004)).r; float al=1.-exp(-w*w*dt*.0052*(.55+cor*.9)); vec3 c=mix(hor*vec3(.42,.47,.54),hor*vec3(.30,.38,.38),uVerde)+.02;
            for(int k=0;k<${MAXF};k++) if(uF[k].w>.01) c+=vec3(.6,.68,.95)*uF[k].w*exp(-length(p-uF[k].xyz)/300.)*.7;
            luz+=tr*al*c; dist+=tr*al*t; peso+=tr*al; tr*=1.-al; }
          t+=dt;
        }
      }
      if(peso>.001){ float f=1.-exp(-pow(dist/peso*.00013,1.6)); luz=mix(luz,hor*(1.-tr),clamp(f,0.,.85)); }
      col=col*tr+luz; col=mix(col,hor*vec3(.62,.68,.72),uLluvia*.8*smoothstep(.7,-.05,rd.y));
      gl_FragColor=vec4(col,1.);
    }`;
  const F_SUELO = `
    precision highp float; varying vec3 vP; uniform vec3 uCam,uA,uB,uD; uniform vec2 uDir; uniform float uNie,uLluvia,uBase,uT,uFl; uniform vec4 uC[${MAXC}]; uniform int uN;
    ${CIELO}
    float h2(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*p.y*97.); }
    float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
    void main(){
      vec2 p=vP.xz; float dist=length(vP-uCam); vec2 lote=floor(p/200.); vec2 q=p-lote*200.; vec2 med=floor(q/100.); float az=h2(lote*2.+med+17.);
      vec3 c=az<.36?uA:az<.7?uB:uD; c*=.86+.28*h2(lote+med+5.);
      float fil=fwidth(p.x)+fwidth(p.y); bool gx=az>.5; float su=(gx?p.x:p.y); float ray=sin(su*2.1)*.5+.5; c*=1.-.16*ray*(1.-smoothstep(.5,2.4,fil));
      c*=.88+.24*vn(p*.045)+.10*(vn(p*.7)-.5)*(1.-smoothstep(.3,1.5,fil));
      // Caminos: cada 2 km de tierra, cada 8 km de asfalto
      vec2 dd=abs(p-floor(p/200.+.5)*200.), da=abs(p-floor(p/800.+.5)*800.); float e=.25+fil*.5;
      float ban=1.-smoothstep(7.-e,8.+e,min(dd.x,dd.y)); c=mix(c,uA*.92,ban*.7);
      float ti=1.-smoothstep(3.4-e,3.4+e,min(dd.x,dd.y)); vec3 ct=vec3(.60,.49,.35)*(.86+.2*vn(p*.5)); float hue=min(dd.x,dd.y); ct*=1.-.16*smoothstep(.5,.0,abs(hue-1.1)); c=mix(c,ct*mix(1.,.62,uLluvia),ti);
      float as=1.-smoothstep(4.6-e,4.6+e,min(da.x,da.y)); vec3 ca=vec3(.27,.275,.29)*(.92+.12*vn(p*1.7)); c=mix(c,ca*mix(1.,.6,uLluvia),as);
      float lin=0.; lin=max(lin,(1.-smoothstep(.10,.18+fil,da.x))*step(.45,fract(p.y/9.))*step(5.,da.y)); lin=max(lin,(1.-smoothstep(.10,.18+fil,da.y))*step(.45,fract(p.x/9.))*step(5.,da.x));
      float bor=(1.-smoothstep(.08,.16+fil,abs(min(da.x,da.y)-4.)))*step(5.,max(da.x,da.y)); c=mix(c,vec3(.86,.72,.25),lin*as/(1.+fil*4.)); c=mix(c,vec3(.8),bor*as*.8/(1.+fil*4.));
      // Luz: sol, sombra de las tormentas y relámpagos
      float so=0.; vec2 corr=uSol.y>.05?uSol.xz/max(.18,uSol.y)*uBase*1.6:vec2(0.);
      for(int i=0;i<${MAXC};i++){ if(i>=uN)break; vec4 k=uC[i]; vec2 o=p+corr-k.xy-uDir*k.z*.8; so=max(so,k.w*(1.-smoothstep(k.z*.9,k.z*2.5,length(o)))); }
      float mov=smoothstep(.45,.62,vn((p+uT*vec2(3.,1.))*.0016)); so=max(so,mov*.45);
      vec3 hor=horizonte(); vec3 L=hor*.52+.03+colorSol()*max(0.,uSol.y*.75+.22)*(1.-so*.92); c*=L*1.12; c+=vec3(.5,.55,.7)*uFl*c*2.;
      float br=pow(1.-clamp(normalize(uCam-vP).y,0.,1.),5.); c=mix(c,hor*.8,uLluvia*as*br*.6);
      // Cortina de lluvia entre la cámara y el suelo
      vec3 rd=(vP-uCam)/dist; float ag=0.;
      for(int i=0;i<${MAXC};i++){ if(i>=uN)break; vec4 k=uC[i]; vec2 o=k.xy+uDir*k.z*.28-uCam.xz; float t=clamp(dot(o,rd.xz),0.,dist); vec2 m=o-rd.xz*t; float larg=smoothstep(0.,k.z*1.2,min(dist,t+k.z*.5)); ag=max(ag,k.w*k.w*exp(-dot(m,m)/(k.z*k.z*.3))*larg); }
      c=mix(c,hor*vec3(.42,.47,.52)+.02+uFl*.12,ag*.86);
      float f=1.-exp(-pow(dist*uNie,2.)); f=max(f,smoothstep(5200.,8800.,dist)); c=mix(c,hor*mix(vec3(1.),vec3(.62,.68,.72),uLluvia),f);
      gl_FragColor=vec4(c,1.);
    }`;

  const PAISAJES = {
    pampa: { a: "#7f9a4a", b: "#a5a052", d: "#8a7347", arbol: "#4d6b35" },
    trigo: { a: "#93a055", b: "#cbb264", d: "#96724e", arbol: "#55713a" },
    verde: { a: "#5f9148", b: "#7ba455", d: "#9aa560", arbol: "#3f6b34" }
  };

  function iniciar(lienzo) {
    R = new T.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: "high-performance" });
    if (!R.capabilities.isWebGL2) throw new Error("webgl2");
    R.outputEncoding = T.LinearEncoding; T.ColorManagement.enabled = false; R.autoClear = false;
    escena = new T.Scene(); escena.fog = niebla;
    camara = new T.PerspectiveCamera(62, 1, .5, 14000);
    rt = new T.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, type: T.UnsignedByteType });
    const v4 = n => Array.from({ length: n }, () => new T.Vector4());
    const comun = { uSol: { value: new T.Vector3(0, 1, 0) }, uOsc: { value: 0 }, uC: { value: v4(MAXC) }, uN: { value: 0 }, uDir: { value: new T.Vector2(1, 0) }, uCam: { value: new T.Vector3() }, uT: { value: 0 }, uBase: { value: 120 }, uLluvia: { value: 0 } };
    uCielo = { ...comun, uRuido: { value: textura3D() }, uInvP: { value: null }, uMundo: { value: null }, uTecho: { value: 1200 }, uVerde: { value: 0 }, uF: { value: v4(MAXF) }, uGiro: { value: new Array(MAXC).fill(0) }, uPasos: { value: 80 } };
    uSuelo = { ...comun, uA: { value: new T.Color() }, uB: { value: new T.Color() }, uD: { value: new T.Color() }, uNie: { value: .0002 }, uFl: { value: 0 } };
    quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quadEscena = new T.Scene();
    const cuad = new T.PlaneGeometry(2, 2), qm = new T.Mesh(cuad, new T.ShaderMaterial({ uniforms: uCielo, vertexShader: V_QUAD, fragmentShader: F_NUBES, depthTest: false, depthWrite: false }));
    qm.frustumCulled = false; quadEscena.add(qm);
    // El cielo se calcula chico y se agranda con un suavizado
    fondo = new T.Mesh(cuad, new T.ShaderMaterial({ uniforms: { t: { value: rt.texture }, px: { value: new T.Vector2() } }, vertexShader: V_QUAD, depthTest: false, depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,vUv).rgb*.28; c+=(texture2D(t,vUv+px*vec2(.9,.4)).rgb+texture2D(t,vUv+px*vec2(-.4,.9)).rgb+texture2D(t,vUv+px*vec2(-.9,-.4)).rgb+texture2D(t,vUv+px*vec2(.4,-.9)).rgb)*.18; gl_FragColor=vec4(c,1.); }` }));
    fondo.frustumCulled = false; fondo.renderOrder = -10; escena.add(fondo);
    const gs = new T.PlaneGeometry(18000, 18000, 1, 1); gs.rotateX(-Math.PI / 2);
    suelo = new T.Mesh(gs, new T.ShaderMaterial({ uniforms: uSuelo, extensions: { derivatives: true }, vertexShader: `varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: F_SUELO }));
    suelo.renderOrder = -5; suelo.frustumCulled = false; escena.add(suelo);
    sol = new T.DirectionalLight(0xffffff, 1); hemi = new T.HemisphereLight(0xffffff, 0x887755, .6); escena.add(sol, sol.target, hemi);
    crearObjetos(); crearLluvia(); crearEmbudo(); paisaje("pampa");
    crearDron(); crearHumo();
    globoM = new T.Mesh(new T.SphereGeometry(1.6, 16, 12), new T.MeshLambertMaterial({ color: "#f6f3ea" })); globoM.visible = false; escena.add(globoM);
    medir();
  }

  function medir() {
    const c = R.domElement, q = AJUSTES.calidad; ancho = c.clientWidth || innerWidth; alto = c.clientHeight || innerHeight;
    R.setPixelRatio(Math.min(devicePixelRatio || 1, q === "baja" ? 1 : 1.5)); R.setSize(ancho, alto, false); camara.aspect = ancho / alto; camara.updateProjectionMatrix();
    if (q !== "auto") escala = { baja: .3, media: .45, alta: .7 }[q] || .45;
    medirCielo();
  }
  function medirCielo(e) {
    const k = e || escala, w = Math.max(64, Math.round(ancho * k)), h = Math.max(36, Math.round(alto * k));
    rt.setSize(w, h); fondo.material.uniforms.px.value.set(1 / w, 1 / h);
  }
  // Si la computadora va lenta, dibuja las nubes con menos puntos; si va sobrada, con más
  let cuadros = 0, suma = 0;
  function adaptar(dt) {
    if (AJUSTES.calidad !== "auto" || dt > .5) return;
    suma += dt; if (++cuadros < 40) return;
    const m = suma / cuadros; cuadros = suma = 0; const antes = escala;
    if (m > 1 / 32) escala = Math.max(.2, escala * .8); else if (m < 1 / 55) escala = Math.min(.62, escala * 1.08);
    uCielo.uPasos.value = escala < .3 ? 60 : 84;
    if (Math.abs(escala - antes) > .01) medirCielo();
  }

  // ---------- Árboles, casas, postes: un puñado de moldes repetidos ----------
  function unir(partes) { // junta geometrías simples con color por vértice
    const P = [], N = [], C = [];
    for (const [g0, color] of partes) { const g = g0.index ? g0.toNonIndexed() : g0, c = new T.Color(color), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b); } }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); return g;
  }
  const caja = (w, h, l, x, y, z, rx) => { const g = new T.BoxGeometry(w, h, l); if (rx) g.rotateX(rx); return g.translate(x || 0, y || 0, z || 0); };
  const cil = (a, b, h, x, y, z, n) => new T.CylinderGeometry(a, b, h, n || 8).translate(x || 0, y || 0, z || 0);
  function bola(r, x, y, z, s) { const g = new T.IcosahedronGeometry(r, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .16 * Math.sin(p.getX(i) * 5.1 + p.getY(i) * 3.7 + p.getZ(i) * 4.3 + (s || 0)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * .85, p.getZ(i) * k); } g.computeVertexNormals(); return g.translate(x, y, z); }
  function techoG(w, h, l, y) { const s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); const g = new T.ExtrudeGeometry(s, { depth: l, bevelEnabled: false }); return g.translate(0, y, -l / 2); }
  function crearObjetos() {
    const m = new T.MeshLambertMaterial({ vertexColors: true });
    const moldes = {
      arbol: [unir([[cil(.28, .5, 3.4, 0, 1.7, 0, 6), "#6b5340"], [bola(2.5, 0, 5, 0, 1), "#8fae78"], [bola(1.9, 1.5, 4.3, .6, 2), "#7f9f69"], [bola(1.8, -1.3, 4.4, -.7, 3), "#86a670"]]), 700],
      alamo: [unir([[cil(.2, .32, 2, 0, 1, 0, 6), "#6b5340"], [bola(1.25, 0, 3.4, 0, 1).scale(1, 1.9, 1), "#83a36d"]]), 500],
      casa: [unir([[caja(9, 3.4, 6.4, 0, 1.7, 0), "#ece6d8"], [techoG(7.4, 2.2, 9.8, 3.4).rotateY(Math.PI / 2), "#9c5540"], [caja(1.3, 2.2, .1, 1.4, 1.1, 3.22), "#5d4634"], [caja(1.5, 1.1, .1, -1.8, 1.9, 3.22), "#44596a"], [caja(1.5, 1.1, .1, 3.3, 1.9, 3.22), "#44596a"]]), 160],
      galpon: [unir([[caja(12, 5, 18, 0, 2.5, 0), "#b4573f"], [techoG(13, 3, 18.8, 5), "#c9ccc9"], [caja(4.6, 4, .1, 0, 2, 9.05), "#efe9dc"]]), 60],
      silo: [unir([[cil(2.6, 2.6, 9, 0, 4.5, 0, 14), "#c7cbcc"], [new T.ConeGeometry(2.8, 1.8, 14).translate(0, 9.9, 0), "#a9aeb0"], [cil(2.6, 2.6, 7, 6, 3.5, 0, 14), "#bfc4c5"], [new T.ConeGeometry(2.8, 1.8, 14).translate(6, 7.9, 0), "#a3a8aa"]]), 60],
      fardo: [unir([[cil(1, 1, 1.5, 0, 0, 0, 12).rotateZ(Math.PI / 2).translate(0, 1, 0), "#d9bd72"]]), 400],
      poste: [unir([[cil(.13, .17, 9, 0, 4.5, 0, 5), "#6a5a4b"], [caja(2.6, .16, .16, 0, 8.3, 0), "#6a5a4b"]]), 420],
      molino: [unir([[cil(.12, .5, 10, 0, 5, 0, 4), "#9aa3a8"], ...Array.from({ length: 10 }, (_, i) => [caja(.5, 1.7, .06, 0, 1.2, 0).rotateZ(i * .628).translate(0, 10.2, .4), "#d5dadd"]), [caja(.08, .9, 1.7, 0, 10.2, -1.2), "#c4503a"]]), 60],
      cartel: [unir([[cil(.08, .08, 3, -1.8, 1.5, 0, 5), "#8b8f92"], [cil(.08, .08, 3, 1.8, 1.5, 0, 5), "#8b8f92"], [caja(5, 1.7, .12, 0, 3.4, 0), "#1c6b46"]]), 30]
    };
    for (const k in moldes) { const [g, n] = moldes[k], im = new T.InstancedMesh(g, m, n); im.frustumCulled = false; im.count = 0; im.max = n; escena.add(im); objetos[k] = im; }
  }
  const azar = (x, y, k) => { let h = Math.imul(x * 374761393 + y * 668265263 + k * 982451653 | 0, 1274126177); h = Math.imul(h ^ h >>> 15, 2246822519); return ((h ^ h >>> 13) >>> 0) / 4294967296; };
  const M = new T.Matrix4(), Q = new T.Quaternion(), E3 = new T.Euler(), P3 = new T.Vector3(), S3 = new T.Vector3();
  function poner(k, x, z, giro, tam, yk) { const o = objetos[k]; if (o.count >= o.max) return; M.compose(P3.set(x, 0, z), Q.setFromEuler(E3.set(0, giro, 0)), S3.set(tam, tam * (yk || 1), tam)); o.setMatrixAt(o.count++, M); }
  function poblar(px, pz) {
    const cx = Math.floor(px / 200), cz = Math.floor(pz / 200), clave = cx * 100003 + cz; if (clave === tamCel) return; tamCel = clave;
    for (const k in objetos) objetos[k].count = 0;
    // de adentro hacia afuera, para que lo cercano entre primero
    const orden = []; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) orden.push([i, j]); orden.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]);
    for (const [i, j] of orden) {
      const x = cx + i, z = cz + j, X = x * 200, Z = z * 200, r = k => azar(x, z, k);
      if (r(1) < .42) { const n = 4 + Math.floor(r(2) * 9), lado = r(3) < .5; for (let k = 0; k < n; k++) { const u = 18 + k * 164 / n, v = 100 + r(20 + k) * 8 - 4; poner(r(4) < .5 ? "arbol" : "alamo", X + (lado ? u : v), Z + (lado ? v : u), r(40 + k) * 6, .8 + r(60 + k) * .7); } }
      if (r(5) < .3) { const n = 3 + Math.floor(r(6) * 5), a = 30 + r(7) * 130, b = 30 + r(8) * 130; for (let k = 0; k < n; k++) poner("arbol", X + a + r(80 + k) * 26 - 13, Z + b + r(90 + k) * 26 - 13, r(70 + k) * 6, .8 + r(50 + k) * .8); }
      if (r(9) < .2) { const a = 20 + r(10) * 26, b = 30 + r(11) * 130; poner("casa", X + a, Z + b, r(12) < .5 ? 1.57 : 0, 1); if (r(13) < .6) poner("galpon", X + a + 24, Z + b + 14, r(12) < .5 ? 0 : 1.57, .9); if (r(14) < .5) poner("silo", X + a + 6, Z + b - 24, 0, 1); poner("molino", X + a + 18, Z + b - 12, r(15) * 6, 1); for (let k = 0; k < 4; k++) poner("arbol", X + a - 10 + k * 7, Z + b + 14, k, 1); }
      if (r(16) < .22) for (let k = 0; k < 9; k++) poner("fardo", X + 25 + r(100 + k) * 150, Z + 25 + r(110 + k) * 150, r(120 + k) * 3, 1.1);
      if (((x % 4) + 4) % 4 === 0) for (let k = 0; k < 5; k++) poner("poste", X + 8.5, Z + 20 + k * 40, 0, 1);
      if (((z % 4) + 4) % 4 === 0) for (let k = 0; k < 5; k++) poner("poste", X + 20 + k * 40, Z + 8.5, 1.57, 1);
    }
    // Pueblos: están donde están de verdad
    for (const p of pueblos) if (Math.hypot(p.x - px, p.z - pz) < 1500) {
      const n = Math.min(60, 14 + p.tam * 14); poner("cartel", p.x + 9, p.z + 95, 0, 1);
      for (let k = 0; k < n; k++) { const a = azar(k, n, 1) * 6.28, d = 14 + Math.sqrt(azar(k, n, 2)) * 90, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; const cer = v => Math.abs(v - Math.round(v / 200) * 200); if (cer(x) < 14 || cer(z) < 14) continue; poner(k % 7 === 3 ? "galpon" : k % 11 === 5 ? "silo" : "casa", x, z, Math.floor(azar(k, n, 3) * 4) * 1.57, .85 + azar(k, n, 4) * .3); if (k % 2) poner("arbol", x + 8, z + 5, k, 1); }
    }
    for (const k in objetos) objetos[k].instanceMatrix.needsUpdate = true;
  }
  function paisaje(id) {
    const p = PAISAJES[id] || PAISAJES.pampa; uSuelo.uA.value.set(p.a); uSuelo.uB.value.set(p.b); uSuelo.uD.value.set(p.d); tamCel = -1;
  }

  // ---------- Vehículo ----------
  function vehiculo(tipo, equipo) {
    if (auto) escena.remove(auto);
    for (const b of bolts) escena.remove(b.m); bolts = []; flashes = []; // no quedan rayos de la partida anterior
    auto = new T.Group(); ruedas = []; const lam = (c, e) => new T.MeshLambertMaterial({ color: c, emissive: e || 0 });
    const chapa = lam(tipo.color), vidrio = lam("#1e2c38"), negro = lam("#24272a"), metal = lam("#9aa1a6");
    const pon = (g, m) => { const o = new T.Mesh(g, m); auto.add(o); return o; };
    // Perfil lateral del vehículo, estirado a lo ancho (el frente mira hacia -z)
    const perfil = (pts, an, m, y) => { const s = new T.Shape(); pts.forEach(([a, b], i) => i ? s.lineTo(a, b) : s.moveTo(a, b)); const g = new T.ExtrudeGeometry(s, { depth: an - .16, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 2 }); g.translate(0, y || 0, -(an - .16) / 2); g.rotateY(Math.PI / 2); return pon(g, m); };
    let largo = 4.4, rad = .38, an = 1.9, cab, techo;
    if (tipo.id === "auto") { perfil([[-2.1, .45], [2.1, .45], [2.15, .85], [1.2, 1.02], [-2, 1.08], [-2.15, .8]], an, chapa); perfil([[-1.6, 1.05], [1.05, 1], [.35, 1.55], [-1.05, 1.58]], 1.62, vidrio); pon(caja(1.5, .07, 1.35, 0, 1.64, .35), chapa); techo = 1.68; }
    else if (tipo.id === "camioneta") { rad = .5; an = 2.05; largo = 5; perfil([[-2.4, .7], [2.4, .7], [2.45, 1.2], [1.35, 1.36], [-2.4, 1.36]], an, chapa); perfil([[-.7, 1.35], [1.3, 1.35], [.7, 1.98], [-.6, 2]], 1.8, vidrio); pon(caja(1.7, .08, 1.35, 0, 2.05, -.02), chapa); pon(caja(1.7, .1, 1.7, 0, 1.4, 1.5), negro); pon(caja(2, .12, .12, 0, .75, -2.55), negro); techo = 2.1; }
    else if (tipo.id === "furgon") { an = 2.1; largo = 5.4; rad = .42; perfil([[-2.6, .5], [2.6, .5], [2.65, 1.1], [1.9, 1.35], [1.3, 2.4], [-2.6, 2.45]], an, chapa); perfil([[1.75, 1.4], [1.98, 1.36], [1.45, 2.2], [1.1, 2.2]], 1.95, vidrio); pon(caja(2.16, .22, 3.6, 0, 1.25, .7), lam("#1f5fae")); pon(caja(2.17, .5, .9, 0, 1.85, -.75), vidrio); techo = 2.52; }
    else { an = 2.4; largo = 5.4; rad = .55; perfil([[-2.6, .3], [2.5, .3], [2.75, .75], [2, 1.35], [1.1, 2.15], [-1.9, 2.2], [-2.75, 1.2]], an, chapa); perfil([[1.35, 1.75], [1.75, 1.42], [1.2, 1.98], [1, 1.98]], 2.1, vidrio); pon(caja(2.52, .32, .8, 0, 1.75, -.35), vidrio); pon(caja(2.52, .32, .8, 0, 1.75, .8), vidrio); for (const s of [-1, 1]) pon(caja(.1, .5, 4.4, s * 1.26, .45, 0), negro); techo = 2.27; }
    const gr = new T.CylinderGeometry(rad, rad, .3, 18).rotateZ(Math.PI / 2), gl = new T.CylinderGeometry(rad * .55, rad * .55, .32, 10).rotateZ(Math.PI / 2);
    for (const z of [-largo * .32, largo * .3]) for (const x of [-1, 1]) { const g = new T.Group(), a = new T.Mesh(gr, negro), b = new T.Mesh(gl, metal); g.add(a, b); g.position.set(x * (an / 2 - .08), rad, z); g.delante = z < 0; auto.add(g); ruedas.push(g); }
    const fl = new T.MeshBasicMaterial({ color: "#fff3cf" }), ft = new T.MeshBasicMaterial({ color: "#c81e1e" });
    for (const s of [-1, 1]) { pon(caja(.34, .16, .08, s * an * .34, .82 + (rad - .38), -largo / 2 + (tipo.id === "blindado" ? -.12 : .04)), fl); pon(caja(.3, .18, .08, s * an * .36, .85 + (rad - .38), largo / 2 + (tipo.id === "blindado" ? .05 : 0)), ft); }
    const lleva = id => equipo.includes(id);
    if (equipo.length) pon(caja(an * .7, .06, .1, 0, techo + .06, -.3), negro), pon(caja(an * .7, .06, .1, 0, techo + .06, .5), negro);
    if (lleva("radar")) { const g = new T.Group(), d = new T.Mesh(new T.SphereGeometry(.62, 16, 8, 0, 6.283, 0, 1.15).rotateX(-Math.PI / 2 + .3), new T.MeshLambertMaterial({ color: "#e8ebee", side: T.DoubleSide })); d.position.set(0, .75, .35); g.add(d, new T.Mesh(cil(.1, .14, .7, 0, .35, 0), metal)); g.position.set(0, techo, .6); auto.add(g); auto.plato = g; }
    if (lleva("estacion")) { pon(cil(.03, .03, 1.1, an * .32, techo + .55, -.3), metal); const g = new T.Group(); for (let k = 0; k < 3; k++) g.add(new T.Mesh(caja(.34, .03, .03, .17, 0, 0).rotateY(k * 2.09), metal), new T.Mesh(new T.SphereGeometry(.08, 8, 6).translate(.36, 0, 0).rotateY(k * 2.09), negro)); g.position.set(an * .32, techo + 1.12, -.3); auto.add(g); auto.copas = g; }
    if (lleva("rayos")) { pon(cil(.02, .03, 1.7, -an * .34, techo + .85, .5), metal); pon(new T.SphereGeometry(.1, 10, 8).translate(-an * .34, techo + 1.75, .5), lam("#ffc83d", "#6b4e00")); }
    if (lleva("reja")) for (let k = -3; k <= 3; k++) pon(caja(.03, .03, 1.5, k * an * .1, techo + .12, -.6, .3), metal);
    if (lleva("globo") && tipo.id !== "blindado") pon(cil(.16, .16, .7, -an * .2, techo + .22, 1), lam("#e4572e"));
    // Sombra: una mancha suave debajo
    const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), gg = x.createRadialGradient(32, 32, 6, 32, 32, 32); gg.addColorStop(0, "rgba(0,0,0,.62)"); gg.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = gg; x.fillRect(0, 0, 64, 64);
    const so = new T.Mesh(new T.PlaneGeometry(an * 1.7, largo * 1.4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); so.position.y = .06; auto.add(so);
    // Haz de luz de los faros
    const hz = new T.Mesh(new T.PlaneGeometry(9, 26).rotateX(-Math.PI / 2).translate(0, .09, -15), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), color: "#ffe9b0", transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); 
    const c2 = document.createElement("canvas"); c2.width = c2.height = 64; const x2 = c2.getContext("2d"), g2 = x2.createRadialGradient(32, 40, 2, 32, 36, 30); g2.addColorStop(0, "#fff"); g2.addColorStop(1, "#000"); x2.fillStyle = g2; x2.fillRect(0, 0, 64, 64); hz.material.map = new T.CanvasTexture(c2);
    auto.add(hz); luces = hz; auto.techo = techo; escena.add(auto);
  }

  // ---------- Lluvia y granizo alrededor de la cámara ----------
  function crearLluvia() {
    const n = 2600, p = new Float32Array(n * 6), k = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z], i * 6); k[i * 2 + 1] = 1; }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setAttribute("cola", new T.BufferAttribute(k, 1));
    lluviaM = new T.LineSegments(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uCam: { value: new T.Vector3() }, uT: { value: 0 }, uV: { value: new T.Vector2() }, uK: { value: 0 }, uCol: { value: new T.Color("#dfe8ee") } },
      vertexShader: `attribute float cola; uniform vec3 uCam; uniform float uT,uK; uniform vec2 uV; varying float a; void main(){ vec3 L=vec3(56.,34.,56.); vec3 v=vec3(uV.x,-38.,uV.y); vec3 p=position*L+v*uT; p=mod(p-uCam+L*.5,L)-L*.5; float d=length(p.xz); a=(1.-cola*.9)*uK*smoothstep(28.,8.,d)*smoothstep(1.,4.,d)*.55; p+=uCam-v*cola*.045; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying float a; uniform vec3 uCol; void main(){ gl_FragColor=vec4(uCol,a); }` })); lluviaM.frustumCulled = false; escena.add(lluviaM);
    const m = 500, q = new Float32Array(m * 3); for (let i = 0; i < q.length; i++) q[i] = Math.random(); const h = new T.BufferGeometry(); h.setAttribute("position", new T.BufferAttribute(q, 3));
    granizoM = new T.Points(h, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uCam: { value: new T.Vector3() }, uT: { value: 0 }, uK: { value: 0 }, uPx: { value: 1 } },
      vertexShader: `uniform vec3 uCam; uniform float uT,uK,uPx; varying float a; void main(){ vec3 p=position; vec2 q=mod(p.xz*44.-uCam.xz+22.,44.)-22.+uCam.xz; float f=fract(p.y+uT*(1.25+p.x*.3)); float y=f<.8?20.*(1.-f/.8):sin((f-.8)/.2*3.14)*1.3; a=step(p.y*.97+.01,uK); vec4 v=viewMatrix*vec4(q.x,y+.08,q.y,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(uPx*.24/-v.z,1.,26.); }`,
      fragmentShader: `varying float a; void main(){ vec2 c=gl_PointCoord-.5; float d=length(c); if(d>.5||a<.5) discard; gl_FragColor=vec4(vec3(.93,.96,1.)*(1.-d*.7-c.y*-.3),.95); }` })); granizoM.frustumCulled = false; escena.add(granizoM);
  }

  // ---------- Embudo ----------
  function crearEmbudo() {
    const g = new T.CylinderGeometry(1, 1, 1, 40, 44, true).translate(0, .5, 0);
    embudo = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { ...{ uSol: uCielo.uSol, uOsc: uCielo.uOsc, uRuido: uCielo.uRuido, uT: uCielo.uT }, uK: { value: 0 }, uH: { value: 90 }, uNie: uSuelo.uNie, uLl: { value: 0 } },
      vertexShader: `uniform float uT,uK,uH; varying vec3 vq; varying float vy,vf,vd; void main(){ float y=position.y; float baja=1.-uK; float yy=max(y,baja); float r=mix(5.,46.,pow(yy,1.9))*(.5+.5*uK); r*=1.+.08*sin(yy*17.-uT*5.); vec2 o=vec2(sin(uT*.45+yy*2.6),cos(uT*.37+yy*2.1))*16.*(1.-yy)*(yy+.25); vec3 p=vec3(position.x*r+o.x,yy*uH,position.z*r+o.y); vq=vec3(atan(position.x,position.z)*.4775+uT*.55+yy*.7,yy*1.5-uT*.05,.2); vy=yy; vec4 w=modelViewMatrix*vec4(p,1.); vec3 n=normalize(normalMatrix*vec3(position.x,.2,position.z)); vf=abs(dot(n,normalize(-w.xyz))); vd=length(w.xyz); gl_Position=projectionMatrix*w; }`,
      fragmentShader: `precision highp sampler3D; uniform sampler3D uRuido; uniform float uK,uNie,uLl; varying vec3 vq; varying float vy,vf,vd; ${CIELO} void main(){ float n=texture(uRuido,vq).r*.6+texture(uRuido,vq*vec3(2.,2.3,1.)).g*.4; float a=smoothstep(.05,.6,vf)*smoothstep(.12,.5,n+.18)*smoothstep(0.,.06,uK)*.93*(1.-smoothstep(.93,1.,vy)); vec3 h=horizonte(); vec3 c=mix(h*vec3(.42,.36,.29),h*vec3(.27,.31,.36),smoothstep(0.,.35,vy))*(.6+n*.75); float f=1.-exp(-pow(vd*uNie,2.)); c=mix(c,h*.75,f*.8); gl_FragColor=vec4(c,a*(1.-f*.7)*(1.-uLl*.6)); }` }));
    embudo.visible = false; embudo.frustumCulled = false; escena.add(embudo);
    const n = 130, p = new Float32Array(n * 3); for (let i = 0; i < p.length; i++) p[i] = Math.random(); const h = new T.BufferGeometry(); h.setAttribute("position", new T.BufferAttribute(p, 3));
    polvo = new T.Points(h, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uSol: uCielo.uSol, uOsc: uCielo.uOsc, uT: uCielo.uT, uK: { value: 0 }, uPx: { value: 1 } },
      vertexShader: `uniform float uT,uK,uPx; varying float a; void main(){ vec3 q=position; float g=q.x*6.283+uT*(1.6+q.z); float r=6.+q.y*34.; vec4 v=modelViewMatrix*vec4(cos(g)*r,1.+q.z*q.z*24.,sin(g)*r,1.); a=uK*(1.-q.y*.6)*.32; gl_Position=projectionMatrix*v; gl_PointSize=clamp(uPx*(16.+q.z*16.)/-v.z,1.,300.); }`,
      fragmentShader: `varying float a; ${CIELO} void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(horizonte()*vec3(.58,.47,.35),a*smoothstep(1.,.1,d)); }` })); polvo.visible = false; polvo.frustumCulled = false; escena.add(polvo);
  }

  // ---------- Dron y humo del vehículo roto ----------
  let dronM, helices = [], humo;
  function crearDron() {
    const gris = new T.MeshLambertMaterial({ color: "#e9ecef", emissive: "#333333" }), negro = new T.MeshLambertMaterial({ color: "#1d2023" });
    dronM = new T.Group(); dronM.add(new T.Mesh(caja(1.1, .42, 1.4), gris), new T.Mesh(caja(.4, .35, .35, 0, -.3, -.55), negro), new T.Mesh(caja(.3, .12, .1, 0, 0, .72), new T.MeshBasicMaterial({ color: "#ff3b30" })));
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const brazo = new T.Mesh(caja(1.3, .1, .14), negro); brazo.position.set(x * .75, .1, z * .75); brazo.rotation.y = -x * z * .785; dronM.add(brazo);
      const h = new T.Mesh(caja(1.25, .03, .12), negro); h.position.set(x * 1.2, .3, z * 1.2); dronM.add(h); helices.push(h);
    }
    dronM.visible = false; escena.add(dronM);
  }
  function crearHumo() {
    const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, "rgba(70,70,70,.8)"); g.addColorStop(1, "rgba(70,70,70,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    humo = new T.Group();
    for (let i = 0; i < 12; i++) humo.add(new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })));
    humo.visible = false; escena.add(humo);
  }
  function moverHumo(a, t) {
    humo.visible = !!a && a.danio > .45; if (!humo.visible) return;
    const fx = -Math.sin(a.giro), fz = -Math.cos(a.giro);
    humo.children.forEach((s, i) => {
      const k = (t * .5 + i / 12) % 1;
      s.position.set(a.x + fx * (1.8 - k * 5) + Math.sin(i * 7 + t) * k, 1.5 + k * 5, a.z + fz * (1.8 - k * 5)); s.scale.setScalar(.8 + k * 3.5); s.material.opacity = (1 - k) * Math.min(1, (a.danio - .45) * 3);
    });
  }

  // ---------- Rayos ----------
  function quebrado(a, b, des, n) { // parte una línea al medio muchas veces y corre cada punto
    let p = [a, b]; for (let k = 0; k < n; k++) { const q = [p[0]]; for (let i = 1; i < p.length; i++) { const u = p[i - 1], v = p[i]; q.push(u.clone().add(v).multiplyScalar(.5).add(new T.Vector3((Math.random() - .5) * des, (Math.random() - .5) * des * .4, (Math.random() - .5) * des)), v); } p = q; des *= .55; } return p;
  }
  function rayo(x, z, base, aTierra) {
    const alto = base + 60 + Math.random() * 100, f = { x, y: aTierra ? base * .95 : base + 120 + Math.random() * 500, z, w: 1.2 + Math.random() * .8, t: 0 }; flashes.unshift(f); flashes.length = Math.min(flashes.length, MAXF);
    if (!aTierra) return null;
    const lejos = Math.hypot(x - camara.position.x, z - camara.position.z) > 2200; // de lejos, menos quiebres: si no, se ve un garabato
    const pie = new T.Vector3(x, 0, z), cima = new T.Vector3(x + (Math.random() - .5) * 90, alto, z + (Math.random() - .5) * 90), tr = [[quebrado(cima, pie, alto * (lejos ? .24 : .34), lejos ? 4 : 6), 1]];
    for (let k = 0; k < (lejos ? 2 : 5); k++) { const l = tr[0][0], i = Math.floor(l.length * (.15 + Math.random() * .55)), o = l[i], y = o.y * (.25 + Math.random() * .5); tr.push([quebrado(o, new T.Vector3(o.x + (Math.random() - .5) * alto * .8, y, o.z + (Math.random() - .5) * alto * .8), alto * .16, lejos ? 2 : 4), .38]); }
    const P = [], cam = camara.position, u = new T.Vector3(), v = new T.Vector3(), l = new T.Vector3();
    for (const [pts, g] of tr) for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = a.distanceTo(cam), an = Math.min(2.4, Math.max(.35, d * .0014)) * g * (1 - .3 * i / pts.length); u.subVectors(b, a); v.subVectors(a, cam); l.crossVectors(u, v).normalize().multiplyScalar(an); P.push(a.x - l.x, a.y - l.y, a.z - l.z, a.x + l.x, a.y + l.y, a.z + l.z, b.x + l.x, b.y + l.y, b.z + l.z, a.x - l.x, a.y - l.y, a.z - l.z, b.x + l.x, b.y + l.y, b.z + l.z, b.x - l.x, b.y - l.y, b.z - l.z); }
    const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(P, 3));
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: "#f1edff", transparent: true, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.frustumCulled = false; escena.add(m);
    const b = { m, t: 0, dura: .65, x, z, alto, f, d: Math.hypot(x - camara.position.x, z - camara.position.z) }; bolts.push(b); return b;
  }
  const brillo = t => t < .06 ? 1 : t < .12 ? .35 : t < .2 ? .95 : t < .27 ? .4 : t < .34 ? .8 : Math.max(0, .8 - (t - .34) * 2.4);

  // ---------- Actualizar y dibujar ----------
  const color = new T.Color();
  function actualizar(e, dt) {
    const c = uCielo, L = e.lista; c.uT.value = e.t; c.uSol.value.set(e.sol.x, e.sol.y, e.sol.z).normalize(); c.uBase.value = e.base; c.uTecho.value = e.techo; c.uDir.value.set(e.dir.x, e.dir.z); c.uN.value = Math.min(MAXC, L.length);
    for (let i = 0; i < MAXC; i++) if (L[i]) { c.uC.value[i].set(L[i].x, L[i].z, L[i].radio, L[i].fuerza); c.uGiro.value[i] = L[i].giro; }
    c.uOsc.value += (e.sombra - c.uOsc.value) * Math.min(1, dt * 1.5 + (e.salto ? 1 : 0)); c.uLluvia.value = e.lluvia; c.uVerde.value = e.verde;
    let fl = 0;
    for (const f of flashes) f.t += dt; flashes = flashes.filter(f => f.t < .7);
    for (let i = 0; i < MAXF; i++) { const f = flashes[i]; if (f) { const w = f.w * brillo(f.t); c.uF.value[i].set(f.x, f.y, f.z, w); fl += w * Math.exp(-Math.hypot(f.x - camara.position.x, f.z - camara.position.z) / 700); } else c.uF.value[i].w = 0; }
    uSuelo.uFl.value = Math.min(1, fl);
    for (const b of bolts) { b.t += dt; b.m.material.opacity = brillo(b.t) * (1 - e.lluvia * .4); } bolts = bolts.filter(b => { if (b.t < 1.1) return true; escena.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); return false; });
    // El mismo color de horizonte que usa el cielo, para la niebla de los objetos
    const a = c.uSol.value.y, s = (x, y, v) => { const k = Math.max(0, Math.min(1, (v - x) / (y - x))); return k * k * (3 - 2 * k); }, d = s(.03, .38, a), k = s(-.16, .07, a), o = 1 - .5 * c.uOsc.value, mz = (x, y, t) => x + (y - x) * t;
    const hr = mz(.05, mz(.97, .70, d), k) * o, hg = mz(.065, mz(.58, .80, d), k) * o, hb = mz(.12, mz(.33, .88, d), k) * o, w = e.lluvia;
    niebla.color.setRGB(hr * mz(1, .62, w), hg * mz(1, .68, w), hb * mz(1, .72, w)); niebla.density = uSuelo.uNie.value = .00016 + .0052 * Math.pow(e.lluvia, 1.6);
    const sc = s(-.08, .06, a), t = s(.02, .4, a), ss = Math.max(0, a * .75 + .3) * sc * (1 - .85 * c.uOsc.value);
    sol.color.setRGB(1, mz(.42, .95, t), mz(.16, .86, t)); sol.intensity = ss * 1.1; sol.position.copy(camara.position).addScaledVector(c.uSol.value, 100); sol.target.position.copy(camara.position);
    hemi.color.setRGB(hr + .06, hg + .06, hb + .08); hemi.groundColor.setRGB(hr * .5, hg * .45, hb * .35); hemi.intensity = .85 + fl * 1.6;
    if (auto && e.auto) {
      auto.position.set(e.auto.x, e.auto.y || 0, e.auto.z); auto.rotation.set(e.auto.cabeceo || 0, e.auto.giro, e.auto.rolido || 0, "YXZ"); luces.material.opacity = (1 - s(.0, .3, a) * (1 - e.sombra) * .9) * .5 * (e.lluvia > .1 || a < .12 || e.sombra > .5 ? 1 : 0);
      for (const r of ruedas) { r.children.forEach(x => x.rotation.x -= e.auto.vel * dt / .42); if (r.delante) r.rotation.y = e.auto.volante * .45; }
      if (auto.plato) auto.plato.rotation.y += dt * 2.2; if (auto.copas) auto.copas.rotation.y += dt * (2 + e.viento * 16);
    }
    moverHumo(e.auto, e.t);
    dronM.visible = !!e.dron; if (e.dron) { dronM.position.set(e.dron.x, e.dron.y, e.dron.z); dronM.rotation.set(-e.dron.v * .0012, e.dron.giro, 0, "YXZ"); for (const h of helices) h.rotation.y += dt * 40; }
    const em = e.embudo; embudo.visible = polvo.visible = !!em; if (em) { const ancho = .6 + em.ef * .4; embudo.scale.set(ancho, 1, ancho); polvo.scale.set(ancho, 1, ancho); embudo.position.set(em.x, 0, em.z); polvo.position.copy(embudo.position); embudo.material.uniforms.uK.value = em.k; embudo.material.uniforms.uH.value = e.base * .8; embudo.material.uniforms.uLl.value = e.lluvia; polvo.material.uniforms.uK.value = Math.max(0, em.k * 4 - 3); }
    lluviaM.visible = e.lluvia > .03; const ul = lluviaM.material.uniforms; ul.uT.value = e.t; ul.uK.value = Math.min(1, e.lluvia * 1.5); ul.uV.value.set(e.dir.x * 16, e.dir.z * 16); ul.uCol.value.setRGB(hr * .9 + .18, hg * .9 + .18, hb * .9 + .2);
    granizoM.visible = e.granizo > .02; granizoM.material.uniforms.uK.value = e.granizo; granizoM.material.uniforms.uT.value = e.t;
    globoM.visible = !!e.globo; if (e.globo) globoM.position.set(e.globo.x, e.globo.y, e.globo.z);
    poblar(camara.position.x, camara.position.z); suelo.position.set(Math.round(camara.position.x / 100) * 100, 0, Math.round(camara.position.z / 100) * 100);
  }
  // sinAuto: oculta el vehículo (cuando la cámara está en el techo). Al sacar fotos también se oculta el dron.
  function dibujar(sinAuto, sinDron) {
    camara.updateMatrixWorld(); uCielo.uCam.value.copy(camara.position); uCielo.uInvP.value = camara.projectionMatrixInverse; uCielo.uMundo.value = camara.matrixWorld;
    lluviaM.material.uniforms.uCam.value.copy(camara.position); granizoM.material.uniforms.uCam.value.copy(camara.position);
    const px = R.domElement.height * .5 / Math.tan(camara.fov * Math.PI / 360); granizoM.material.uniforms.uPx.value = polvo.material.uniforms.uPx.value = px;
    if (auto) auto.visible = !sinAuto;
    const d = dronM.visible, h = humo.visible; if (sinDron) dronM.visible = false; if (sinAuto) humo.visible = false;
    R.setRenderTarget(rt); R.render(quadEscena, quadCam); R.setRenderTarget(null); R.clear(); R.render(escena, camara);
    dronM.visible = d; humo.visible = h;
  }
  // Foto: dibuja las nubes con más detalle y copia el centro de la pantalla en 16:9
  function foto(rayoReciente, conAuto) {
    if (rayoReciente) { rayoReciente.m.material.opacity = 1; const u = uCielo.uF.value[0]; u.set(rayoReciente.f.x, rayoReciente.f.y, rayoReciente.f.z, 1.3); uSuelo.uFl.value = Math.max(uSuelo.uFl.value, .3); }
    const pasos = uCielo.uPasos.value; medirCielo(Math.max(escala, .62)); uCielo.uPasos.value = 109; dibujar(!conAuto, true); uCielo.uPasos.value = pasos; medirCielo();
    const s = R.domElement, c = document.createElement("canvas"); c.width = 1280; c.height = 720; const k = Math.min(s.width / 16, s.height / 9), w = k * 16, h = k * 9;
    c.getContext("2d").drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, 0, 0, 1280, 720); return c;
  }
  return { iniciar, medir, adaptar, paisaje, vehiculo, rayo, actualizar, dibujar, foto, get camara() { return camara; }, get rayosVivos() { return bolts; }, get techoAuto() { return auto ? auto.techo : 2; }, set pueblos(p) { pueblos = p; tamCel = -1; }, get escala() { return escala; } };
})();
