// How the club is drawn. The light of every lamp is already in the corners, seven kinds of it kept apart, so each kind can
// rise and fall by itself: that is how the ring turns and its shadows turn with it. On top of that: the haze, worked out
// exactly along each line of sight; the black floors, which are a second picture of the room upside down; and polished
// things, which look into a small picture of the hall taken from its middle.
import { BREWS, MID, TOWER, UNIT, UVU, X } from './club';
import { BEAT, FRAMES, LONG } from './club.dance';
import { DIGITS, HANDS, HIGH, LIMBS, REACH } from './club.moves';
const f = (n: number) => (Number.isInteger(n) ? `${n}.` : `${n}`);
const TOP = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
`;
const NOISE = `
float h1(float n){ return fract(sin(n*91.345)*47453.5453); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p){ vec2 i=floor(p),g=fract(p); g=g*g*(3.-2.*g); return mix(mix(h2(i),h2(i+vec2(1,0)),g.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),g.x),g.y); }
float fbm(vec2 p){ return n2(p)*.55+n2(p*2.1+7.3)*.28+n2(p*4.3+3.1)*.17; }
`;
/** the haze: how much light it throws at the eye between here and there, and how much of what is there still gets through */
const AIR = `
uniform vec3 uSee; uniform float uT; uniform vec3 uQ[4]; uniform vec3 uQp[4]; uniform vec3 uRed,uBar; uniform float uThick;
float lamp(vec3 q,vec3 d,float a,float b,float s){ float m=dot(q,d),h=sqrt(max(dot(q,q)-m*m,0.)+s); return (atan((b-m)/h)-atan((a-m)/h))/h; }
vec3 air(vec3 o,vec3 d,float far,out float seen){
  float a=0.,b=far,k=(-9.-o.z)/(abs(d.z)<1e-4?1e-4:d.z); if(o.z>-9.) a=d.z<0.?min(k,far):far; else if(d.z>0.) b=min(b,k); // only the hall is thick with it
  vec3 c=vec3(0.); if(b>a){ vec3 m=o+d*clamp(dot(vec3(0.,2.4,-20.)-o,d),a,b); float puff=.80+.34*sin(m.x*.55+uT*.05+1.6*sin(m.z*.42-uT*.037))*sin(m.y*.9-uT*.045+m.z*.31);
    for(int i=0;i<4;i++) c+=uQ[i]*lamp(uQp[i]-o,d,a,b,1.5); c*=.030*puff; c+=uBar*(lamp(vec3(-11.7,1.7,-18.6)-o,d,a,b,1.1)+lamp(vec3(-11.7,1.7,-23.8)-o,d,a,b,1.1))*.020; c+=uRed*(lamp(vec3(-9.8,.8,-31.)-o,d,a,b,1.6)+lamp(vec3(9.8,.8,-31.)-o,d,a,b,1.6))*.016; c+=uRed*lamp(vec3(0.,1.5,-8.9)-o,d,a,b,1.2)*.008; }
  float in_=max(0.,(o.z>-9.?min(a,far):0.)-max(0.,o.z>0.&&d.z<0.?-o.z/d.z:0.)); if(o.z<-9.) in_=max(0.,far-b); c+=uRed*min(in_,9.)*.0042;
  seen=exp(-(max(b-a,0.)*.026+in_*.012)*uThick); return c*uThick; }
`;
/** haze lies thicker low down on the round floor, between the legs of the people */
const LOW = `
vec3 low(vec3 c,vec3 p,vec3 d,float far){ float r=length(p.xz-vec2(0.,-20.)); if(r>7.||p.y>1.2) return c; float h=max(p.y+1.05,0.),m=exp(-h/.62)*min(.62/max(-d.y,.09),far)*smoothstep(7.,5.6,r)*smoothstep(1.5,6.,far)*(1.-.75*smoothstep(3.,6.5,uSee.y))*(.75+.25*sin(p.x*1.3+uT*.21)*sin(p.z*1.1-uT*.17)); return c*exp(-m*.10)+(uQ[0]+uQ[1]+uQ[2]+uQ[3])*.25*m*.0075; }
`;
/** the lit rods, and where the ring is on them */
const RING = `
uniform vec4 uRing; uniform float uRoll; // crest, lean, tilt, 0
float roll(float a){ return .82+.30*sin(a-uRoll); }
float tip(float r,float a,float n){ float w=min(r/4.05,1.45),d=(r-uRing.x)/1.5; return 4.36+uRing.z*w*sin(a-uRing.y)+min(.40*d*d,2.1)+.10*sin(a*3.-uT*.09)+.06*sin(a*7.+uT*.05)+(n-.5)*.26; }
`;

export const CLUB_VS = TOP + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; layout(location=3) in vec2 aT; layout(location=4) in vec4 aA; layout(location=5) in vec4 aB;
uniform mat4 uVP; uniform vec3 uEye,uShift,uPivot,uG[7]; uniform vec4 uTilt; uniform vec2 uFlip;
out vec3 vP,vN,vM,vL; out vec2 vT; out vec2 vR; flat out vec3 vK;
void main(){ vec3 p=aP.xyz/${f(UNIT)}; p.z+=${f(MID)}; p+=uShift; vN=aN.xyz; if(uTilt.w!=0.){ vec3 q=p-uPivot,x=uTilt.xyz; float c=cos(uTilt.w),s=sin(uTilt.w); p=uPivot+q*c+cross(x,q)*s+x*dot(x,q)*(1.-c); vN=vN*c+cross(x,vN)*s+x*dot(x,vN)*(1.-c); } vP=p; vM=aC.rgb*aC.rgb; vT=aT/${f(UVU)}; vK=vec3(mod(aP.w,256.),floor(aP.w/256.)/15.,max(aN.w,0.)*4.);
  vec4 a=aA*aA*2.; vec3 b=aB.xyz*aB.xyz*2.; vL=uG[0]*a.x+uG[2]*a.z+uG[3]*a.w+uG[4]*b.x+uG[5]*b.y+uG[6]*b.z; vR=vec2(a.y,aB.w);
  p.y=p.y*uFlip.x+uFlip.y; gl_Position=uVP*vec4(p-uEye,1.); }`;

