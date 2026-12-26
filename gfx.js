// เครื่องยนต์ภาพ: วัสดุ PBR, แผนที่แสงไฟถนน, ห้องหลังกระจก, เงาสะท้อนพื้นเปียก, แสงฟุ้ง และการเกรดสี
const GFX = (() => {
  const T = THREE, X = { LM: 300, u: { t: { value: 0 }, wet: { value: .55 }, rain: { value: 0 }, lm: { value: null }, refl: { value: null }, reflM: { value: new T.Matrix4() }, reflOn: { value: 0 }, fogC: { value: new T.Color() }, fogN: { value: 40 }, fogF: { value: 300 } } }, U = X.u;
  const lin = c => new T.Color(c).convertSRGBToLinear();
  X.lin = lin;
  const NOISE = `
  float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){return vn(p)*.5+vn(p*2.1+7.3)*.28+vn(p*4.3+1.7)*.15+vn(p*9.1)*.07;}
  uniform sampler2D uLM;uniform float uT,uWet,uRain;varying vec3 vWP;varying vec3 vWN;
  vec3 lampAt(vec3 p,vec3 n){vec3 l=texture2D(uLM,vec2(.5+p.x/600.,.5-p.z/600.)).rgb;l=l*l*2.1;float h=exp(-max(p.y-4.5,0.)*.17);return l*h*(n.y>0.?mix(.6,1.,n.y):mix(.6,.3,-n.y));}`;
  const VH = `#include <common>\nvarying vec3 vWP;varying vec3 vWN;`, VB = `#include <begin_vertex>
  vec4 wp_=vec4(transformed,1.);vec3 wn_=objectNormal;
  #ifdef USE_INSTANCING
  wp_=instanceMatrix*wp_;wn_=mat3(instanceMatrix)*wn_;
  #endif
  wp_=modelMatrix*wp_;vWP=wp_.xyz;vWN=normalize(mat3(modelMatrix)*wn_);`;
  const bind = s => { s.uniforms.uLM = U.lm; s.uniforms.uT = U.t; s.uniforms.uWet = U.wet; s.uniforms.uRain = U.rain; };

  // วัสดุหลัก: สี ความหยาบ โลหะ และการเปล่งแสง มาจากจุดยอด
  X.uber = (o = {}, kind = '') => { const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...o }); m.onBeforeCompile = s => { bind(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', VH + 'attribute vec3 pbr;varying vec3 vPbr;').replace('#include <begin_vertex>', VB + 'vPbr=pbr;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE + 'varying vec3 vPbr;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 wn=normalize(vWN);vec2 q=abs(wn.y)>.6?vWP.xz:abs(wn.x)>.5?vWP.zy:vWP.xy;float rgh=vPbr.x;
      if(rgh>.75&&vPbr.z<.01){float g=fbm(q*.45),s1=fbm(vec2(q.x*2.6,q.y*.16));diffuseColor.rgb*=(.66+.55*g)*(abs(wn.y)<.5?mix(1.,.62+.6*s1,.7):1.);diffuseColor.rgb*=.93+.14*vn(q*14.);
        ${kind === 'veh' ? '' : 'if(abs(wn.y)<.5)diffuseColor.rgb*=mix(.5,1.,smoothstep(0.,1.8,vWP.y));'}}
      ${kind === 'tile' ? `{vec2 t=vWP.xz/.62;vec2 f=abs(fract(t)-.5);float ln=smoothstep(.44,.49,max(f.x,f.y));float id=h21(floor(t));diffuseColor.rgb*=(.8+.32*id)*(1.-.55*ln);rgh=mix(.88,.42,uWet*fbm(vWP.xz*.6));}` : ''}
      ${kind === 'curb' ? `{float a=step(.5,fract((vWP.x+vWP.z)/4.));vec3 c=a>.5?vec3(.52,.05,.04):vec3(.62,.61,.57);diffuseColor.rgb=c*(.5+.7*fbm(q*2.));}` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(rgh,.04,1.);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=vPbr.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vPbr.z+diffuseColor.rgb*lampAt(vWP,wn)*(1.-.65*vPbr.y);'); }; m.customProgramCacheKey = () => 'u' + kind + (o.alphaTest || '') + (o.map ? 'm' : ''); return m; };

  // ถนนและผิวน้ำ: พื้นขรุขระ แอ่งน้ำ และเงาสะท้อนของเมือง
  X.ground = water => { const m = new T.MeshStandardMaterial({ color: water ? 0x1d2420 : 0x24282b, roughness: 1, metalness: 0 }); m.onBeforeCompile = s => { bind(s); s.uniforms.uRefl = U.refl; s.uniforms.uReflM = U.reflM; s.uniforms.uReflOn = U.reflOn;
    s.vertexShader = s.vertexShader.replace('#include <common>', VH + 'uniform mat4 uReflM;varying vec4 vR;').replace('#include <begin_vertex>', VB + 'vR=uReflM*wp_;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE + `uniform sampler2D uRefl;uniform float uReflOn;varying vec4 vR;float gW;vec3 gN;
      float ht(vec2 p){return ${water ? 'vn(p*1.1+uT*vec2(.5,.3))*.5+vn(p*2.3-uT*vec2(.4,.6))*.3+vn(p*5.+uT*.9)*.12*(.4+uRain)' : 'fbm(p*7.)*.5+vn(p*22.)*.5'};}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 p=vWP.xz;float e=${water ? '.12' : '.03'};float a0=ht(p);gN=normalize(vec3((a0-ht(p+vec2(e,0.)))*${water ? '.5' : '.55'},1.,(a0-ht(p+vec2(0.,e)))*${water ? '.5' : '.55'}));
      ${water ? 'gW=1.;diffuseColor.rgb*=.8+.5*fbm(p*.08);' : `float big=fbm(p*.11),pud=smoothstep(.50,.60,fbm(p*.17+3.1)+uWet*.13);gW=clamp(mix(.34*uWet,1.,pud*smoothstep(.12,.6,uWet)),0.,1.);
      float patchy=step(.63,vn(floor(p/vec2(5.,3.))*3.7));diffuseColor.rgb*=(.72+.62*big)*(1.-.28*patchy)*(.86+.28*vn(p*30.));float cr=abs(fbm(p*.7+9.)-.5);diffuseColor.rgb*=mix(.55,1.,smoothstep(0.,.012,cr));
      diffuseColor.rgb*=mix(1.,.5,gW);gN=normalize(mix(gN,vec3(0.,1.,0.),gW*.93));`}
      if(uRain>.1){vec2 c=floor(p*1.6),f=fract(p*1.6)-.5;float r=h21(c),t=fract(uT*1.3+r*7.);float d=length(f-(vec2(h21(c+3.),h21(c+8.))-.5)*.5);float w=sin((d-t*.45)*48.)*smoothstep(.09,0.,abs(d-t*.45))*(1.-t);gN=normalize(gN+vec3(f.x,0.,f.y)*w*.9*uRain);}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.93,.13,gW);').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=diffuseColor.rgb*lampAt(vWP,vec3(0.,1.,0.));
      if(uReflOn>.5){vec3 V=normalize(cameraPosition-vWP);float F=.05+.95*pow(1.-max(dot(V,gN),0.),${water ? '4.2' : '3.6'});vec2 uv=vR.xy/vR.w+gN.xz*${water ? '.12' : '.22'};float b=mix(.05,.007,gW);vec3 r=vec3(0.);for(int i=-3;i<=3;i++){float k=float(i);r+=texture2D(uRefl,uv+vec2(sin(k*2.4)*b*.16,k*b)).rgb;}r/=7.;totalEmissiveRadiance+=min(r,vec3(5.))*F*gW*${water ? '.95' : '.92'};}`); }; m.customProgramCacheKey = () => 'g' + !!water; return m; };

  // หน้าต่างที่มองเห็นห้องข้างใน
  X.rooms = () => new T.ShaderMaterial({ uniforms: { uT: U.t, uFogC: U.fogC, uFogN: U.fogN, uFogF: U.fogF, uLM: U.lm }, side: T.DoubleSide,
    vertexShader: `attribute vec4 aW;varying vec2 vUv;varying vec4 vW;varying vec3 vD;varying vec3 vP;varying float vS;varying float vZ;
    void main(){vUv=uv;vW=aW;mat4 m=modelMatrix;
    #ifdef USE_INSTANCING
    m=modelMatrix*instanceMatrix;
    #endif
    vec4 w=m*vec4(position,1.);vP=w.xyz;mat3 r=mat3(normalize(m[0].xyz),normalize(m[1].xyz),normalize(m[2].xyz));vD=(w.xyz-cameraPosition)*r;vS=fract(sin(dot(m[3].xz,vec2(12.9,78.2))+aW.z*3.71)*43758.5);vec4 v=viewMatrix*w;vZ=-v.z;gl_Position=projectionMatrix*v;}`,
    fragmentShader: `uniform float uT,uFogN,uFogF;uniform vec3 uFogC;uniform sampler2D uLM;varying vec2 vUv;varying vec4 vW;varying vec3 vD;varying vec3 vP;varying float vS;varying float vZ;
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    void main(){vec2 sz=vW.xy;float shop=vW.w;vec3 d=normalize(vD);d.z=min(d.z,-.02);vec3 p=vec3(vUv*sz,0.);float D=shop>.5?5.5:3.;
    float tx=((d.x>0.?sz.x+(shop>.5?0.:.8):(shop>.5?0.:-.8))-p.x)/d.x,ty=((d.y>0.?sz.y+(shop>.5?.1:.5):(shop>.5?0.:-.8))-p.y)/d.y,tz=-D/d.z;tx=abs(d.x)<1e-4?99.:tx;ty=abs(d.y)<1e-4?99.:ty;float t=min(tz,min(tx,ty));vec3 q=p+d*t;
    float lit=shop>.5?1.:step(.52,fract(vS*7.13));float hue=fract(vS*3.7);vec3 lamp=shop>.5?mix(vec3(1.,.93,.8),vec3(.86,.96,1.),step(.45,hue)):mix(vec3(1.,.68,.36),vec3(.82,.93,1.),step(.62,hue));
    vec3 wall=mix(vec3(.75,.68,.55),mix(vec3(.5,.66,.6),vec3(.72,.55,.5),fract(vS*11.)),.6);vec3 c;
    if(t==tz){c=wall;if(shop>.5){vec2 s=vec2(q.x/.16,q.y/.46);vec2 id=floor(s),f=fract(s);float on=step(.12,f.y)*step(f.y,.42+.45*h(id+vS))*step(.08,f.x)*step(q.y,2.35);vec3 pc=.35+.65*cos(6.28*(h(id*vec2(.7,1.3)+vS*9.)+vec3(0.,.33,.67)));c=mix(vec3(.62,.6,.55)*(f.y<.1?1.2:.5),pc,on);if(q.y>2.35)c=mix(vec3(.9),vec3(.75,.1,.1),step(.4,hue));}else{float fr=step(abs(q.x-sz.x*.6),.32)*step(abs(q.y-sz.y*.62),.24);c=mix(c,vec3(.2,.25,.3)+.4*h(floor(q.xy*7.)),fr);}}
    else if(t==tx){c=wall*.72;if(shop>.5){vec2 s=vec2(q.z/.2,q.y/.46);vec2 id=floor(s),f=fract(s);c=mix(c,.3+.6*cos(6.28*(h(id+vS*3.)+vec3(0.,.33,.67))),step(.12,f.y)*step(f.y,.8)*step(q.y,2.));}}
    else c=d.y>0.?vec3(.82)+step(abs(q.x-sz.x*.5),.12)*2.4:vec3(.5,.45,.4)*(shop>.5?.8+.3*step(.5,fract(floor(q.x*1.6)*.5+floor(q.z*1.6)*.5)):.7);
    float fall=1.1/(1.+.05*dot(q-vec3(sz.x*.5,sz.y,-D*.5),q-vec3(sz.x*.5,sz.y,-D*.5)));vec3 col=c*c*lamp*fall*lit*(shop>.5?1.55:1.15);
    if(shop<.5){float cu=step(.3,fract(vS*5.3));float w=cu*(.18+.5*fract(vS*17.));float e=min(vUv.x,1.-vUv.x);if(e<w*.5){float fold=.72+.28*sin(vUv.x*sz.x*38.);col=mix(vec3(.55,.42,.3),vec3(.4,.5,.52),hue)*fold*lamp*lit*.5+vec3(.012,.016,.02)*fold;}}
    if(shop>.5){float ped=step(abs(p.x+d.x*1.2-sz.x*fract(vS*9.)),.24)*step(p.y+d.y*1.2,1.15);col=mix(col,vec3(.05,.045,.05),ped*.92);}
    float F=.04+.96*pow(1.-clamp(-d.z,0.,1.),4.);vec3 r=reflect(d,vec3(0.,0.,1.));vec3 sky=mix(vec3(.2,.1,.055),vec3(.03,.055,.08),smoothstep(-.02,.45,r.y));vec3 lm=texture2D(uLM,vec2(.5+vP.x/600.,.5-vP.z/600.)).rgb;sky+=lm*lm*.5*step(r.y,.12);
    col+=sky*(F+.05);float fog=smoothstep(uFogN,uFogF,vZ);gl_FragColor=vec4(mix(col,uFogC,fog),1.);
#include <encodings_fragment>
}` });

  // ---------- เงาสะท้อน + แสงฟุ้ง + เกรดสี ----------
  const FS = `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;
  const pass = (f, u) => new T.ShaderMaterial({ vertexShader: FS, fragmentShader: 'varying vec2 v;' + f, uniforms: u, depthTest: false, depthWrite: false });
  X.Post = class {
    constructor(r) { this.r = r; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new T.Mesh(new T.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.s = new T.Scene(); this.s.add(this.q); this.mcam = new T.PerspectiveCamera(); this.y = 0;
      this.br = pass(`uniform sampler2D a;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);vec3 s=min(texture2D(a,v+o*px).rgb,vec3(14.));c+=s/(1.+max(s.r,max(s.g,s.b)));}c*=.25;c=c/(1.-min(max(c.r,max(c.g,c.b)),.95));float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,1.7,l);gl_FragColor=vec4(c,1.);}`, { a: { value: null }, px: { value: new T.Vector2() } });
      this.dn = pass(`uniform sampler2D a;uniform vec2 px;void main(){vec3 c=texture2D(a,v).rgb*4.;c+=texture2D(a,v+px).rgb+texture2D(a,v-px).rgb+texture2D(a,v+vec2(px.x,-px.y)).rgb+texture2D(a,v+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/8.,1.);}`, { a: { value: null }, px: { value: new T.Vector2() } });
      this.up = pass(`uniform sampler2D a,b;uniform vec2 px;uniform float k;void main(){vec3 c=vec3(0.);c+=texture2D(a,v+vec2(-2.,0.)*px).rgb+texture2D(a,v+vec2(2.,0.)*px).rgb+texture2D(a,v+vec2(0.,2.)*px).rgb+texture2D(a,v+vec2(0.,-2.)*px).rgb;c+=2.*(texture2D(a,v+px).rgb+texture2D(a,v-px).rgb+texture2D(a,v+vec2(px.x,-px.y)).rgb+texture2D(a,v+vec2(-px.x,px.y)).rgb);gl_FragColor=vec4(c/12.*k+texture2D(b,v).rgb,1.);}`, { a: { value: null }, b: { value: null }, px: { value: new T.Vector2() }, k: { value: 1 } });
      this.out = pass(`uniform sampler2D a,b;uniform float t,asp,ex,bl,dim;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
        vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
        void main(){vec2 d=v-.5;float r2=dot(d,d);vec2 o=d*r2*.006;vec3 c=vec3(texture2D(a,v+o).r,texture2D(a,v).g,texture2D(a,v-o).b);c+=texture2D(b,v).rgb*bl;c*=ex;float vg=1.-smoothstep(.22,.98,length(d*vec2(mix(1.,asp,.35),1.))*1.12)*.62;c*=vg;c=aces(c);
        float l=dot(c,vec3(.21,.71,.08));c=mix(c,c*vec3(.93,1.,1.07)+vec3(.002,.002,.007),(1.-smoothstep(0.,.45,l))*.75);c=mix(c,c*vec3(1.06,1.,.92),smoothstep(.45,1.,l)*.7);c=mix(vec3(l),c,1.1);c=pow(max(c,0.),vec3(.4545));c=mix(c,smoothstep(0.,1.,c),.22);c+=(h(v*917.+fract(t))-.5)*.022;gl_FragColor=vec4(c*dim,1.);}`, { a: { value: null }, b: { value: null }, t: U.t, asp: { value: 1 }, ex: { value: 1.25 }, bl: { value: .34 }, dim: { value: 1 } }); }
    size(w, h, q) { const gl2 = this.r.capabilities.isWebGL2, o = { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, stencilBuffer: false }; (this.rts || []).forEach(x => x.dispose()); this.main && this.main.dispose(); this.mir && this.mir.dispose(); this.mir = null;
      this.main = gl2 && q > 0 ? new T.WebGLMultisampleRenderTarget(w, h, o) : new T.WebGLRenderTarget(w, h, o); this.rts = []; this.ups = []; let a = w, b = h; for (let i = 0; i < (q > 1 ? 6 : 5); i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.rts.push(new T.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); if (i) this.ups.push(new T.WebGLRenderTarget(this.rts[i - 1].width, this.rts[i - 1].height, { ...o, depthBuffer: false })); } this.old && this.old.forEach(x => x.dispose()); this.old = this.ups;
      if (q > 1) { this.mir = new T.WebGLRenderTarget(Math.round(w * .5), Math.round(h * .5), o); U.refl.value = this.mir.texture; } U.reflOn.value = q > 1 ? 1 : 0; this.out.uniforms.asp.value = w / h; }
    blit(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.s, this.cam); }
    render(scene, cam, hide) { const r = this.r; if (this.mir) { const c = this.mcam, y = this.y; scene.updateMatrixWorld(); cam.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse); c.matrixAutoUpdate = false; const e = new T.Vector3().setFromMatrixPosition(cam.matrixWorld), f = new T.Vector3(0, 0, -1).transformDirection(cam.matrixWorld); e.y = 2 * y - e.y; f.y = -f.y; const u = new T.Vector3(0, 1, 0); c.position.copy(e); c.up.copy(u); c.lookAt(e.clone().add(f)); c.updateMatrix(); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrixWorld).invert();
        U.reflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
        // ตัดทุกอย่างที่อยู่ใต้ระนาบสะท้อน
        const pl = new T.Plane(new T.Vector3(0, 1, 0), -y).applyMatrix4(c.matrixWorldInverse), cp = new T.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), E = c.projectionMatrix.elements, qv = new T.Vector4((Math.sign(cp.x) + E[8]) / E[0], (Math.sign(cp.y) + E[9]) / E[5], -1, (1 + E[10]) / E[14]); cp.multiplyScalar(2 / cp.dot(qv)); E[2] = cp.x; E[6] = cp.y; E[10] = cp.z + .997; E[14] = cp.w;
        const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; const on = U.reflOn.value; U.reflOn.value = 0; const pu = scene.autoUpdate; scene.autoUpdate = false; r.setRenderTarget(this.mir); r.clear(); r.render(scene, c); scene.autoUpdate = pu; r.shadowMap.autoUpdate = au; U.reflOn.value = on; hide.forEach((o, i) => o.visible = vis[i]); }
      r.setRenderTarget(this.main); r.clear(); r.render(scene, cam); const R = this.rts; let u = this.br.uniforms; u.a.value = this.main.texture; u.px.value.set(1 / this.main.width, 1 / this.main.height); this.blit(this.br, R[0]);
      for (let i = 1; i < R.length; i++) { u = this.dn.uniforms; u.a.value = R[i - 1].texture; u.px.value.set(1 / R[i - 1].width, 1 / R[i - 1].height); this.blit(this.dn, R[i]); }
      let src = R[R.length - 1]; for (let i = R.length - 2; i >= 0; i--) { u = this.up.uniforms; u.a.value = src.texture; u.b.value = R[i].texture; u.k.value = .92; u.px.value.set(.5 / src.width, .5 / src.height); this.blit(this.up, this.ups[i]); src = this.ups[i]; }
      u = this.out.uniforms; u.a.value = this.main.texture; u.b.value = src.texture; this.blit(this.out, null); }
  };

  // ---------- รูปทรง ----------
  const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0);
  X.bake = (parts, mat) => { const pos = [], nor = [], col = [], pbr = [], uv = []; let hasUv = false;
    for (const [g0, c, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, m = [.85, 0, 0]] of parts) { const g = g0.index ? g0.toNonIndexed() : g0.clone(); g.applyMatrix4(new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(1, 1, 1))); const n = g.attributes.position.count, k = lin(c), P = g.attributes.position.array, N = g.attributes.normal.array; for (let i = 0; i < n * 3; i++) { pos.push(P[i]); nor.push(N[i]); } for (let i = 0; i < n; i++) { col.push(k.r, k.g, k.b); pbr.push(m[0], m[1], m[2]); } if (g0.userData.uv) { hasUv = true; uv.push(...g.attributes.uv.array); } else for (let i = 0; i < n; i++) uv.push(0, 0); }
    const g = new T.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new T.Float32BufferAttribute(a, k)); F('position', pos, 3); F('normal', nor, 3); F('color', col, 3); F('pbr', pbr, 3); if (hasUv) F('uv', uv, 2); return mat ? shadow(new T.Mesh(g, mat)) : g; };
  const shadow = m => { m.castShadow = m.receiveShadow = true; return m; }; X.shadow = shadow;
  X.box = (w, h, d) => new T.BoxGeometry(w, h, d); X.cyl = (a, b, h, s = 12) => new T.CylinderGeometry(a, b, h, s); X.sph = (r, a = 14, b = 10) => new T.SphereGeometry(r, a, b);
  // กล่องมุมมน
  X.rbox = (w, h, d, r = .05, s = 1) => { const g = new T.BoxGeometry(w, h, d, s * 2 + 1, s * 2 + 1, s * 2 + 1), p = g.attributes.position, n = g.attributes.normal, a = V(), b = V(), H = V(w / 2 - r, h / 2 - r, d / 2 - r); const snap = (v, half, hh) => { const t = Math.round((v / half + 1) / 2 * (s * 2 + 1)); return t <= s ? -hh - r * (1 - t / s) * 1 : hh + r * ((t - s - 1) / s); }; for (let i = 0; i < p.count; i++) { a.set(snap(p.getX(i), w / 2, H.x), snap(p.getY(i), h / 2, H.y), snap(p.getZ(i), d / 2, H.z)); b.set(Math.max(-H.x, Math.min(H.x, a.x)), Math.max(-H.y, Math.min(H.y, a.y)), Math.max(-H.z, Math.min(H.z, a.z))); a.sub(b); if (a.lengthSq() < 1e-9) a.set(n.getX(i), n.getY(i), n.getZ(i)); a.normalize(); n.setXYZ(i, a.x, a.y, a.z); p.setXYZ(i, b.x + a.x * r, b.y + a.y * r, b.z + a.z * r); } return g; };
  // แท่งระหว่างสองจุด
  X.bar = (a, b, r1, r2 = r1, s = 8, sx = 1, sz = 1) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length(), g = new T.CylinderGeometry(r2, r1, L, s, 1); g.scale(sx, 1, sz); const q = new T.Quaternion().setFromUnitVectors(UP, d.normalize()); g.applyMatrix4(new T.Matrix4().compose(A.add(B).multiplyScalar(.5), q, V(1, 1, 1))); return g; };
  X.at = (g, x, y, z) => { g.translate(x, y, z); return g; };
  // ตัวถังจากหน้าตัดหลายชั้น [z, ครึ่งกว้าง, ล่าง, บน, โค้งหลังคา, สอบ]
  X.loft = (st, cap = 1) => { const prof = ([z, w, a, b, cr = .03, ti = .97]) => [[0, a], [w * .8, a], [w * .95, a + (b - a) * .08], [w, a + (b - a) * .26], [w * 1.003, a + (b - a) * .5], [w * (1 + ti) / 2, a + (b - a) * .78], [w * ti, b - (b - a) * .06], [w * ti * .94, b], [w * ti * .55, b + cr * .8], [0, b + cr]].map(p => [p[0], p[1], z]); const pos = [], idx = []; let M; st.forEach(s => { const h = prof(s), f = [...h, ...h.slice(1, -1).reverse().map(p => [-p[0], p[1], p[2]])]; M = f.length; f.forEach(p => pos.push(...p)); }); for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M, c = a + M, d = b + M; idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); if (!cap) return g; const n = g.toNonIndexed(), P = [...n.attributes.position.array], N = [...n.attributes.normal.array]; [0, st.length - 1].forEach((k, q) => { const o = k * M; for (let j = 1; j < M - 1; j++) { const t = q ? [0, j, j + 1] : [0, j + 1, j]; t.forEach(v => { P.push(...pos.slice((o + v) * 3, (o + v) * 3 + 3)); N.push(0, 0, q ? 1 : -1); }); } }); const r = new T.BufferGeometry(); r.setAttribute('position', new T.Float32BufferAttribute(P, 3)); r.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); return r; };
  // ลอกผิวด้านข้างออกมาเป็นสติกเกอร์ (x+ และ x- อ่านตัวหนังสือถูกทั้งสองด้าน)
  X.skin = (geos, z0, z1, y0, y1, push = .006, two = 0) => { const P = [], N = [], Uv = []; for (const g0 of geos) { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i += 9) { const nx = (n[i] + n[i + 3] + n[i + 6]) / 3; if (Math.abs(nx) < .72) continue; const s = Math.sign(nx); for (let k = 0; k < 9; k += 3) { P.push(p[i + k] + s * push, p[i + k + 1], p[i + k + 2]); N.push(n[i + k], n[i + k + 1], n[i + k + 2]); const u = (p[i + k + 2] - z0) / (z1 - z0); Uv.push(s > 0 ? 1 - u : u, ((p[i + k + 1] - y0) / (y1 - y0) + (two && s > 0 ? 1 : 0)) / (two ? 2 : 1)); } } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(Uv, 2)); return g; };
  X.tex = (w, h, draw, srgb = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };
  X.decal = map => { const m = new T.MeshStandardMaterial({ map, transparent: true, roughness: .35, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 }); m.onBeforeCompile = s => { bind(s); s.vertexShader = s.vertexShader.replace('#include <common>', VH).replace('#include <begin_vertex>', VB); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*lampAt(vWP,normalize(vWN));'); }; m.customProgramCacheKey = () => 'decal'; return m; };
  return X;
})();
