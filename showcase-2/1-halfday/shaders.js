// All drawing is done in linear light and written out as sRGB at the end of each shader.

const OUT = /* glsl */`
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 toScreen(vec3 c){ return pow(clamp(c,0.,1.), vec3(1./2.2))+(hash(gl_FragCoord.xy)-.5)*.0085; }
`;

// The shadow map is laid out flat on the table: a texel is a spot on the plaster, and it stores the
// height of the highest thing between that spot and the light. The table reads it 1:1, so there is
// no bias, no acne and no stair-stepping. The blocks read the same map for shade on each other.
const SHADOW = /* glsl */`
uniform sampler2D uMap; uniform vec4 uBox; uniform vec2 uMapPx; uniform float uSoft;
vec2 spot(vec2 p){ return (p-uBox.xy)*uBox.zw; }
const vec2 V[16] = vec2[16](
 vec2(.1768,.0),vec2(-.2258,.2069),vec2(.0346,-.3938),vec2(.2847,.3712),vec2(-.5223,-.0924),vec2(.4950,-.3147),
 vec2(-.1637,.6159),vec2(-.3162,-.6073),vec2(.6851,.2496),vec2(-.7107,.2946),vec2(.3429,-.7338),vec2(.2542,.8092),
 vec2(-.7650,-.4437),vec2(.8976,-.1964),vec2(-.5482,.7786),vec2(-.1258,-.9763));
float tableShade(vec2 p){
  vec2 c = spot(p);
  if (c.x<0.||c.y<0.||c.x>1.||c.y>1.) return 0.;
  float R = uSoft*2.2; vec2 r = R*uBox.zw;
  float h=0., n=0., all=0.;
  // Wide, dusky edges would show the sample pattern, so there the pattern turns from pixel to pixel.
  bool wide=uSoft>.012; float turn=wide?hash(gl_FragCoord.xy+7.)*6.2831:0., sa=sin(turn), ca=cos(turn); mat2 spin=mat2(ca,sa,-sa,ca);
  int hop=wide?1:2; float full=wide?15.998:7.998;
  for(int i=0;i<16;i+=hop){ vec2 t=texture2D(uMap, c+(spin*V[i])*r).rg; h+=t.r; n+=t.g; }
  if (n<.002) return 0.;
  h/=n; if (n>full) return 1.;
  r = max(uSoft*h, .0025)*uBox.zw;
  float s=0.; for(int i=0;i<16;i++) s+=texture2D(uMap, c+(spin*V[i])*r).g;
  return s/16.;
}
float blockShade(vec3 p, vec2 L, float soft){
  vec2 c = spot(p.xz+L*p.y), r = soft*uBox.zw; float s=0.;
  for(int i=0;i<16;i++) s += smoothstep(.04,.16,texture2D(uMap, c+V[i]*r).r-p.y);
  return s/16.;
}
`;

export const shadowVert = /* glsl */`
attribute vec3 cut; attribute vec3 lie;
uniform mat4 uSway; uniform vec3 uShape; uniform float uH0; uniform vec2 uLight; uniform vec4 uBox; uniform vec2 uGroup;
varying float vH; varying vec3 vCut;
void main(){
  float h=(cut.x-cut.y)/(2.*uShape.x)+uH0, x=(cut.x+cut.y)*.5, z=uShape.z*(.5-cut.z)-uShape.y*h;
  vec3 p=(uSway*vec4(x,h,z,1.)).xyz; vH=p.y; vCut=cut;
  vec2 q=((p.xz+uLight*p.y)-uBox.xy)*uBox.zw*2.-1.;
  gl_Position=vec4(q, 1.-p.y*.24-.9, 1.);
}`;
const CLIP = /* glsl */`
uniform vec2 uCut; // x: row the saw has reached (rows count down from 1), y: 0 off, 1 keep above, -1 keep below
float ragged(vec3 c){ return uCut.x + .012*sin(c.x*31.+c.y*17.) + .008*sin(c.y*53.-c.x*23.); }
`;
export const shadowFrag = /* glsl */`
varying float vH; varying vec3 vCut; ${CLIP}
void main(){ if(uCut.y!=0. && (vCut.z-ragged(vCut))*uCut.y<0.) discard; gl_FragColor=vec4(vH,1.,0.,1.); }`;