const CLUB_ALL = TOP + NOISE + AIR + LOW + `
in vec3 vP,vN,vM,vL; in vec2 vT; in vec2 vR; flat in vec3 vK; out vec4 o;
uniform sampler2DArray uPrint; uniform sampler2D uRefl; uniform samplerCube uEnv; uniform vec2 uRes; uniform float uWet,uDoor,uKind,uShine; uniform vec3 uG[7]; // uKind 0 the picture, 1 upside down for the floor, 2 the small one for polished things
/** what a polished thing sees: in the hall a picture of the hall, in the passage the passage itself */
vec3 around(vec3 p,vec3 r,float lod){
  if(uKind>1.5) return vec3(0.);
  if(p.z>-8.95){ if(p.z>0.) return vec3(0.); vec3 k=max((vec3(-1.3,0.,-9.)-p)/(r+1e-5*step(abs(r),vec3(1e-5))),(vec3(1.3,2.7,.0)-p)/(r+1e-5*step(abs(r),vec3(1e-5)))); float t=min(k.x,min(k.y,k.z)); vec3 h=p+r*t;
    if(t==k.x){ float q=fract(-h.z/.3),w=smoothstep(.12,.5,q)*smoothstep(1.,.8,q)*smoothstep(-.10,.45,-r.z); return uRed*mix(w,.18,smoothstep(3.,8.,t))*(.62*exp(-h.y*1.35)+.03); } if(t==k.z&&r.z<0.) return h.y<2.36?uQ[0]*.07*smoothstep(0.,1.2,h.y):vec3(.001); return vec3(.003,.0006,.0004); }
  vec3 q=r+1e-5*step(abs(r),vec3(1e-5)),k=max((vec3(-12.5,-1.05,-31.5)-p)/q,(vec3(12.5,9.5,-9.)-p)/q); float t=min(k.x,min(k.y,k.z)); return textureLod(uEnv,p+r*t-vec3(0.,3.3,-20.),lod).rgb; }
/** The drink. The glass bends what is behind it; the beer takes the blue out of it the more of it there is; a tube of ice stands in the middle, bubbles climb, foam lies on top, and on the cold outside are drops */
uniform float uLevel; float drop_; vec3 dropN;
const vec4 BREW[${BREWS.length}]=vec4[](${BREWS.map(([x, z, y, k]) => `vec4(${f(x)},${f(+(y + TOWER.foot * k).toFixed(4))},${f(z)},${f(k)})`).join(',')}); const float FULL[${BREWS.length}]=float[](${BREWS.map((q) => f(q[4])).join(',')});
float wide(float y){ return .108+.047*pow(max(sin(3.14159*clamp(y/${f(TOWER.tall)},0.,1.)),0.),.85); }
float fizz(vec3 p,float many,float quick){ float a=atan(p.x,p.z)*many/6.2832,c=floor(a),tall=many*1.05,up=p.y*tall-uT*quick*(.6+.7*h1(c+many)),k=floor(up),z=h2(vec2(c,k)); vec2 q=vec2(fract(a)-.5,fract(up)-.5)-(vec2(h2(vec2(k,c)),h2(vec2(c+3.,k+5.)))-.5)*.6; q.x*=length(p.xz)*6.6; float l=length(q),s=.035+.085*z*z; return smoothstep(s,s*.45,l)*step(.42,z)*(.5+.5*smoothstep(s*.2,s*.9,l)); }
vec3 brew(vec3 P,vec3 d,vec3 n){
  int w=0; float best=9e9; for(int i=0;i<${BREWS.length};i++){ vec3 q=P-BREW[i].xyz; float l=dot(q,q); if(l<best){ best=l; w=i; } } float k=BREW[w].w,full=w==0?uLevel:FULL[w]; vec3 p=(P-BREW[w].xyz)/k; float y0=${f(+(TOWER.tall * TOWER.wood).toFixed(4))},y1=${f(+(TOWER.tall * 0.93).toFixed(4))},lv=mix(y0+.004,y1-.028,clamp(full,0.,1.)),fo=lv+.026*min(1.,full*6.);
  // drops on the outside: beads that stand, and a few that have run
  { float a=atan(p.x,p.z); vec2 g=vec2(a*21.,p.y*150.),c=floor(g); float hh=h2(c); vec2 o_=vec2(h2(c+7.),h2(c+13.))*.5-.25,q=fract(g)-.5-o_; float r_=.10+.24*hh*hh,l=length(q*vec2(1.,1.1)),cold=smoothstep(fo+.02,lv-.05,p.y); drop_=step(.44,hh)*smoothstep(r_,r_*.6,l)*cold; vec3 side=normalize(vec3(n.z,0.,-n.x)); dropN=(side*q.x+vec3(0.,1.,0.)*q.y)*2.6/max(r_*4.,.3); }
  vec3 N=normalize(n+dropN*drop_*.8),rd=refract(d,N,.745); if(dot(rd,rd)<.01) rd=reflect(d,N); float A=dot(rd.xz,rd.xz)+1e-5,t=max(-2.*dot(p.xz,rd.xz)/A,.004); if(rd.y<-1e-3) t=min(t,(p.y-y0)/-rd.y); if(rd.y>1e-3) t=min(t,(y1-p.y)/rd.y); vec3 q=p+rd*t;
  // the ice: a clear tube in the middle, white where it is cut and at its edges
  float ri=.036,B=dot(p.xz,rd.xz),C=dot(p.xz,p.xz)-ri*ri,D=B*B-A*C; float ti=D>0.?(-B-sqrt(D))/A:9.,edgeI=D>0.?1.-sqrt(D/(A*ri*ri+1e-6)):0.; vec3 pi_=p+rd*ti; bool ice=ti>0.&&ti<t&&pi_.y<lv-.006&&pi_.y>y0;
  vec3 behind=around(P+rd*t*k,normalize(rd+vec3(q.x,0.,q.z)*1.6),1.2),c; float from=1.-smoothstep(y0,y1,p.y);
  if(p.y>fo){ // above the beer: only glass, and the far side of it; looking down, the foam from above
    float tf=rd.y<-1e-3?(p.y-fo)/-rd.y:9.; c=behind*.8+vec3(.012,.008,.004); if(tf<t){ vec3 h=p+rd*tf; c=vec3(.80,.56,.27)*(.30+.06*n2(h.xz*120.)); } c+=vec3(.25,.18,.10)*pow(1.-abs(dot(n,d)),3.)*.25; return c+drop_*.02; }
  if(p.y>lv){ float an=atan(p.x,p.z),b=n2(vec2(an*62.,p.y*420.)),b2=n2(vec2(an*150.+9.,p.y*1000.)); return vec3(.86,.60,.29)*(.40+.10*b+.09*b2)*mix(.72,1.10,smoothstep(lv,lv+.012,p.y))+vec3(1.,.5,.1)*.10*smoothstep(lv+.010,lv,p.y); }
  float tl=rd.y>1e-3?(lv-p.y)/rd.y:9.,L=min(t,tl); vec3 far_=tl<t?vec3(.55,.36,.13)*.55:behind*1.5+vec3(.05,.022,.004); if(ice){ float soft_=smoothstep(.04,.62,sqrt(max(D,0.)/(A*ri*ri+1e-6))),cy=pi_.y/.041+.22*sin(floor(pi_.y/.041)*5.),kk=floor(cy),fy=fract(cy),seam=smoothstep(.0,.13,fy)*smoothstep(1.,.87,fy),turn_=h1(kk)*3.,ia=atan(pi_.x,pi_.z)+turn_,cr=abs(n2(vec2(ia*1.6+kk*7.,pi_.y*46.))-.5),cut=smoothstep(.05,.0,cr)*.35,side_=.5+.5*sin(ia*2.); vec3 ic=mix(far_*.85+vec3(.10,.075,.045),vec3(.92,.80,.60),clamp(.10+.20*side_+cut+.45*(1.-seam),0.,1.)*.62); far_=mix(far_,ic,soft_*.85); L=mix(L,ti*.7+.3*L,soft_); }
  vec3 take=exp(-L*vec3(1.2,5.2,24.)); float glow=1.-exp(-L*9.); c=far_*take+vec3(1.,.47,.075)*glow*.16+vec3(1.,.47,.075)*glow*(.50*from*from+.10*smoothstep(lv-.05,lv,p.y));
  float z=0.; for(int i=0;i<3;i++){ float u=.12+.3*float(i); if(ice&&u*t>ti) break; z+=fizz(p+rd*t*u,62.+21.*float(i),2.6+.7*float(i))*(1.-.22*float(i)); } c+=vec3(1.,.78,.42)*z*(.20+.35*from); c+=vec3(1.,.8,.5)*smoothstep(.010,.0,abs(lv-p.y))*.14;
  float rimd=abs(dot(n,d)); c*=mix(.30,1.,smoothstep(.0,.34,rimd)); c+=vec3(1.,.62,.24)*smoothstep(.40,.26,rimd)*smoothstep(.10,.22,rimd)*.22; /* thick glass: a dark line at its edge and a bright one inside that */
  float mist=(.05+.30*smoothstep(.45,.85,n2(vec2(atan(p.x,p.z)*4.,p.y*17.+3.))))*smoothstep(y0+.02,lv,p.y)+.03; c=mix(c,vec3(.34,.25,.15),mist*(1.-drop_)); return c*1.05+drop_*(vec3(.09,.06,.03)+vec3(1.,.8,.5)*.35*pow(max(dot(reflect(d,N),normalize(vec3(-.8,.5,.1))),0.),24.)); }
void main(){
  vec3 to=vP-uSee; float far=length(to); vec3 d=to/far,n=normalize(vN); if(dot(n,d)>0.) n=-n; if(uKind>.5&&uKind<1.5&&vP.y<uWet+.008) discard;
  int s=int(vK.x+.5); float g=vK.y,e=vK.z,rough=.35,metal=0.,film=0.; vec3 alb=vM,add=vec3(0.),bump=vec3(0.); bool flat_=n.y>.9&&abs(vP.y-uWet)<.02&&uKind<.5&&g>.8;
  float red=vR.x; if(vP.z>.002){ float k=1.2/(vP.z+1.2),x=abs(vP.x*k),w=uDoor*1.15; red*=mix(.22,1.,uDoor*.3+.7*smoothstep(w+.10+vP.z*.05,w-.16-vP.z*.03,x)*step(.01,uDoor)); }
  vec3 L=vL+uG[1]*red;
  if(s<30){ vec4 t=texture(uPrint,vec3(vT,vK.x)); alb*=t.rgb*t.rgb*1.12; rough=mix(.75,.08,g); if(s==10) metal=.7; if(s==28){ add=vM*t.r*t.r*e*1.6; e=0.; alb=vec3(0.); } }
  else if(s==${X.lacquer}){ rough=.05+.10*fbm(vP.zy*3.+vP.x*2.); if(vP.z<-9.) bump=vec3(n2(vP.xy*9.+vP.z*7.)-.5,n2(vP.yz*9.)-.5,n2(vP.zx*9.+vP.y*5.)-.5)*.006; film=.06; }
  else if(s==${X.tiles}){ vec2 q=vP.xz/1.2+vec2(.5,.0),c=abs(fract(q)-.5),w=fwidth(q); float line=smoothstep(.5-.0026-w.x,.5-.0016,c.x); line=max(line,smoothstep(.5-.0026-w.y,.5-.0016,c.y)); float soak=fbm(vP.xz*.55); rough=mix(.05,.30,smoothstep(.42,.70,soak)); alb*=1.-.7*line; bump=vec3(n2(vP.xz*3.1)-.5,0.,n2(vP.zx*3.3+9.)-.5)*.006+vec3(h2(floor(q))-.5,0.,h2(floor(q)+7.)-.5)*.007; film=.07*(1.-line); }
  else if(s==${X.resin}){ float soak=fbm(vP.xz*.8+3.); rough=mix(.04,.34,smoothstep(.40,.72,soak)); bump=vec3(n2(vP.xz*2.2+uT*.03)-.5,0.,n2(vP.zx*2.4-uT*.03)-.5)*.010; film=.08; }
  else if(s==${X.asphalt}){ float soak=fbm(vP.xz*.9); float puddle=smoothstep(.40,.56,soak); rough=mix(.42,.03,puddle); alb*=mix(1.2,.45,puddle)*(.7+.6*n2(vP.xz*60.)); bump=vec3(n2(vP.xz*46.)-.5,0.,n2(vP.zx*46.+5.)-.5)*mix(.09,.004,puddle); film=mix(.03,.09,puddle); }
  else if(s==${X.brass}){ metal=1.; rough=.16+.12*n2(vec2(vT.x*4.,vT.y*160.)); alb*=.86+.28*n2(vP.xy*14.+vP.z*11.); }
  else if(s==${X.hide}){ float gr=n2(vP.xy*430.+vP.z*390.)*.6+n2(vP.zy*210.+vP.x*190.)*.4,cre=n2(vec2(vP.x*16.+vP.z*13.,vP.y*5.)); alb*=.90+.12*gr+.10*cre; bump=vec3(gr-.5)*.028+vec3(cre-.5)*.05; rough=.34; film=.045; }
  else if(s==${X.mirror}){ rough=.02; metal=1.; alb*=.92+.08*n2(vec2(vP.z*.8,vP.y*7.)); bump=vec3(0.,n2(vP.zy*1.3)-.5,n2(vP.yz*1.3+4.)-.5)*.004; }
  else if(s==${X.wall}){ float gr=fbm(vP.xy*vec2(5.,1.2)+vP.z*5.); alb*=.6+.8*gr; bump=vec3(n2(vP.xy*34.+vP.z*31.)-.5)*.10; rough=.55; film=.012; }
  else if(s==${X.cavity}){ float h=vT.y,z=-vP.z; float q=fract((z-.3)/.3); add=uRed*(.95*exp(-h*4.2)+.20*exp(-h*1.1)+.035)*(.34+.66*smoothstep(1.,.15,q))*(.86+.14*sin(z*.7-uT*.11)); alb=vec3(0.); L=vec3(0.); e=0.; }
  else if(s==${X.beer}){ float edge=abs(dot(n,d)),a=atan(n.x,n.z); add=mix(vec3(1.,.20,.010),vec3(1.,.50,.060),pow(edge,1.4))*(.06+.40*pow(edge,1.9))*.62; float c=floor(a*4.),up=vP.y*52.-uT*(.5+.4*h1(c)),q=length(vec2(fract(a*4.)-.5,fract(up)-.5)); if(e>.7){ /* it is running: streaks of light slide down it, long ones, faster than an eye can hold */ float ro=vP.y*26.+uT*19.; add=mix(vec3(1.,.36,.03),vec3(1.,.66,.20),edge)*(.16+.20*edge)*(.75+.5*n2(vec2(a*2.2,ro)))+vec3(1.,.86,.58)*pow(n2(vec2(a*3.+4.,ro*.6)),5.)*.9; } else add+=vec3(1.,.72,.34)*smoothstep(.16,.04,q)*step(.6,h2(vec2(c,floor(up))))*.16*edge; alb=vec3(0.); film=.05; rough=.1; e=0.; }
  else if(s==${X.brew}){ add=brew(vP,d,n); alb=vec3(0.); film=.055; rough=.03; e=0.; if(drop_>0.) bump=dropN*drop_; }
  else if(s==${X.heel}){ vec3 rr=refract(d,n,.67); add=around(vP,dot(rr,rr)<.01?reflect(d,n):rr,1.8)*.55+vec3(.16,.075,.016)*pow(abs(dot(n,d)),2.)*.5+vec3(1.,.72,.36)*pow(1.-abs(dot(n,d)),4.)*.10; alb=vec3(0.); film=.10; rough=.04; e=0.; }
  else if(s==${X.oak}){ float st=vT.x,k=floor(st),fx=fract(st),gap=smoothstep(.0,.05,fx)*smoothstep(1.,.95,fx),gr=n2(vec2(fx*9.+k*17.,vT.y*3.+k*5.))*.6+n2(vec2(fx*38.+k*7.,vT.y*11.))*.4; alb*=(.55+.9*gr)*(.8+.45*h1(k+3.))*mix(.22,1.,gap); bump=(vec3(n.z,0.,-n.x)*(smoothstep(.1,.0,fx)-smoothstep(.9,1.,fx))*.35); rough=.30+.2*gr; film=.035; }
  else if(s==${X.foam}){ alb*=.46+.12*n2(vP.xz*420.+vP.y*300.); add=alb*(uBar*.10+vec3(.16,.09,.035)); e=0.; rough=.9; film=0.; }
  else if(s==${X.behind}){ add=alb*e*(1.75*exp(-vT.y*3.3)+.13)*(.8+.4*n2(vec2(vP.z*1.7,vP.y*.7))); alb=vec3(0.); e=0.; }
  else if(s==${X.flask}){ float edge=abs(dot(n,d)); add=alb*mix(alb,vec3(1.),.25)*e*(.10+1.25*pow(edge,2.2)); alb*=.05; e=0.; film=.075; rough=.03; }
  else if(s==${X.ice}){ add=vec3(.05,.035,.022)+L*.25; alb*=.25; rough=.05; film=.22; }
  if(uKind>1.5){ film=0.; }
  vec3 N=normalize(n+bump),r=reflect(d,N); float c=clamp(-dot(N,d),0.,1.),fr=pow(1.-c,5.);
  vec3 col=alb*L*(1.-metal*.75);
  if(uKind<1.5){ if(flat_){ vec2 q=gl_FragCoord.xy/uRes+vec2(N.x-n.x,N.z-n.z)*vec2(.9,1.6)*min(1.,3./far+.15); vec3 m=textureLod(uRefl,q,rough*9.).rgb*.7+textureLod(uRefl,q,rough*9.+2.2).rgb*.3; m*=1.6*(film+.92*fr); vec3 other=around(vP,r,rough*7.)*(max(film,g*.03)+.75*fr*(1.-rough))*mix(.35,1.,vR.y)*1.35; col+=mix(other,m,uShine); } // while the mirror goes from one floor to another, this one sees the room the way everything else does
    else { vec3 m=around(vP,r,rough*7.); float shade=mix(.35,1.,vR.y); if(metal>.5) col+=m*alb*1.9*shade; else if(film>0.||g>.3) col+=m*(max(film,g*.03)+.75*fr*(1.-rough))*shade*1.35; } }
  if(metal>.5) col+=alb*L*pow(max(dot(N,normalize(vec3(0.,1.,0.)-d)),0.),24.)*.9;
  col+=alb*e*1.6+add; float seen; vec3 a=air(uSee,d,far,seen); col=low(col*seen+a,vP,d,far); if(!(dot(col,col)<1e4)) col=a; o=vec4(min(col,vec3(4.5)),1.); }`;

