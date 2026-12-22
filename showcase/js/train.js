// Midnatt: a night train window. The whole landscape is one fragment shader;
// the clock only moves a set of numbers (sun, snow, forest, rain, aurora).
import { reduced, clamp, lerp, smooth, damp, $, $$, dpr } from './stage.js';

const START = 18 * 60 + 8, LENGTH = 994; // 18:08 to 10:42
const STOPS = [
  [0, 'Stockholm', 'Doors close. Kettle on.'],
  [242, 'Sundsvall', 'Bunks down, lamps low.'],
  [386, 'Umeå', 'Rain, and you sleep through it.'],
  [607, 'Boden', 'Clear sky. We leave the blind up.'],
  [798, 'Kiruna', 'First coffee.'],
  [873, 'Abisko', 'Mountains, very close.'],
  [994, 'Narvik', 'End of the line. Boots on.'],
];

// at, skyTop, skyMid, skyLow, sun, sunX, sunY, mountains, snow, forest, water, stars, aurora, rain, clouds, light, wall
const K = [
  [0.00, '#2f5f96', '#e59a62', '#ffd18a', '#ffcf7a', .42, .055, .16, 0, .55, 1.0, 0, 0, 0, .55, 1.0, 1.0],
  [0.09, '#2b4680', '#d9705c', '#ffad63', '#ff9a4a', .34, -.01, .20, 0, .75, .95, 0, 0, 0, .7, .78, .8],
  [0.17, '#16275a', '#5b4a86', '#d9747c', '#ff7a5a', .26, -.09, .26, .05, 1., .7, .35, 0, 0, .5, .42, .45],
  [0.28, '#07112e', '#122553', '#2b4478', '#5f7fb8', .1, -.3, .30, .1, 1.1, .35, 1., 0, 0, .3, .2, .22],
  [0.38, '#060d1f', '#0f1c36', '#1d3050', '#52709a', 0, -.4, .30, .15, 1.2, .3, .1, 0, 1., .9, .16, .18],
  [0.48, '#050c1f', '#0c1f3d', '#17395a', '#5d8bb0', -.1, -.4, .34, .5, 1.0, .5, .9, .25, .25, .25, .18, .18],
  [0.61, '#040a1c', '#08233c', '#12485a', '#6fb7b0', -.2, -.4, .40, .8, .7, 1., 1., 1., 0, .05, .24, .18],
  [0.73, '#0a1b46', '#1f3f7c', '#5f7fb4', '#9db4e0', -.3, -.2, .55, 1., .5, .6, .45, .12, 0, .2, .42, .35],
  [0.83, '#1f4688', '#7d86bf', '#f2a9a0', '#ff9f80', -.42, -.02, .66, 1., .4, .5, 0, 0, 0, .4, .78, .7],
  [0.91, '#1d5599', '#6f9fce', '#ffdcb0', '#ffe0a8', -.36, .09, .66, .95, .4, .9, 0, 0, 0, .4, 1.0, .95],
  [1.00, '#0f4f9c', '#2f86cf', '#a9d3ea', '#ffe9c0', .47, .22, .62, .62, .42, 1.0, 0, 0, 0, .42, 1.05, 1.08],
];
const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.substr(i, 2), 16) / 255, 2.2));
const KEYS = K.map(k => k.flatMap(v => typeof v === 'string' ? lin(v) : [v]));
function look(u) {
  let i = 0; while (i < KEYS.length - 2 && u > KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1], f = smooth(a[0], b[0], u);
  return a.map((v, j) => lerp(v, b[j], f));
}

const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes; uniform vec4 uRect; uniform float uT, uTravel, uLamp;
uniform vec3 uTop, uMid, uLow, uSun;
uniform vec2 uSunP; uniform float uMtn, uSnow, uForest, uWater, uStars, uAurora, uRain, uCloud, uLight;
const float H = -.13;

float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h1(i),h1(i+1.),f); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
float ridge(float x){ float a=.5, s=0., w=1.; for(int i=0;i<6;i++){ float n=1.-abs(n1(x)*2.-1.); n*=n; s+=a*n*w; w=clamp(n*1.4,0.,1.); x=x*2.03+17.3; a*=.5; } return s; }

vec3 skyCol(float y){
  float t = clamp((y-H)/(.5-H),0.,1.);
  vec3 c = mix(uLow,uMid,smoothstep(0.,.38,t));
  return mix(c,uTop,smoothstep(.16,.82,t));
}