// Crumbs and chips lay their own small flat shadows on the table.
export const chipShadowVert = /* glsl */`
uniform vec2 uLight; uniform float uFront; varying float vZ;
void main(){ vec3 p=(instanceMatrix*vec4(position,1.)).xyz; p=vec3(p.x+uLight.x*p.y,.003,p.z+uLight.y*p.y); vZ=p.z-uFront; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
export const chipShadowFrag = /* glsl */`uniform vec3 uShade; varying float vZ; ${OUT} void main(){ if(vZ>-.03) discard; gl_FragColor=vec4(toScreen(uShade*1.05),1.); }`;

/* ---------- table ---------- */

export const tableVert = /* glsl */`
varying vec3 vP; varying vec3 vN;
void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
export const tableFrag = /* glsl */`
varying vec3 vP; varying vec3 vN;
uniform sampler2D uPlaster; uniform vec3 uNear,uFar,uShade,uBand; uniform vec2 uLight,uPool; uniform float uPoolR,uNight,uEdge,uTopY;
uniform vec4 uMoth; uniform float uFlap;
${OUT}${SHADOW}
float wing(vec2 p, vec2 c, vec2 r, float a){ float s=sin(a),k=cos(a); p-=c; p=mat2(k,-s,s,k)*p; return length(p/r); }
void main(){
  vec2 p=vP.xz; bool front = vN.y<.02;
  vec2 st = front ? vec2(vP.x, vP.y*1.0+uEdge) : p;
  vec4 a=texture2D(uPlaster, st*.23), b=texture2D(uPlaster, st*.071+.37);
  vec2 bump=((a.xy-.5)*.75+(b.xy-.5)*.9);
  float tone=(a.z-.5)*.10+(b.z-.5)*.17, pit=a.w;
  // Light skims the surface, so trowel marks show more when the sun is low.
  float skim = dot(bump, -normalize(uLight+1e-4))*length(uLight)*.42;
  float d=length((p-uPool)*vec2(1.,1.25))/uPoolR; float pool=exp(-d*d);
  vec3 lit=mix(uFar,uNear,pool);
  lit*=1.+tone*(1.+uNight*.6)+skim*.62; lit*=1.-pit*.22;
  float s=tableShade(p);
  // The moth is close to the bulb, so its shadow is much larger than it is.
  if(uMoth.w>.001){
    vec2 q=p-uMoth.xy; float sa=sin(uMoth.z),ca=cos(uMoth.z); q=mat2(ca,-sa,sa,ca)*q/1.35; q.x=abs(q.x)/(.5+.5*uFlap);
    float m=min(min(wing(q,vec2(.150,.075),vec2(.175,.082),.50), wing(q,vec2(.095,-.085),vec2(.115,.075),-.62)), length(q/vec2(.024,.12)));
    s=max(s,(1.-smoothstep(.80,1.12,m))*uMoth.w);
  }
  float turn=smoothstep(.98,.25,vN.y);            // the rounded front edge rolls out of the light
  float edgeGlow=smoothstep(.0,.5,1.-vN.y)*(1.-smoothstep(.5,.95,1.-vN.y));
  vec3 shade=uShade*(1.+tone*.8+dot(bump,vec2(.15,.35))*.35)*(1.-pit*.15);
  vec3 c=mix(lit*(1.+edgeGlow*.12), shade, max(s,turn));
  if(front||turn>0.) c=mix(c, uBand*(1.+tone*.7+dot(bump,vec2(.1,.5))*.25)*(1.-.18*smoothstep(0.,-1.6,vP.y)), smoothstep(.35,1.,turn));
  gl_FragColor=vec4(toScreen(c),1.);
}`;

/* ---------- blocks ---------- */

export const blockVert = /* glsl */`
attribute vec3 cut; attribute vec3 lie;
uniform mat4 uSway; uniform vec3 uShape; uniform float uH0;
varying vec3 vP,vCut,vLie; varying mat3 vR;
void main(){
  float h=(cut.x-cut.y)/(2.*uShape.x)+uH0, x=(cut.x+cut.y)*.5, z=uShape.z*(.5-cut.z)-uShape.y*h;
  vec4 p=uSway*vec4(x,h,z,1.); vP=p.xyz; vCut=cut; vLie=lie; vR=mat3(uSway);
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
export const blockFrag = /* glsl */`
varying vec3 vP,vCut,vLie; varying mat3 vR;
uniform vec3 uShape; uniform vec2 uLight; uniform sampler2D uA,uB,uPlaster; uniform vec4 uGa,uGb; // x0, scale, width, seed
uniform vec3 uCoral,uSun,uSky,uBounce,uRim; uniform float uNight;
${OUT}${SHADOW}${CLIP}
const float PAD=.26;
float dist(sampler2D t, vec4 g, float u, float y){
  float x=(u-g.x)/g.y;
  return texture2D(t, vec2((x+PAD)/(g.z+2.*PAD),(y+PAD)/(1.+2.*PAD))).r*g.y;
}
float dA(vec2 p){ return dist(uA,uGa,p.x,p.y); }
float dB(vec2 p){ return dist(uB,uGb,p.x,p.y); }
vec3 up(vec2 g, float s){ // outline normal in letter space -> world
  vec2 w=vec2(g.x,-g.y/uShape.z); return normalize(vec3(w.x, s*uShape.x*w.x+uShape.y*w.y, w.y)); }