/** glass is only what shines on it */
const DRINK = [X.beer, X.brew, X.heel], lineOf = (n: number) => `  else if(s==${n}){`;
/** Everything but the drinks; and the drinks, which look through themselves and cost as much as all the rest together. Two small programs run much faster than one that knows both */
export const CLUB_FS = CLUB_ALL.replace(/\/\*\* The drink\.[^]*?(?=void main)/, '').split('\n').filter((l) => !DRINK.some((n) => l.startsWith(lineOf(n)))).join('\n');
export const DRINK_FS = CLUB_ALL.split('\n').filter((l) => !/^ {2}else if\(s==\d+\)/.test(l) || DRINK.some((n) => l.startsWith(lineOf(n)))).join('\n').replace(/^ {2}if\(s<30\).*$/m, '  if(s<30){ }');
export const GLASS_FS = TOP + NOISE + AIR + `
in vec3 vP,vN,vM,vL; in vec2 vT; in vec2 vR; flat in vec3 vK; out vec4 o; uniform samplerCube uEnv; uniform float uKind,uWet;
void main(){ vec3 to=vP-uSee; float far=length(to); vec3 d=to/far,n=normalize(vN); if(dot(n,d)>0.) n=-n; if(uKind>.5&&vP.y<uWet+.008) discard; float c=clamp(-dot(n,d),0.,1.),fr=.05+.95*pow(1.-c,4.); vec3 r=reflect(d,n),rr=r+1e-5*step(abs(r),vec3(1e-5)),k=max((vec3(-12.5,-1.05,-31.5)-vP)/rr,(vec3(12.5,9.5,-9.)-vP)/rr); float t=min(k.x,min(k.y,k.z)); vec3 m=textureLod(uEnv,vP+r*t-vec3(0.,3.3,-20.),.6).rgb; float seen; air(uSee,d,far,seen); m=(m*fr*1.5+vL*fr*.10)*seen; if(!(dot(m,m)<1e4)) m=vec3(0.); o=vec4(min(m,vec3(2.)),1.); }`;