vec3 sky(vec2 p){
  vec3 c = skyCol(p.y);
  float d = length(p-uSunP);
  float day = smoothstep(.1,.5,uLight);
  c += uSun*day*(.55*exp(-d*7.)+.25*exp(-d*2.4));
  c += (vec3(2.6,2.1,1.5)*uSun*smoothstep(.037,.033,d)+uSun*.9*exp(-max(d-.034,0.)*26.))*day;
  if(uStars>.01){
    vec2 g = p*62.; vec2 id=floor(g); float r=h2(id);
    vec2 q = fract(g)-.5-(vec2(h2(id+3.1),h2(id+7.7))-.5)*.7;
    float tw = .7+.3*sin(uT*(1.+r*3.)+r*60.);
    c += step(.80,r)*smoothstep(.11,.0,length(q))*tw*uStars*pow(fract(r*31.),3.)*1.7*smoothstep(H,.12,p.y);
    float mw = exp(-pow((p.y-.18-p.x*.32)*5.,2.))*fbm(p*vec2(7.,9.)+3.);
    c += vec3(.35,.45,.8)*mw*.13*uStars;
  }
  if(uAurora>.01){
    vec3 a=vec3(0);
    for(int i=0;i<3;i++){ float f=float(i);
      float x = p.x*1.1+f*.7;
      float b = .02+f*.10 + .15*sin(x*1.9+uT*.10+f*2.)+.10*(n1(x*2.6-uT*.13+f*9.)-.5);
      float y = p.y-b;
      float fold = x+.10*sin(p.y*5.+uT*.2+f);
      float ray = .35+.65*pow(n1(fold*17.+uT*.5+f*11.),1.4);
      ray *= .55+.45*n1(fold*56.-uT*.9);
      float I = smoothstep(-.018,.02,y)*exp(-max(y,0.)*(6.2-ray*2.6))*ray;
      I *= .25+.75*smoothstep(.2,.75,n1(x*1.3+uT*.07+f*5.));
      vec3 hue = mix(vec3(.12,1.,.52),vec3(.42,.22,.95),smoothstep(.03,.38,y));
      a += hue*I*(1.-f*.22);
    }
    c += a*uAurora*.95;
  }
  if(uCloud>.01){
    vec2 q = vec2(p.x*1.25+uTravel*.012, (p.y-H)*5.2/(1.+(p.y-H)*1.6));
    float n = fbm(q*1.7+vec2(uT*.008,0.)); 
    float m = smoothstep(.62-.26*uCloud,.92-.2*uCloud,n+.10*n2(q*9.));
    float lit = clamp((n-fbm(q*1.7+vec2(uT*.008,0.)+(uSunP-p)*.22))*3.+.45,0.,1.);
    vec3 cc = mix(mix(uMid,uTop,.45)*.85, mix(uSun,uLow,.35)*1.12, lit);
    c = mix(c,cc,m*.78*smoothstep(H,H+.10,p.y));
  }
  return c;
}

// One spruce: returns coverage at q (x across, y up from the foot).
float spruce(vec2 q,float h,float w,float e){
  float t = q.y/h; if(t>1.02) return 0.;
  float saw = fract(t*9.); 
  float r = w*(1.-t)*(.62+.38*(1.-saw))+w*.02;
  return smoothstep(e,-e,abs(q.x)-r)*step(-.5,t);
}
float trees(vec2 p,float scale,float seed,float e,float dens){
  float c=0.;
  for(int k=0;k<2;k++){
    float x=(p.x+float(k)*.37*scale)/scale, id=floor(x);
    for(int j=-1;j<=1;j++){
      float i=id+float(j), r=h1(i*1.31+seed+float(k)*57.);
      if(r>dens) continue;
      float r2=h1(i*2.17+seed*3.+float(k)*13.);
      float h=scale*(1.7+2.1*r2*r2+.8*n1(i*.13+seed)), w=h*(.15+.05*r);
      vec2 q=vec2((x-i-.5-(r2-.5)*.7)*scale, p.y);
      c=max(c,spruce(q,h,w,e));
    }
  }
  return c;
}