void main(){
  if(uCut.y!=0. && (vCut.z-ragged(vCut))*uCut.y<0.) discard;
  bool notch=vLie.z>1.5; bool isA=mod(vLie.z+.5,2.)<1.; vec2 a=vec2(vCut.x,vCut.z), b=vec2(vCut.y,vCut.z);
  vec3 N,flatN=vec3(0.,.55,.83); float rim;
  float e=.022;
  if(gl_FrontFacing){
    float da=dA(a), db=dB(b);
    vec2 ga=-vec2(dA(a+vec2(e,0.))-dA(a-vec2(e,0.)), dA(a+vec2(0.,e))-dA(a-vec2(0.,e)));
    vec2 gb=-vec2(dB(b+vec2(e,0.))-dB(b-vec2(e,0.)), dB(b+vec2(0.,e))-dB(b-vec2(0.,e)));
    vec2 g=normalize(vLie.xy);
    vec3 own=up(g, isA?1.:-1.), soft=notch?own:up(normalize((isA?ga:gb)+g*.004), isA?1.:-1.); flatN=own;
    vec3 other=up(normalize((isA?gb:ga)+1e-5), isA?-1.:1.);
    float o=isA?db:da;                                  // how far to the edge where the two cuts meet
    float r=.034; float k=smoothstep(r,0.,o);
    N=normalize(own+soft*.35+other*k*.95); rim=k;
    vec2 q=(isA?vec2(vCut.y,vCut.z*uShape.z):vec2(vCut.x,vCut.z*uShape.z))+uGa.w;
    vec4 t=texture2D(uPlaster,q*.55), t2=texture2D(uPlaster,q*.17+.2);
    vec2 m=(t.xy-.5)*.42+(t2.xy-.5)*.5;
    N=normalize(N+up(vec2(1.,0.),isA?-1.:1.)*m.x+vec3(0.,.3,1.)*m.y*.6);
    rim=clamp(rim*1.15-.18+(t.z-.5)*.25,0.,1.)*step(.01,k);
    rim=rim*(1.-t.w)+t.w*-.25;
  } else { N=vec3(0.,.55,.83); rim=.35; }
  vec3 Nl=N; N=normalize(vR*N);
  vec3 L=normalize(vec3(-uLight.x,1.,-uLight.y));
  float faces=smoothstep(.03,.22,dot(vR*flatN,L)), lam=max(dot(N,L),0.)*faces;
  float sh=lam>.0?blockShade(vP+N*.05,uLight,.028):1.;
  float direct=lam*(1.-sh);
  // contact shade from the same distance maps
  float ao=0.; vec3 dir=Nl;
  for(int i=0;i<4;i++){ float t=.05+float(i)*float(i)*.045+float(i)*.05; vec3 d=dir*t;
    vec2 pa=a+vec2(d.x+uShape.x*d.y, -(d.z+uShape.y*d.y)/uShape.z), pb=b+vec2(d.x-uShape.x*d.y, -(d.z+uShape.y*d.y)/uShape.z);
    float s=-min(dA(pa),dB(pb)); ao+=clamp(1.-s*1.05/t,0.,1.)*(.42-.07*float(i)); }
  ao=clamp(1.-ao*.95,.12,1.)*(notch?.82:1.);
  float topness=.5+.5*N.y;
  vec3 amb=mix(uBounce,uSky,smoothstep(.1,.95,topness)); amb*=mix(.6,1.,ao)*ao+.10;
  vec3 alb=uCoral*(1.+rim*.32); alb=mix(alb, alb*vec3(1.05,1.3,1.35), max(rim,0.)*.45);
  vec3 V=normalize(cameraPosition-vP), H=normalize(L+V);
  float spec=pow(max(dot(N,H),0.),18.)*.10*(1.-sh);
  float graze=pow(1.-max(dot(N,V),0.),3.);
  vec3 c=alb*(amb+uSun*direct)+uSky*vec3(.35,.45,1.)*(.035+.05*graze)*ao+uSun*spec+uRim*(graze*.35+rim*.12*max(rim,0.))*mix(.38,1.-sh,faces)*smoothstep(-.35,.5,dot(N,L));
  gl_FragColor=vec4(toScreen(c),1.);
}`;

/* ---------- small parts ---------- */

export const chipVert = /* glsl */`
attribute vec3 tint; varying vec3 vN,vC,vP;
void main(){ vec4 p=instanceMatrix*vec4(position,1.); vP=p.xyz; vN=normalize(mat3(instanceMatrix)*normal); vC=tint; gl_Position=projectionMatrix*viewMatrix*p; }`;
export const chipFrag = /* glsl */`
varying vec3 vN,vC,vP; uniform vec3 uSun,uSky; uniform vec2 uLight; ${OUT}${SHADOW}
void main(){ vec3 N=normalize(vN),L=normalize(vec3(-uLight.x,1.,-uLight.y));
 float s=vP.y<.2?tableShade(vP.xz+uLight*(vP.y+.02)):0.;
 gl_FragColor=vec4(toScreen(vC*(uSky*(.7+.3*N.y)+uSun*max(dot(N,L),0.)*(1.-s))),1.); }`;

export const cordVert = `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`;
export const cordFrag = /* glsl */`
varying vec2 vU; uniform vec3 uTint,uDark; uniform float uSide; ${OUT}
void main(){ float s=sin(vU.x*6.2831+uSide), tw=.86+.14*sin(vU.y*900.+vU.x*6.28);
 gl_FragColor=vec4(toScreen(mix(uDark,uTint,smoothstep(-.7,.9,s))*tw),1.); }`;

export const brassFrag = /* glsl */`varying vec2 vU; uniform vec3 uTint,uDark; ${OUT} void main(){ gl_FragColor=vec4(toScreen(mix(uDark,uTint,smoothstep(.25,.85,vU.y))),1.); }`;

export const lampVert = /* glsl */`
varying vec3 vN,vP; varying float vY;
void main(){ vY=uv.y; vN=normalize(mat3(modelMatrix)*normal); vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`;
export const lampFrag = /* glsl */`
varying vec3 vN,vP; varying float vY; uniform float uOn; uniform vec3 uSun,uSky; uniform vec2 uLight; ${OUT}
void main(){
  vec3 N=normalize(vN)*(gl_FrontFacing?1.:-1.); vec3 L=normalize(vec3(-uLight.x,1.,-uLight.y)), V=normalize(cameraPosition-vP);
  vec3 paper=vec3(.93,.83,.70);
  vec3 day=paper*(uSky*(.75+.25*N.y)*.8+uSun*(max(dot(N,L),0.)*.85+max(dot(-N,L),0.)*.32));
  float mid=exp(-pow((vY-.42)*2.1,2.)); float facing=pow(max(dot(N,V),0.),.7);
  // Lit from inside: brightest where you look straight through the paper at the bulb, deeper at the sides and folds.
  float seen=clamp(facing*1.15-.12,0.,1.)*mix(.45,1.,mid);
  vec3 glow=mix(vec3(.50,.10,.012),vec3(1.,.52,.13),seen); glow=mix(glow,vec3(1.,.80,.42),pow(seen,3.)*.8);
  if(!gl_FrontFacing) glow=mix(vec3(1.,.72,.30),vec3(1.,.93,.70),smoothstep(1.,.3,vY));
  gl_FragColor=vec4(toScreen(mix(day,glow,uOn)),1.); }`;

export const skyVert = `varying vec2 vQ; uniform vec4 uAt; void main(){ vQ=position.xy; gl_Position=vec4(uAt.xy+position.xy*uAt.zw,0.,1.); }`;
// Sun, and the halo around whichever light is on. Drawn over the table and behind the blocks.
export const sunFrag = /* glsl */`
varying vec2 vQ; uniform vec3 uDisc,uHalo; uniform float uR,uGlow,uShow; ${OUT}
void main(){ float r=length(vQ), aa=fwidth(r);
  float h=exp(-max(r-uR,0.)*8.)*.34+exp(-r*3.2)*.34; h*=1.-smoothstep(.55,1.,r); h*=uGlow;
  float d=(1.-smoothstep(uR-aa,uR+aa,r))*uShow;
  float a=max(d,h); gl_FragColor=vec4(mix(toScreen(uHalo),toScreen(uDisc),d),a+(hash(gl_FragCoord.xy)-.5)*.012*step(.01,a)); }`;
export const wireVert = `attribute float side; varying float vS; void main(){ vS=side; gl_Position=vec4(position.xy,0.,1.); }`;
export const wireFrag = /* glsl */`varying float vS; uniform vec4 uInk; void main(){ gl_FragColor=vec4(uInk.rgb,uInk.a*(1.-smoothstep(.35,1.,abs(vS)))); }`;

export const mothVert = `attribute float wingSide; uniform float uFlap; varying vec2 vQ;
void main(){ vQ=uv; vec3 p=position; float a=(uFlap*1.25-.25)*1.1; p=vec3(p.x*cos(a),abs(p.x)*sin(a),p.z); gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(p,1.); }`;
export const mothFrag = /* glsl */`varying vec2 vQ; uniform float uShow; ${OUT}
void main(){ vec3 c=mix(vec3(.95,.58,.22),vec3(.30,.09,.03),smoothstep(.35,.95,vQ.y)); c*=.85+.15*sin(vQ.y*16.); gl_FragColor=vec4(toScreen(c),uShow); }`;