/** a thousand rods hung like rain that stopped. They are wide enough to see from anywhere, and dimmer for it */
export const ROD_VS = TOP + `uniform float uT; ` + RING + `
layout(location=0) in vec2 aQ; layout(location=1) in vec4 iR; uniform mat4 uVP; uniform vec3 uEye,uSee; uniform vec2 uFlip; uniform float uPx;
out vec3 vP; out float vD,vX; flat out vec4 vI;
void main(){ float a=atan(iR.x,iR.y),r=iR.z,y=tip(r,a,iR.w),l=8.4-y,k=aQ.y; vec3 p=vec3(iR.x,y+l*k*k,iR.y-20.); vec3 to=p-uSee; float far=length(to),real=.0075,w=max(real,uPx*far*.62); vec3 side=normalize(cross(vec3(0.,1.,0.),to)+vec3(1e-5,0.,0.)); p+=side*aQ.x*w; vP=p; vD=l*k*k; vX=aQ.x; float c=(r-uRing.x)/.72; vI=vec4(exp(-c*c),min(1.,real/w)*smoothstep(.7,2.0,length(to.xz)),roll(a),iR.w); /* one right in front of the eye is not there */ p.y=p.y*uFlip.x+uFlip.y; gl_Position=uVP*vec4(p-uEye,1.); }`;
export const ROD_FS = TOP + AIR + `in vec3 vP; in float vD,vX; flat in vec4 vI; out vec4 o; uniform vec3 uGold,uDeep; uniform float uKind,uWet;
void main(){ vec3 to=vP-uSee; float far=length(to),seen; air(uSee,to/far,far,seen); float i=vI.x,up=vD,e=1.7*exp(-up/.055)+1.1*exp(-up/.34)+.22*exp(-up/1.15); vec3 c=mix(uDeep,uGold,clamp(i*1.35-.05,0.,1.))*(i*3.6+.075+.05*vI.w)*vI.z*e+vec3(.010,.0055,.003)*(1.-i*.4); c=mix(c,vec3(max(c.r,.0))*vec3(1.,.82,.62),clamp(i*exp(-up/.07)*.55,0.,1.)); o=vec4(c*(1.15-.45*vX*vX)*vI.y*seen,1.); }`;