vec4 mountain(vec2 p,float i){
  float z = 1.-i*.27;                       // 1 far, .19 near
  float sp = mix(.030,.012,z), fr = mix(2.4,1.25,z);
  float x = p.x*fr + uTravel*sp*fr + i*37.7;
  float big = ridge(x*.62)*.8+.28*n1(x*.43+5.);
  float h = H + (big*.62-.08)*uMtn*mix(.62,1.,z) ;
  h += .012*(n1(x*24.)-.5)*uMtn + .006*(n1(x*61.)-.5)*uMtn;
  float a = smoothstep(.0016,-.0016,p.y-h);
  if(a<=0.) return vec4(0);
  float dep = h-p.y;
  // Slanted ridged noise reads as gullies and spurs.
  vec2 q = vec2(x*3.4+dep*3.*sin(x*4.), dep*7.5+x*.8);
  vec2 L = normalize(vec2(uSunP.x-p.x,.35))*.13;
  float r0=fbm(q*1.5), r1=fbm(q*1.5+L);
  float rel = clamp((r0-r1)*5.+.48,0.,1.);
  float slope = clamp((ridge((x+.02*clamp((uSunP.x-p.x)*2.5,-1.,1.))*.62)-ridge(x*.62))*-9.+.5,0.,1.);
  rel = mix(rel,slope,.38);
  vec3 rock = mix(vec3(.045,.055,.075),vec3(.14,.13,.13),r0);
  float line = 1.-uSnow;
  float sn = smoothstep(line-.18,line+.18, (p.y-H)/max(uMtn*.55,.05)+ (r0-.5)*.9 + uSnow*.35);
  sn *= smoothstep(.0,.05,uSnow);
  vec3 alb = mix(rock*1.2,vec3(.86,.90,.98),sn);
  vec3 amb = mix(uMid,uTop,.5)*1.0+.012;
  vec3 c = alb*(amb*(.42+.35*rel) + uSun*uLight*1.45*pow(rel,1.7)*smoothstep(.12,.6,uLight) + uSun*.10*rel);
  vec3 fog = skyCol(H+.03);
  float f = mix(.10,.52,z)*(.62+.38*smoothstep(.22,0.,dep)) ;
  f = max(f, smoothstep(.11,.0,p.y-H)*.62*z);
  return vec4(mix(c,fog,f),a);
}

// A small cabin with lit windows that turns up now and then on the far shore.
vec4 cabin(vec2 p,float tr){
  float S=2.7, x=(p.x+tr)/S, id=floor(x); float r=h1(id*3.3+2.);
  vec2 q=vec2((fract(x)-.3-.4*r)*S, p.y);
  float w=.030,h=.019;
  float body=step(abs(q.x),w)*step(0.,q.y)*step(q.y,h);
  float roof=step(abs(q.x)*.55+ (q.y-h), .0205)*step(h,q.y);
  float ch=step(abs(q.x-.014),.0028)*step(h,q.y)*step(q.y,h+.021);
  float m=max(max(body,roof),ch)*step(.25,r); if(m<=0.) return vec4(0);
  vec3 lit=uSun*uLight*.7+mix(uMid,uTop,.5)+.01;
  vec3 c=mix(vec3(.30,.035,.025),vec3(.05,.045,.05),max(roof,ch))*lit;
  c=mix(c,vec3(.8)*lit,body*step(w*.93,abs(q.x)));
  vec2 g=vec2(abs(abs(q.x)-.0145),abs(q.y-.0105));
  float win=step(g.x,.0052)*step(g.y,.0048)*body;
  float night=1.-smoothstep(.25,.8,uLight);
  c=mix(c,mix(vec3(.12,.15,.2)*lit,vec3(1.5,.82,.28),night),win);
  return vec4(c,m);
}
float cabinGlow(vec2 p,float tr){
  float S=2.7, x=(p.x+tr)/S, id=floor(x); float r=h1(id*3.3+2.);
  vec2 q=vec2((fract(x)-.3-.4*r)*S, p.y-.01);
  return step(.25,r)*exp(-dot(q,q)*620.)*(1.-smoothstep(.25,.8,uLight));
}