/** the light that hangs in the haze under the ring, like the rain that has not come down yet; and thin beams from the wheel */
export const VEIL_VS = TOP + `uniform float uT; ` + RING + `
layout(location=0) in vec2 aQ; uniform mat4 uVP; uniform vec3 uEye,uSee; uniform vec2 uFlip; uniform float uOut; out vec3 vP; out float vA,vD,vF;
void main(){ float a=aQ.x*6.2831853,r=uRing.x+uOut,y=mix(tip(uRing.x,a,.5)+.1,-1.05,aQ.y); vec3 p=vec3(sin(a)*r,y,cos(a)*r-20.); vP=p; vA=a; vD=aQ.y; vec3 v=normalize(p-uSee); vF=abs(v.x*sin(a)+v.z*cos(a))*inversesqrt(max(1.-v.y*v.y,.02)); p.y=p.y*uFlip.x+uFlip.y; gl_Position=uVP*vec4(p-uEye,1.); }`;
export const VEIL_FS = TOP + NOISE + RING.replace('uniform vec4 uRing;', 'uniform float uT; uniform vec4 uRing;') + `in vec3 vP; in float vA,vD,vF; out vec4 o; uniform vec3 uGold,uDeep; uniform float uOut;
void main(){ float a=vA/6.2831853,q=a*150.+uOut*31.,s=.5+.5*sin(q*6.2831853+3.*n2(vec2(a*38.,uT*.02))); s=pow(s,3.)*(.35+.65*n2(vec2(a*64.,uOut*5.)))*(.45+.55*n2(vec2(a*52.,vD*2.2+uT*.035))); float f=smoothstep(.0,.55,vF)*(exp(-vD*2.6)*.9+.10)*smoothstep(1.,.72,vD); o=vec4(mix(uDeep,uGold,exp(-vD*1.7))*s*f*roll(vA)*.085,1.); }`;
export const BEAM_VS = TOP + `layout(location=0) in vec2 aQ; layout(location=1) in vec3 iA; layout(location=2) in vec4 iB; uniform mat4 uVP; uniform vec3 uEye,uSee; uniform vec2 uFlip; out vec3 vP; out vec2 vQ; out float vI;
void main(){ vec3 d=iB.xyz-iA,p=iA+d*aQ.y; vec3 to=p-uSee,s=normalize(cross(d,to)); float w=mix(.035,.24,aQ.y); p+=s*aQ.x*w; vP=p; vQ=aQ; vI=iB.w*smoothstep(.0,.35,length(cross(normalize(d),normalize(to)))); p.y=p.y*uFlip.x+uFlip.y; gl_Position=uVP*vec4(p-uEye,1.); }`;
export const BEAM_FS = TOP + NOISE + `in vec3 vP; in vec2 vQ; in float vI; out vec4 o; uniform vec3 uGold; uniform float uT; void main(){ float x=exp(-vQ.x*vQ.x*4.)-.018,s=.72+.4*n2(vec2(vP.x*.8+vP.z*.7+uT*.09,vP.y*.9-uT*.06)); o=vec4(uGold*max(x,0.)*s*(1.-vQ.y*.72)*smoothstep(1.,.82,vQ.y)*vI,1.); }`;
/** specks in the air near you, turning over as they fall */
export const MOTE_VS = TOP + `layout(location=0) in vec4 aQ; uniform mat4 uVP; uniform vec3 uEye; uniform float uT,uPx; out float vI; void main(){ vec3 b=vec3(7.,4.4,7.),p=mod(aQ.xyz*b+vec3(.05*sin(uT*.11+aQ.w*40.),-uT*(.012+.02*aQ.w),.04*uT*(aQ.w-.5))-uEye,b)-b*.5; float d=length(p); vI=(.35+.65*pow(.5+.5*sin(uT*.5*(.5+aQ.w)+aQ.w*90.),3.))*smoothstep(3.4,1.2,d)*smoothstep(.35,.8,d)*step(p.z+uEye.z,-9.5); gl_Position=uVP*vec4(p,1.); gl_PointSize=max(1.4,.0034/(uPx*d)); }`;
export const MOTE_FS = TOP + `in float vI; out vec4 o; uniform vec3 uGold; void main(){ vec2 q=gl_PointCoord*2.-1.; o=vec4(uGold*vI*max(0.,1.-dot(q,q))*.16,1.); }`;

/** the cloth across the passage: two halves of it, hanging in folds, drawn aside to let you by */
export const CLOTH_VS = TOP + `layout(location=0) in vec3 aQ; uniform mat4 uVP; uniform vec3 uEye; uniform vec2 uFlip; uniform float uCloth,uT; out vec3 vP,vN; out float vF;
void main(){ float s=aQ.z,k=aQ.x,w=mix(.19,1.17,uCloth),x=s*(1.16-w*(1.-k)*1.),f=k*${f(1.16 / 0.12)}*6.2831853,amp=mix(.075,.028,uCloth); float sw=.02*(1.-uCloth)*uCloth*4.*sin(aQ.y*2.); vec3 p=vec3(x,aQ.y*2.7,-2.2+sin(f)*amp+sw+.006*sin(uT*.6+aQ.y*3.+k*5.)); float slope=cos(f)*amp*${f(1.16 / 0.12)}*6.2831853/max(w,.1)*s; vP=p; vN=normalize(vec3(-slope,0.,1.)); vF=sin(f); p.y=p.y*uFlip.x+uFlip.y; gl_Position=uVP*vec4(p-uEye,1.); }`;
export const CLOTH_FS = TOP + NOISE + AIR + `in vec3 vP,vN; in float vF; out vec4 o; void main(){ vec3 to=vP-uSee; float far=length(to); vec3 d=to/far,n=normalize(vN); if(dot(n,d)>0.) n=-n; vec3 alb=vec3(.030,.006,.006)*(.8+.4*n2(vP.xy*vec2(900.,900.))); float rim=pow(max(1.-abs(dot(n,d)),0.),2.); vec3 c=alb*(.30+.55*max(n.x*.5+n.z*.7,0.)+.35*(vF*.5+.5))*vec3(1.,.8,.75)+vec3(.05,.006,.003)*rim*.30*exp(-vP.y*.5); float seen; vec3 a=air(uSee,d,far,seen); o=vec4(c*seen+a,1.); }`;