// Everything above the waterline. Called with a flipped y for reflections.
vec3 world(vec2 p){
  vec3 c = sky(p);
  for(int i=0;i<4;i++){ vec4 m=mountain(p,float(i)); c=mix(c,m.rgb,m.a); }
  vec3 fog = skyCol(H+.02);
  vec3 amb = mix(uMid,uTop,.6);
  vec3 leaf = vec3(.020,.045,.038);
  for(int i=0;i<2;i++){
    float f=float(i);
    float tr=uTravel*(.16+f*.12), x=p.x+tr;
    float base=H+.012+.02*uForest*n1(x*1.3+f*8.)-f*.012;
    float t=trees(vec2(x,p.y-base),mix(.0105,.0165,f),f*31.+4.,.0013,.35+.6*min(uForest,1.));
    float hill=smoothstep(.001,-.001,p.y-base-.006*uForest);
    float a=max(t,hill);
    float up=clamp((p.y-base)/.05,0.,1.);
    vec3 tc = leaf*(amb*1.7+uSun*uLight*(.35+up*1.5)*.8)+amb*.012;
    tc = mix(tc, vec3(.8,.86,.95)*(amb+uSun*uLight*.5), .34*uSnow*(.4+.6*n2(vec2(x,p.y)*140.)));
    tc = mix(tc,fog,mix(.30,.07,f));
    c=mix(c,tc,a);
    if(i==0){ float tr2=uTravel*.22; vec2 q=vec2(p.x,p.y-H-.004); vec4 k=cabin(q,tr2);
      c=mix(c,k.rgb,k.a); c+=vec3(1.,.5,.16)*cabinGlow(q,tr2)*.5; }
  }
  return c;
}

vec3 scene(vec2 p){
  vec3 c;
  if(p.y>H) c=world(p);
  else {
    float d=H-p.y, z=.055/(d+.004);          // ground depth
    float wx=p.x*z*2.4+uTravel*.62;
    // water
    vec2 rp=vec2(wx*2.2, z*9.);
    float w1=n2(rp*vec2(1.,2.4)+uT*vec2(.3,.5))-.5, w2=n2(rp*vec2(3.1,7.)-uT*vec2(.4,.9))-.5;
    float amp=d*.55;
    vec2 q=vec2(p.x+(w1*.7+w2*.3)*amp*.35, 2.*H-p.y+(w1+w2*.6)*amp*.9);
    q.y=max(q.y,H+.001);
    vec3 wat=world(q);
    float fr=mix(.86,.40,smoothstep(0.,.36,d));
    wat=wat*fr+mix(uTop,uMid,.4)*vec3(.10,.16,.20);
    float glit=smoothstep(.10,.32,w1*.6+w2+.10)*exp(-pow((p.x-uSunP.x)/(.05+d*.42),2.));
    wat+=uSun*glit*.8*smoothstep(.2,.7,uLight)*smoothstep(-.12,.02,uSunP.y);
    // land
    float g=fbm(vec2(wx*3.,z*13.))*.6+.4*n2(vec2(wx*17.,z*60.)); g=mix(g,.5,smoothstep(.6,2.6,z)); float drift=n2(vec2(wx*.9+z*2.,z*7.))-n2(vec2(wx*.9+z*2.+.18*clamp((uSunP.x-p.x)*2.5,-1.,1.),z*7.+.12));
    vec3 amb=mix(uMid,uTop,.45);
    vec3 grass=mix(vec3(.030,.030,.012),vec3(.30,.19,.055),smoothstep(.2,.8,g))*(1.-.25*uForest);
    vec3 land=mix(grass,vec3(.80,.86,.95),smoothstep(.35,.75,uSnow*1.1+(g-.5)*.8))*(amb*(.62+.5*g)+uSun*uLight*(.40*(.4+1.1*g)+drift*1.3*uSnow)); land=max(land,vec3(0.));
    land=mix(land,skyCol(H+.02),.55*exp(-d*22.));
    float shore=n1(wx*.23+z*.9)*.7+n1(wx*.9+z*2.4)*.3;
    float m=smoothstep(0.,.035,shore-(1.-uWater*.95));
    c=mix(land,wat,m);
    c=mix(c,vec3(.9)*(amb+uSun*uLight*.4),.35*uSnow*smoothstep(.05,.0,abs(m-.5)-.42)*step(.02,m)*step(m,.98));
    c+=skyCol(H+.02)*.18*exp(-d*30.);
  }
  // birches and spruces beside the track, blurred by speed
  vec3 amb=mix(uMid,uTop,.5);
  float nt=0., tr=uTravel*1.55; 
  float grp=smoothstep(.42,.75,n1((p.x+tr)*.16+3.));
  if(grp*uForest>.01) for(int i=0;i<4;i++){ float b=(float(i)-1.5)*.011;
    nt+=.25*trees(vec2(p.x+tr+b,p.y+.56-.10*grp*min(uForest,1.)),.125,71.,.010,.62*min(uForest,1.)); }
  c=mix(c,vec3(.010,.018,.020)+amb*.05+uSun*uLight*.014,nt*grp);
  // the bank: grass streaks
  float bank=-.445+.02*n1((p.x+uTravel*2.2)*1.2);
  float sb=n2(vec2((p.x+uTravel*2.2)*3.,p.y*150.));
  vec3 bc=mix(vec3(.05,.045,.022),vec3(.13,.10,.045),sb);
  bc=mix(bc,vec3(.78,.84,.94),uSnow*(.55+.4*sb))*(amb*.9+uSun*uLight*.42+.004);
  c=mix(c,bc,smoothstep(.006,-.006,p.y-bank));
  // mast and contact wire
  float per=5.2, mx=mod(p.x+uTravel*2.2,per)-per*.5;
  float mast=smoothstep(.030,.0,abs(mx)-.004)*.86;
  float ph=(mx/per+.5);
  float sag=.375+.13*pow(abs(ph-.5)*2.,2.);
  float wire=smoothstep(.0030,.0008,abs(p.y-sag))*.5;
  c=mix(c,amb*.10+vec3(.008),max(mast,wire));
  return c;
}