/** the crowd: mostly shapes. The ring lights their hair and shoulders, the haze stands behind them, and they move slowly, each a little off from the next */
export const CROWD_VS = TOP + `precision highp usampler2DArray; precision highp usampler2D; ` + AIR + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; layout(location=5) in vec4 aB; layout(location=3) in vec4 iA; layout(location=4) in vec4 iB;
uniform usampler2DArray uMove; uniform usampler2D uHand; uniform vec3 uRest[${LIMBS + DIGITS}]; uniform vec3 uSkin; uniform mat4 uVP; uniform vec3 uEye; uniform vec2 uFlip; uniform int uFine; uniform vec4 uPool; uniform vec4 uFace; uniform float uWho,uPlain; out vec3 vP,vN,vL,vC; out vec4 vF; flat out float vG;
vec4 turn(uint p){ uint k=p&3u; vec3 a=(vec3(float((p>>2)&1023u),float((p>>12)&1023u),float(p>>22))/1023.-.5)*1.41421356; float s=sqrt(max(0.,1.-dot(a,a))); return k==0u?vec4(s,a):k==1u?vec4(a.x,s,a.yz):k==2u?vec4(a.xy,s,a.z):vec4(a,s); }
vec3 spot(uint p){ return vec3((float(p&2047u)/2047.-.5)*${f(REACH * 2)},(float((p>>11)&1023u)/1023.-.5)*${f(REACH * 2)},float(p>>21)/2047.*${f(HIGH)}); }
vec3 spin(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void limb(int b,ivec2 f,float k,int pg,out vec4 q,out vec3 at){ uvec2 A=texelFetch(uMove,ivec3(b,f.x,pg),0).rg,B=texelFetch(uMove,ivec3(b,f.y,pg),0).rg; vec4 a=turn(A.x),c=turn(B.x); q=normalize(mix(a,dot(a,c)<0.?-c:c,k)); at=mix(spot(A.y),spot(B.y),k); }
void bone(int b,ivec2 f,float k,int pg,out vec4 q,out vec3 at){ if(b<${LIMBS}){ limb(b,f,k,pg,q,at); return; } vec4 h; vec3 w; limb(b<${LIMBS + DIGITS / 2}?${HANDS[0]}:${HANDS[1]},f,k,pg,h,w); uvec2 D=texelFetch(uHand,ivec2(b-${LIMBS},pg),0).rg; vec4 g=turn(D.x); q=vec4(h.w*g.xyz+g.w*h.xyz+cross(h.xyz,g.xyz),h.w*g.w-dot(h.xyz,g.xyz)); at=w+spin(h,(spot(D.y)-vec3(0.,0.,${f(HIGH / 2)}))*.25); }
void main(){ float at=mod(uT+iB.y*${f(BEAT)},${f(LONG)})*${f(FRAMES / LONG)}; int f0=int(at)%${FRAMES}; ivec2 fr=ivec2(f0,(f0+1)%${FRAMES}); float k=fract(at); vF=vec4(0.); int page=int(iB.w+.5); vec3 v0=aP.xyz*(2.4/32767.),n0; { vec2 e=aN.xy*2.-1.; n0=vec3(e,1.-abs(e.x)-abs(e.y)); if(n0.z<0.) n0.xy=(1.-abs(n0.yx))*vec2(n0.x<0.?-1.:1.,n0.y<0.?-1.:1.); n0=normalize(n0); }
  if(aP.w>19.5&&aP.w<20.5){ int b=int(aB.x+.5); uint a=texelFetch(uMove,ivec3(b,fr.x,page),0).g,c=texelFetch(uMove,ivec3(b,fr.y,page),0).g; if(a==0u){ gl_Position=vec4(2.,2.,2.,1.); vP=vN=vL=vC=vec3(0.); vG=0.; return; } if(c==0u) k=0.; } /* a thing is in the hand or it is not: never halfway there */
  float w1=fract(iB.x*61.3),w2=fract(iB.x*23.9); /* what they put on tonight */ bool vest=w1<.16,mesh=w1>=.16&&w1<.30,loose=w1>=.30&&w1<.55,wideLeg=w2<.34; if(aP.w<2.5&&aP.w>1.5&&loose) v0+=n0*(.010+.020*smoothstep(1.25,.95,v0.z)+.012*smoothstep(.20,.30,abs(v0.x))); if(aP.w>7.5&&aP.w<8.5&&wideLeg) v0+=vec3(n0.xy,0.)*.042*smoothstep(.80,.12,v0.z); if(aP.w>21.5&&aP.w<24.5){ float on_=aP.w<22.5?step(.90,w2):0.; if(on_<.5){ gl_Position=vec4(2.,2.,2.,1.); vP=vN=vL=vC=vec3(0.); vG=0.; return; } }
  if(aP.w==1.||aP.w==7.){ vec2 q=(v0.xz-uFace.xy)*uFace.zw; vF=vec4(q,uWho,smoothstep(-.050,-.074,v0.y)*smoothstep(.5,.40,abs(q.x-.5))*smoothstep(1.02,.94,q.y)); if(uFine<4||uPlain>.5) n0=normalize(mix(n0,normalize((v0-vec3(0.,-.015,uFace.y+.46/uFace.w))*vec3(1.,1.1,.6)),.82*vF.w)); /* the plainer heads have holes for eyes and mouth: the light must not fall into them */ } /* the face: a small picture of it, laid on from the front */
  vec4 W=vec4(aN.zw,aC.a,0.); W.w=max(0.,1.-W.x-W.y-W.z); vec3 m=vec3(0.),nm=vec3(0.); float sum=0.; for(int i=0;i<uFine;i++) if(W[i]>.01){ int b=int(aB[i]+.5); vec4 q; vec3 j; bone(b,fr,k,page,q,j); m+=(j+spin(q,v0-uRest[b]))*W[i]; nm+=spin(q,n0)*W[i]; sum+=W[i]; } m*=iB.z/sum;
  vec3 p=vec3(m.x,m.z,-m.y),n=vec3(nm.x,nm.z,-nm.y); float c=cos(iA.w),s=sin(iA.w); p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c); n.xz=vec2(n.x*c+n.z*s,-n.x*s+n.z*c); p+=iA.xyz; vP=p; float kind=aP.w; if(kind>3.5&&kind<6.5){ vec3 out_=normalize(vec3(p.x-iA.x,.12,p.z-iA.z)+1e-5); n=normalize(normalize(n+1e-5)*.22+out_); } /* hair takes the light as one smooth form, not strand by strand */ vN=n; vG=kind>20.5&&kind<21.5?1.:kind>3.5&&kind<6.5?-1.:0.;
  vec3 l=vec3(0.); for(int i=0;i<4;i++){ vec3 v=uQp[i]+vec3(0.,.1,0.)-p; float d2=dot(v,v); l+=uQ[i]*max(dot(n,v)*inversesqrt(d2)*.8+.2,0.)/(d2+1.4)*5.2; }
  { vec3 v=vec3(-11.4,1.8,clamp(p.z,-26.,-16.))-p; float d2=dot(v,v); l+=uBar*max(dot(n,v)*inversesqrt(d2)*.8+.2,0.)/(d2+.8)*1.1; } for(int i=0;i<2;i++){ vec3 v=vec3(float(i)*19.6-9.8,.9,-31.)-p; float d2=dot(v,v); l+=uRed*max(dot(n,v)*inversesqrt(d2)*.8+.2,0.)/(d2+1.)*1.7; }
  if(p.x>7.&&p.y<3.){ vec3 v=vec3(10.6,1.75,p.z>-16.7?-14.7:p.z<-20.7?-22.7:-18.7)-p; float d2=dot(v,v); l+=vec3(1.,.5,.18)*max(dot(n,v)*inversesqrt(d2)*.8+.2,0.)/(d2+.25)*.24; } // the lamp on their table
  if(p.z<-28.3&&abs(p.x)<2.){ vec3 v=vec3(.95,1.75,-28.35)-p; float d2=dot(v,v); l+=vec3(1.,.55,.22)*max(dot(n,v)*inversesqrt(d2)*.8+.2,0.)/(d2+.3)*.22; v=vec3(-1.1,2.6,-30.)-p; d2=dot(v,v); l+=vec3(1.,.30,.10)*max(dot(n,v)*inversesqrt(d2)*.75+.25,0.)/(d2+.5)*.45; } // whoever plays: the little lamp on the desk, and something warm behind
  { vec3 v=uSee-p; float d2=dot(v,v); l+=(uQ[0]+uQ[1]+uQ[2]+uQ[3])*.25*max(dot(n,v)*inversesqrt(d2)*.7+.3,0.)*.085*smoothstep(6.5,1.5,sqrt(d2)); } // what the lit haze round you gives back to the faces near you
  { vec2 v=(p.xz-uPool.xy)/uPool.z; l+=uQ[0]*uPool.w*exp(-dot(v,v))*max(n.y*.75+.3,0.)*step(p.y,2.); } // the lit patch that wanders over them
  if(kind<1.5) l*=1.+.75*smoothstep(7.5,2.5,length(uSee-p)); /* bare skin near you: soft and warm, so that a light, a brown and a dark one can be told apart */
  l/=1.+.30*max(l.r,l.g); vL=l*mix(.14,1.,smoothstep(.1,1.45,p.y-iA.y)); vec3 t=aC.rgb*aC.rgb; bool cloth=kind==2.; float pk=fract(iB.x*13.7); /* seven in ten wear black, or nearly */ vec3 wear=pk<.36?vec3(.009):pk<.72?vec3(.018,.017,.021):pk<.80?vec3(.040,.042,.048):pk<.87?vec3(.013,.021,.055):pk<.935?vec3(.058,.008,.014):pk<.98?vec3(.038,.040,.017):vec3(.17,.18,.20); vC=cloth?mix(t*.25,wear,.96):t; if(cloth&&abs(aP.x*(2.4/32767.))>.185){ if(vest) vC=min(uSkin,vec3(.22)); else if(mesh) vC=mix(vC,min(uSkin,vec3(.22)),.38); } if(kind==3.) vC=vec3(.020); if(kind==8.||kind==9.){ int lk=int(fract(iB.x*41.9)*4.); vC=mix(t*.3,lk==0?vec3(.016):lk==1?vec3(.022,.032,.060):lk==2?vec3(.050,.040,.028):vec3(.028,.028,.032),.85); }
  bool hair=kind>=4.&&kind<=6.; if(hair) vC=min(vC*.45,vec3(.018)); if(hair&&fract(iB.x*29.3)>.93) vC=vec3(.060,.022,.010); /* a few have brown in it */ if(kind<2.){ float y=dot(vC,vec3(.3,.55,.15)); vC*=min(1.,.27/max(y,.01)); } vC=max(vC,hair?vec3(.0065,.006,.006):vec3(.018,.015,.014)); if(cloth) vC=min(vC,vec3(.30)); if(kind>19.5&&kind<20.5) vC=t*2.6; if(kind>21.5&&kind<23.5) vC=vec3(.016,.015,.018); if(kind>23.5) vC=vec3(.62,.62,.66); p.y=p.y*uFlip.x+uFlip.y; gl_Position=uVP*vec4(p-uEye,1.); }`;
export const CROWD_FS = TOP + AIR + LOW + `in vec3 vP,vN,vL,vC; in vec4 vF; flat in float vG; uniform sampler2DArray uFaces; out vec4 o; uniform float uKind,uWet; void main(){ if(uKind>.5&&uKind<1.5&&vP.y<uWet+.008) discard; vec3 to=vP-uSee; float far=length(to); vec3 d=to/far,n=normalize(vN); float rim=pow(max(1.-abs(dot(n,d)),0.),2.4); vec3 L=vL*(1.+.85*smoothstep(12.,4.,far)),C=vC; if(vF.w>.01){ vec3 t=texture(uFaces,vF.xyz).rgb; t*=t; t*=min(1.,.27/max(dot(t,vec3(.3,.55,.15)),.01)); C=mix(C,max(t,vec3(.010,.008,.007)),vF.w*step(abs(vF.x-.5),.5)*step(abs(vF.y-.5),.5)); } vec3 c=C*L+L*(rim*.13+.05*max(n.y,0.)*rim)*(vG<-.5?.10:1.)+(vG<-.5?.055:1.)*uQ[0]*pow(max(1.-abs(dot(n,d)),0.),2.)*max(n.y*.75+.35,0.)*.145*smoothstep(9.,2.5,far)*smoothstep(-.4,.5,vP.y)+vL*max(n.y,0.)*max(n.y,0.)*mix(vG<-.5?.004:.035,vG<-.5?.028:.13,smoothstep(3.,6.,uSee.y)); if(vG>.5) c=vec3(.42,.5,.62)*max(-dot(n,d),0.)*.5; float seen; vec3 a=air(uSee,d,far,seen); if(vP.z<-28.5&&abs(vP.x)<1.6) c+=vec3(1.,.42,.14)*pow(max(1.-abs(dot(n,d)),0.),1.8)*(vG<-.5?.085:.03); c=low(c*seen+a,vP,d,far); if(!(dot(c,c)<1e4)) c=a; o=vec4(min(c,vec3(3.)),1.); }`;