// Rain on the glass. Returns a lens offset and a coverage mask.
vec3 drops(vec2 p,float amt){
  vec2 off=vec2(0); float m=0.;
  for(int i=0;i<2;i++){
    float s=mix(7.,13.,float(i)); vec2 g=vec2(p.x*s*.62+uT*(.55+.2*float(i))-p.y*1.2, p.y*s+float(i)*3.7);
    vec2 id=floor(g), f=fract(g)-.5; float r=h2(id+float(i)*19.);
    float life=fract(uT*(.18+r*.22)+r*7.);
    float wob=(h2(id+5.)-.5)*.5;
    vec2 q=(f-vec2(mix(.40,-.40,life*life),wob))*vec2(1.5,1.); q.x*=1.-.25*sign(q.x); 
    float R=.11+.13*fract(r*17.);
    float on=step(1.-amt*.55,r)*smoothstep(1.,.86,life)*smoothstep(0.,.05,life);
    float d=smoothstep(R,R*.55,length(q))*on;
    off+=q*d*1.5; m=max(m,d);
    float tail=smoothstep(.05,.0,abs(q.y))*smoothstep(0.,.06,q.x)*smoothstep(.62,.0,q.x)*on;
    off+=vec2(0.,q.y)*tail*2.; m=max(m,tail*.35);
  }
  vec2 g=p*42.; vec2 id=floor(g), f=fract(g)-.5; float r=h2(id+91.);
  vec2 q=f-(vec2(h2(id+2.),h2(id+4.))-.5)*.5;
  float d=smoothstep(.26*r,.12*r,length(q))*step(1.-amt*.45,h2(id+floor(uT*.08+r)*7.));
  off+=q*d*.5; m=max(m,d*.8);
  return vec3(off,m);
}

vec3 tone(vec3 x){ x*=1.04; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }

void main(){
  vec2 f=vec2(gl_FragCoord.x,gl_FragCoord.y);
  vec2 p=(f-(uRect.xy+uRect.zw*.5))/uRect.w;
  if(abs(p.y)>.52||abs(p.x)>uRect.z/uRect.w*.5+.02){ o=vec4(0,0,0,1); return; }
  p.y+=.0011*sin(uT*9.)*sin(uT*2.3);
  vec3 dr=vec3(0); if(uRain>.02) dr=drops(p,uRain);
  vec2 q=p+dr.xy*.55;
  vec3 c=scene(q);
  c*=1.-.10*dr.z; c+=dr.z*skyCol(.2)*.22+dr.z*smoothstep(.0,.12,dr.y)*.05*vec3(.7,.8,1.);
  // the cabin lamp, caught in the glass after dark
  float a=uRect.z/uRect.w*.5; vec2 l=p-vec2(a-.30,-.26);
  c+=uLamp*vec3(1.,.52,.18)*(.055*exp(-dot(l,l)*5.));
  c=pow(tone(c),vec3(1./2.2));
  c+=(h2(f+fract(uT)*61.)-.5)*.022;
  o=vec4(c,1.);
}`;
const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;

export function train(el) {
  const cv = $('canvas', el), win = $('.win', el), gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('No WebGL2');
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = new Proxy({}, { get: (o, k) => o[k] ??= gl.getUniformLocation(pr, k) });

  const range = $('input[type=range]', el), out = $('.clock', el), where = $('.where', el), note = $('.note', el), lamp = $('.lamp', el);
  const stops = $$('.stops button', el);
  let u = 0.012, target = null, hold = reduced ? Infinity : 2.2, travel = 40, q = 1, slow = 0, vis = -1, rewind = false;

  stops.forEach((b, i) => b.addEventListener('click', () => { target = STOPS[i][0] / LENGTH; hold = 5; rewind = false; }));
  range.addEventListener('input', () => { target = +range.value / LENGTH; hold = 5; rewind = false; });

  function paint() {
    const m = Math.round(u * LENGTH), c = (START + m) % 1440;
    if (m === vis) return; vis = m;
    out.textContent = String(c / 60 | 0).padStart(2, '0') + ':' + String(c % 60).padStart(2, '0');
    let i = 0; while (i < STOPS.length - 1 && m >= STOPS[i + 1][0] - 14) i++;
    const at = Math.abs(m - STOPS[i][0]) < 16;
    const w = at || i === STOPS.length - 1 ? STOPS[i][1] : `Next stop ${STOPS[i + 1][1]}`;
    if (where.textContent !== w) { where.textContent = w; }
    if (note.textContent !== STOPS[i][2]) { note.textContent = STOPS[i][2]; if (!reduced) note.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'cubic-bezier(.2,.7,.2,1)' }); }
    stops.forEach((b, j) => b.toggleAttribute('data-on', j === i && at));
    range.value = m; range.setAttribute('aria-valuetext', `${out.textContent}, ${w}`);
    el.style.setProperty('--p', u);
  }

  return {
    resize() {
      const k = dpr(1.5) * q; cv.width = Math.round(cv.clientWidth * k); cv.height = Math.round(cv.clientHeight * k);
      gl.viewport(0, 0, cv.width, cv.height);
      const a = el.getBoundingClientRect(), b = win.getBoundingClientRect(), s = cv.width / a.width;
      this.rect = [(b.left - a.left) * s, (a.bottom - b.bottom) * s, b.width * s, b.height * s];
    },
    frame(t, dt) {
      if (!window.__manual && t > 1.5 && q > .5) { slow = dt > .026 ? slow + 1 : Math.max(0, slow - .5); if (slow > 24) { q *= .8; slow = 0; this.resize(); } }
      const u0 = u;
      if (target != null) { u = reduced ? target : damp(u, target, 3.2, dt); if (Math.abs(u - target) < .0006) { u = target; target = null; } }
      else if (hold > 0) hold -= dt;
      else if (rewind) { u -= dt * lerp(.12, .75, smooth(0, .25, Math.min(u, 1 - u) + .06)); if (u <= .012) { u = .012; rewind = false; hold = 3; } }
      else { u += dt / 46; if (u >= 1) { u = 1; rewind = true; hold = 5; } }
      const jump = (u - u0) * 60;
      if (!reduced) travel += dt * .62 + clamp(jump, -.35, .35);
      paint();
      const k = look(u), wall = k[24], night = 1 - smooth(.3, .75, k[23]);
      gl.uniform2f(U.uRes, cv.width, cv.height); gl.uniform4fv(U.uRect, this.rect);
      gl.uniform1f(U.uT, reduced ? 3 : t); gl.uniform1f(U.uTravel, travel);
      gl.uniform3fv(U.uTop, k.slice(1, 4)); gl.uniform3fv(U.uMid, k.slice(4, 7)); gl.uniform3fv(U.uLow, k.slice(7, 10)); gl.uniform3fv(U.uSun, k.slice(10, 13));
      const asp = this.rect[2] / this.rect[3];
      gl.uniform2f(U.uSunP, k[13] * Math.min(1, asp / 1.7), asp < 1 ? Math.min(k[14], .05) : k[14]);
      ['uMtn', 'uSnow', 'uForest', 'uWater', 'uStars', 'uAurora', 'uRain', 'uCloud', 'uLight'].forEach((n, i) => gl.uniform1f(U[n], k[15 + i]));
      gl.uniform1f(U.uLamp, night);
      el.style.setProperty('--day', wall.toFixed(3)); el.style.setProperty('--night', night.toFixed(3));
      el.style.setProperty('--sway', reduced ? 0 : (Math.sin(t * 9) * Math.sin(t * 2.3)).toFixed(3));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    set(v) { u = v; target = null; hold = 0; rewind = false; vis = -1; },
  };
}
export const TRAIN_STOPS = STOPS, TRAIN_LENGTH = LENGTH;
