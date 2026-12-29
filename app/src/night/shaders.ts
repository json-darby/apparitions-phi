// The ride's look. One rule holds it together: light is worked out properly (street lamps, shop glow, headlights, a wet
// road that mirrors the city), then every surface is drawn as glowing dots that stay fixed to it in 3D and keep the same
// size on screen near and far, like the faces in the rest of the app.
import { PATH_N } from './world';

export const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

/** road space to world space */
export const BEND = `
uniform vec4 uPath[${PATH_N}]; uniform vec4 uAux[${PATH_N}]; uniform float uPz; uniform float uStep; uniform mat4 uVP; uniform float uMirror;
vec3 gR, gF;
vec3 bend(vec3 p, out vec4 aux){
  float u=clamp((p.z-uPz)/uStep,0.6,${PATH_N - 4}.); float s=u-.5; int i=int(floor(s)); float f=s-float(i);
  vec3 a=uPath[i].xyz,b=uPath[i+1].xyz,c=uPath[i+2].xyz;
  vec3 o=a*(.5*(1.-f)*(1.-f))+b*(.5+f-f*f)+c*(.5*f*f);
  gF=normalize((b-a)*(1.-f)+(c-b)*f); gR=normalize(vec3(gF.z,0.,-gF.x));
  int j=int(floor(u)); aux=mix(uAux[j],uAux[j+1],u-float(j));
  return o+gR*p.x+vec3(0.,p.y*uMirror,0.);
}`;

export const NOISE = `
float h1(float p){p=fract(p*.1031);p*=p+33.33;return fract(p*(p+p));}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.03+7.1)*.25+vn(p*4.1+3.7)*.125+vn(p*8.3+1.3)*.0625;}
vec3 hsv(float h,float s,float v){vec3 k=clamp(abs(mod(h*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.);return v*mix(vec3(1),k,s);}`;

/** all light in the city, for a point and a facing in road space */
export const LIGHT = `
uniform sampler2D uStrip; uniform vec3 uCam; uniform vec3 uBike; uniform float uTime; uniform vec3 uHaze;
uniform vec4 uStreet; uniform vec2 uHead; // where this street starts, how long it is, what kind, which side the water is; which way your headlight points
bool isK(float k){return abs(uStreet.z-k)<.5;}
vec3 lampCol(float k){ return isK(4.)?vec3(1.,.74,.44):h1(k*7.13+uStreet.x)<.26?vec3(1.,.60,.26):vec3(.86,.95,1.);}
float lampOn(float k){ return step(-.5,k)*step((k+.5)*30.,uStreet.y-13.); }
/** what light looks like on things at two in the morning: nearly no colour, and it falls away into black */
vec3 night(vec3 c,float hue){ float l=dot(c,vec3(.3,.55,.15)); vec3 g=mix(l*vec3(1.,.99,.96),c,hue); return g*smoothstep(-.015,.10,l); }
vec3 stripT(float z,float r){ vec3 c=texture(uStrip,vec2((z+1.)/16384.,r)).rgb; return c*(isK(2.)?2.3:2.1); }
vec3 stripL(float z){return stripT(z,.25);}
vec3 stripR(float z){return stripT(z,.75);}
float gTall=1.; // how much of a junction's tall light this surface gets
vec3 lightAt(vec3 p,vec3 n,vec4 aux){
  vec3 L=vec3(.022,.023,.027)*(1.1+.7*n.y)+uHaze*.7;
  float dl=max(p.x+aux.y,.05),dr=max(aux.y-p.x,.05),hy=3.-p.y;
  vec3 a=normalize(vec3(-dl-.6,hy,0.)),b=normalize(vec3(dr+.6,hy,0.));
  float up=exp(-max(p.y-3.4,0.)*.17);
  L+=stripL(p.z)*up*(max(dot(n,a),0.)*.95+.13)/(1.+dl*dl*.028);
  L+=stripR(p.z)*up*(max(dot(n,b),0.)*.95+.13)/(1.+dr*dr*.028);
  if(aux.z>.01){ float zl=p.z-uStreet.x,k0=floor(zl/30.); vec3 pl=vec3(p.xy,zl);
    for(float i=-1.;i<2.;i+=1.){ float k=k0+i,s=mod(k,2.)<1.?-1.:1.; if(lampOn(k)<.5) continue; vec3 q=vec3(s*(aux.x-1.3),8.3,(k+.5)*30.)-pl; float d2=dot(q,q);
      L+=lampCol(k)*aux.z*max(dot(n,q/sqrt(d2)),0.)*44./(d2+7.)*smoothstep(-2.6,1.4,q.y); } } // they have hoods: what is above them is dark
  if(uStreet.z<1.5||uStreet.z>2.5) for(float i=0.;i<2.;i+=1.){ vec3 q=vec3(0.,11.,uStreet.x+i*uStreet.y)-p; float d2=dot(q,q); L+=vec3(1.,.70,.40)*gTall*max(dot(n,q/sqrt(d2)),0.)*95./(d2+40.)*smoothstep(-2.,2.,q.y); } // the tall light over a junction
  vec3 h=p-uBike; h=vec3(h.x*uHead.y-h.z*uHead.x,h.y,h.x*uHead.x+h.z*uHead.y); if(h.z>0.&&h.z<90.){ float w=.9+h.z*.16,e=exp(-(h.x*h.x)/(w*w)-pow(max(p.y-1.1,0.)*.55,2.)); L+=vec3(1.,.93,.8)*e*(max(-dot(n.xz,uHead),0.)*.34+max(n.y,0.)*.42)*1.7/(1.+h.z*h.z*.0055)*smoothstep(.2,2.5,h.z); }
  return L;
}
/** what a shiny panel mirrors: the lamps sliding over it and the shop light either side */
vec3 sheen(vec3 p,vec3 n,vec4 aux){
  vec3 v=normalize(p-uCam),r=reflect(v,n); float fr=.05+.95*pow(clamp(1.-dot(-v,n),0.,1.),4.); vec3 c=uHaze*1.6;
  if(r.y>.02){ float t=(8.3-p.y)/r.y,z=p.z-uStreet.x+r.z*t,x=p.x+r.x*t,k=floor(z/30.),s=mod(k,2.)<1.?-1.:1.; c+=lampOn(k)*lampCol(k)*aux.z*7.*exp(-pow((z-(k+.5)*30.)*.42,2.)-pow((x-s*(aux.x-1.3))*.5,2.)); }
  float tx=r.x<0.?(-aux.y-p.x)/min(r.x,-.001):(aux.y-p.x)/max(r.x,.001),hy=p.y+r.y*tx,hz=p.z+r.z*min(tx,60.);
  c+=(r.x<0.?stripL(hz):stripR(hz))*exp(-pow((hy-3.)*.34,2.))*1.5;
  return c*fr;
}`;

/** dots that belong to the surface: a grid in metres whose spacing halves or doubles with distance, new dots growing in as it does */
export const DOTS = `
uniform float uPitch; uniform float uDots; uniform float uFar; uniform float uInk;
float dots(vec2 uv,vec2 dx,vec2 dy,float t,float keep,float tear){
  vec2 m=vec2(length(vec2(dx.x,dy.x)),length(vec2(dx.y,dy.y)))*uPitch+1e-7;
  vec2 l=log2(m),fl=floor(l),fr=l-fl,p=exp2(fl);
  vec2 q=uv/p,c=floor(q+.5),d=(q-c)*p,odd=mod(abs(c),2.);
  vec2 grow=mix(vec2(1.),1.-fr,odd); float w=grow.x*grow.y; vec2 at=c*p; float gone=vn(at*1.15+uTime*.05)*.72+h2(floor(at*23.+.5))*.42; w*=smoothstep(tear-.06,tear+.10,gone);
  float det=dx.x*dy.y-dy.x*dx.y; det=abs(det)<1e-12?1e-12:det;
  vec2 px=vec2(dy.y*d.x-dy.x*d.y,-dx.y*d.x+dx.x*d.y)/det;
  float dens=exp2(.5*(fr.x+fr.y)*.8);
  float r=uPitch*(.13+.42*sqrt(t))*dens*sqrt(w)*keep;
  return smoothstep(r+.62,r-.62,length(px))*smoothstep(.1,.6,r);
}
vec3 ink(vec3 col,vec3 q,vec3 n,float dist,float keep,float amount,float tear){
  if(!(dot(col,vec3(1.))<4e3)) col=vec3(.02); col=max(col,vec3(0.));
  vec3 dqx=dFdx(q),dqy=dFdy(q); vec3 a=abs(n);
  float L=max(col.r,max(col.g,col.b)),t=1.-exp(-L*1.55);
  if(uDots<.5) return col*keep;
  vec2 uv,dx,dy;
  if(a.x>a.y&&a.x>a.z){uv=q.zy;dx=dqx.zy;dy=dqy.zy;} else if(a.y>a.z){uv=q.xz;dx=dqx.xz;dy=dqy.xz;} else {uv=q.xy;dx=dqx.xy;dy=dqy.xy;}
  float m=dots(uv,dx,dy,t,keep,tear);
  vec3 hue=col/(L+1e-4);
  vec3 d=hue*(m*(t*1.75+max(L-1.2,0.)*.6)+t*.07*keep); return mix(col*keep,d,max(uInk*amount,1.-smoothstep(.55,1.,keep)));
}
float form(vec3 p,float dist){ // the city gathers out of the haze ahead of you
  float k=smoothstep(uFar,uFar*.55,dist); return smoothstep(0.,.55,k*1.55-h2(floor(p.zy*3.)+floor(p.x*3.))*.55);
}`;

// ---------------------------------------------------------------- the city
export const CITY_VS = HEAD + NOISE + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aU; layout(location=3) in vec4 aM;
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC;
out vec3 vV,vP,vN; out vec2 vL; out vec4 vU,vAux; flat out vec4 vK; flat out vec4 vT; uniform float uTime; uniform vec3 uCam;
void main(){
  float own=fract(iA.w),code=floor(iA.w),look=floor(code/128.),flat_=step(63.5,code-look*128.),board=code-look*128.-flat_*64.; // before the point: which board it was given (1 + its number), 64 when it stands level beside a road that slopes, 128 for each way its board is coloured
  if(aM.z>.5){ float g=floor(aM.z/100.+.001),e=aM.z-g*100.,lo=floor(e/10.+.01),hi=e-lo*10.,d=g>98.5?floor(abs(iB.w)+.5):floor(h1(own*83.7+g*7.31)*10.); if(d<lo-.1||d>hi+.1){ gl_Position=vec4(2.,2.,2.,1.); return; } } // a piece this building does not have
  float side=iA.y; vec3 q=aP*vec3(iC.y,iC.z,iC.w); // along, up, out
  vec3 p=vec3(side*(iA.z-q.z),iC.x+q.y,iA.x-side*q.x);
  vec3 n=normalize(vec3(-side*aN.z,aN.y,-side*aN.x));
  if(aM.x>14.5&&aM.x<15.5){ p.x-=side*.05*sin(uTime*1.7+p.z*2.+p.y)*(1.-aU.y); }
  if(aM.x>21.5&&aM.x<22.5){ vec2 at=vec2(side*iA.z,iA.x),d=normalize(at-uCam.xz+vec2(0.,1e-4)); p.xz=at+vec2(d.y,-d.x)*q.x; p.x+=sin(uTime*.7+iA.x)*.012*q.y; }
  vec4 aux; if(flat_>.5) p.y+=bend(vec3(0.,0.,iA.x),aux).y-bend(vec3(0.,0.,p.z),aux).y; vec3 w=bend(p,aux); vP=p; vN=n; vL=vec2(aM.w,(iC.y<0.?-1.:1.)*(1.+look)); vU=vec4(aU.xy,aU.zw*vec2(1.)); vAux=aux; vK=vec4(aM.x,aM.y,own,side); vT=vec4(iB.xyz,board>.5?floor(iB.w+.001)+(board-1.)*.01:iB.w);
  vV=vec3(dot(w,gR),w.y*uMirror,dot(w,gF)); gl_Position=uVP*vec4(w,1.);
}`;

export const CITY_FS = HEAD + NOISE + LIGHT + DOTS + `
in vec3 vV,vP,vN; in vec2 vL; in vec4 vU,vAux; flat in vec4 vK; flat in vec4 vT; out vec4 o;
const float HANG[32]=float[32](0.,5.,1.,3.,2.,6.,6.,9.,7.,6.,0.,10.,13.,15.,6.,6.,6.,6.,6.,14.,4.,6.,11.,6.,13.,13.,6.,7.,13.,13.,8.,12.); // the hanging board that goes with each wide one
vec3 dyed(vec3 c,float k){ // the same board in another colour, as light or dark as it was, so its words stay as clear
  if(k<.5) return c; float a=k<1.5?2.35:k<2.5?3.55:-.50,l=dot(c,vec3(.3,.55,.15)); vec3 q=max(c*cos(a)+cross(vec3(.57735),c)*sin(a)+vec3(.57735)*dot(vec3(.57735),c)*(1.-cos(a)),vec3(0.)); q*=min(1.6,(l+.02)/(dot(q,vec3(.3,.55,.15))+.02)); return min(mix(vec3(dot(q,vec3(.3,.55,.15))),q,.80),vec3(1.)); }
uniform sampler2D uSigns; uniform sampler2D uPeople; uniform sampler2D uFaces; uniform sampler2D uWord; uniform sampler2D uBoard; uniform float uRoom; uniform vec4 uSay; // formed, blown away, colour, size
vec3 goods(vec2 g,float k,float rnd){ // a shelf bay: rows of tins, bottles, folded cloth or fruit, each lit from above and standing on the shelf
  float w=k<.5?.30:k<1.5?.11:k<2.5?.34:k<3.5?.17:k<4.5?.10:.16; vec2 c=vec2(g.x/w,g.y/.40),i=floor(c),f=fract(c); float h=h2(i+rnd*19.),h3=h2(floor(vec2(c.x/5.,c.y))+rnd*7.);
  float tall=k<1.5?.45+.4*h3:k<2.5?.5+.1*h:.5+.35*h3; float body=smoothstep(.02,.10,f.x)*smoothstep(.98,.90,f.x)*step(.07,f.y)*step(f.y,tall)*step(h,.93);
  float round_=.45+.75*sqrt(max(0.,1.-pow(abs(f.x-.5)*2.,2.))); vec3 a=k<.5?mix(vec3(.75,.42,.16),vec3(.8,.72,.55),h):k<1.5?mix(vec3(.62,.66,.66),hsv(fract(h3*3.7),.78,.80),step(.28,h3)):k<2.5?hsv(h3,.42,.5+.35*h):k<3.5?hsv(.09+.03*h,.78,.95):k<4.5?mix(hsv(.09+.05*h,.8,.55),hsv(.32+.1*h,.6,.35),step(.55,h3)):hsv(.24+.15*h3,.45,.5);
  if(k>.5&&k<1.5||k>3.5) a=mix(a,vec3(.80),step(.34,f.y/tall)*step(f.y/tall,.56)*.45);
  float shelf=step(f.y,.07); return mix(a*body*round_*(.55+.6*f.y/tall)+vec3(.035)*(1.-body),vec3(.42,.40,.37),shelf)*(1.-.55*smoothstep(.72,1.,f.y)); }
/** a real room behind the glass: back wall, side walls, floor, ceiling tubes */
vec3 room(vec2 uv,vec2 sz,vec3 rd,float kind,float rnd,float deep){
  vec3 ro=vec3(uv*sz,0.),D=vec3(sz,deep); vec3 iv=1./(rd+vec3(1e-5)),t3=(step(0.,rd)*D-ro)*iv; float t=min(t3.x,min(t3.y,t3.z)); vec3 h=ro+rd*t; bool back=t==t3.z,sidew=t==t3.x;
  bool spa=kind>5.5&&kind<6.5,bar_=kind>6.5&&kind<7.5,mart=kind>7.5&&kind<8.5,lobby=kind>8.5,cafe=kind>4.5&&kind<5.5,hire=kind>2.5&&kind<3.5; vec3 tone=lobby?vec3(1.,.84,.64):kind<.5?vec3(1.,.72,.42):kind<1.5?vec3(.84,.96,1.):kind<2.5?vec3(1.,.90,.76):kind<3.5?vec3(.78,.90,.80):kind<5.5?vec3(1.,.80,.56):spa?mix(vec3(1.,.42,.62),vec3(1.,.70,.42),step(.5,h1(rnd*3.1))):bar_?mix(vec3(1.,.10,.16),vec3(.14,.34,1.),step(.55,h1(rnd*3.1))):vec3(.94,1.,1.);
  if(spa) kind=9.; if(bar_) kind=4.; if(mart) kind=1.; if(lobby) kind=0.;
  float plain=step(kind,.5)+step(3.5,kind); if(mart) plain=0.; vec2 g=back?h.xy:h.zy; vec3 c=vec3(.30); float shelf=back?step(h.y,sz.y*.84)*(spa||lobby||cafe?0.:1.):sidew&&!cafe?1.-plain:0.,gain=1.; if(cafe||hire){ plain=1.; if(hire) shelf=0.; }
  // the counter, in front of the shelves
  float cz=1.35+.5*h1(rnd*31.),ct=cz/max(rd.z,1e-3); vec3 q=ro+rd*ct; float cw=sz.x*(.3+.25*h1(rnd*8.)),cx=sz.x*(.15+.3*h1(rnd*3.)); if(cafe){ cw=sz.x*.58; cx=sz.x*(.12+.22*h1(rnd*3.)); } bool bar=ct<t&&q.y<.98&&q.y>0.&&q.x>cx&&q.x<cx+cw;
  if(bar){ g=q.xy*1.6; shelf=cafe?0.:step(.25,q.y)*step(q.y,.85)*step(.5,kind); gain=.75; t=ct; h=q; }
  if(spa&&back){ c=mix(vec3(.42,.10,.16),vec3(.60,.22,.24),.5+.5*sin(h.x*26.+sin(h.x*7.)*2.))*(.7+.3*h.y); vec2 lo=vec2(h.x-sz.x*.5,h.y-1.95); float a=atan(lo.y,lo.x),pet=.26+.11*abs(cos(a*2.5)); c+=vec3(1.,.72,.36)*smoothstep(.02,.0,abs(length(lo)-pet))*step(-.12,lo.y)*1.6; }
  if(hire){ // scooters for hire: a row of them nose out, helmets on the wall, one tube
    float rt=1.15/max(rd.z,1e-3); vec3 e=ro+rd*rt; float w=.82,id=floor(e.x/w),X=(fract(e.x/w)-.5)*w; vec3 pc=hsv(h1(id*3.7+rnd*9.),.85,.45); if(rt<t&&e.x>sz.x*.3&&e.y>0.){
      float b=length(vec2(X/.19,(e.y-.66)/.30)),bar=max(abs(X)-.31,abs(e.y-1.01+.2*abs(X))-.022),wh=max(abs(X)-.035,abs(e.y-.28)-.27); if(b<1.) return (pc*(.35+.9*smoothstep(.3,1.,e.y))+vec3(.5)*smoothstep(.30,.1,length(vec2(X/.10,(e.y-.86)/.05))))*tone; if(min(bar,wh)<0.) return vec3(.02); }
    if(back||sidew){ c=mix(vec3(.05,.09,.13),vec3(.24,.30,.33),step(1.15,h.y))*(.7+.4*vn(h.xy*3.+h.z)); vec2 g3=vec2((back?h.x:h.z)/.32,(h.y-1.34)/.42),f3=fract(g3)-.5; if(g3.y>0.&&g3.y<3.){ c=mix(c,hsv(h2(floor(g3)+rnd),.75,.5)*(.6+f3.y),step(length(f3*vec2(.32,.42)),.115)); c=mix(c,vec3(.2),step(f3.y,-.42)); } } }
  if(lobby){ // a lobby: timber slats and a lit stone panel behind the desk, a pale floor, sofas by the wall
    if(back){ float sl=.55+.45*smoothstep(.12,.30,abs(fract(h.x*3.6)-.5)); c=vec3(.36,.24,.15)*sl; vec2 pn=abs(vec2(h.x-cx-cw*.5,h.y-1.95))-vec2(cw*.62,.62); float inn=smoothstep(.02,-.02,max(pn.x,pn.y)); c=mix(c,vec3(.62,.58,.52)*(.8+.35*vn(h.xy*vec2(1.6,3.))),inn); c+=vec3(1.,.80,.52)*.55*exp(-max(0.,length(max(pn,0.)))*9.)*(1.-inn); }
    else if(sidew) c=vec3(.40,.34,.28)*(.8+.2*smoothstep(.02,.05,abs(fract(h.z*.8)-.5)));
    float rz=2.6,rt=rz/max(rd.z,1e-3); vec3 e=ro+rd*rt; float w=2.7,sx=fract(e.x/w+.3)-.5; if(rt<t&&e.y>0.&&abs(sx)<.34&&(e.x<cx-.6||e.x>cx+cw+.6)&&e.x>.4&&e.x<sz.x-.4){ float seat=step(e.y,.42),bk=step(e.y,.80-.10*pow(abs(sx)*2.9,6.)); if(bk>.5) return mix(vec3(.20,.13,.10),vec3(.30,.20,.14),seat)*(.55+.6*e.y)*tone*1.2; } }
  if(cafe){ // a coffee shop: a timber wall with the menu in chalk, a lit shelf of cups, the machine on the counter and three lamps over it
    if(ct<t||bar){ vec2 lp=vec2(q.x-cx-cw*.5,q.y); float nx=(fract(lp.x/(cw*.36)+.5)-.5)*cw*.36,on_=step(abs(lp.x),cw*.54); float ld=length(vec2(nx,(lp.y-2.12)*1.25)); if(on_>.5&&ld<.115&&lp.y>2.05) return vec3(.10,.075,.055)*(1.+1.5*smoothstep(.115,.0,ld)); if(on_>.5&&abs(nx)<.095&&abs(lp.y-2.035)<.022) return vec3(3.4,2.4,1.35); if(on_>.5&&abs(nx)<.006&&lp.y>2.2) return vec3(.03); gain+=on_*.55*exp(-ld*5.5);
      float mx=q.x-cx-cw*.62,gx=q.x-cx-cw*.36; if(abs(mx)<.40&&q.y>=.98&&q.y<1.42){ float y=q.y-.98; vec3 st=vec3(.50,.49,.47)*(.55+.75*smoothstep(.0,.44,y)); if(y>.08&&y<.26) st=mix(vec3(.05),vec3(.42,.40,.38),step(abs(abs(mx)-.18),.045)*step(.17,y)); st+=vec3(1.,.55,.2)*smoothstep(.016,.004,length(vec2(mx-.30,y-.35)))*2.; if(y>.40) st=mix(vec3(.72),vec3(.46),step(.5,fract(mx*9.))); return st*tone*1.15; }
      if(abs(gx)<.085&&q.y>=.98&&q.y<1.46){ float y=q.y-.98; return (y>.27?vec3(.30,.15,.06)*(.7+.9*smoothstep(.085,.0,abs(gx))):vec3(.10))*tone*1.3; } }
    if(back){ float pl=fract(h.x*5.2); c=vec3(.40,.25,.15)*(.62+.38*smoothstep(.02,.07,pl))*(.80+.35*vn(vec2(floor(h.x*5.2)*7.,h.y*2.2))); vec2 bd=vec2(h.x-cx-cw*.5,h.y-2.02),hb=vec2(cw*.44,.44); vec2 a_=abs(bd)-hb;
      if(max(a_.x,a_.y)<0.){ c=vec3(.045,.050,.048); vec2 u_=vec2(bd.x+hb.x,hb.y-bd.y); float col=floor(u_.x/(hb.x*2./3.)),rw=floor(u_.y/.105),fx=fract(u_.x/(hb.x*2./3.)),fy=fract(u_.y/.105); float ink=step(.30,fy)*step(fy,.66)*step(.36,vn(vec2(u_.x*46.,rw*9.+col*3.)))*(step(.10,fx)*step(fx,.44+.18*h2(vec2(col,rw)))+step(.78,fx)*step(fx,.90)); c+=vec3(.95,.90,.80)*ink*.62*step(rw,7.); } else if(max(a_.x,a_.y)<.035) c=vec3(.50,.33,.19);
      float sy=h.y-1.26; if(sy>-.035&&sy<.0) c=vec3(.62,.45,.29); else if(sy>=0.&&sy<.17){ float id=floor(h.x/.15),f_=fract(h.x/.15)-.5,tall=.075+.06*step(.6,h1(id+rnd)); if(abs(f_)<.34&&sy<tall) c=mix(vec3(.78,.74,.68),hsv(.05+.08*h1(id*3.1),.55,.52),step(.62,h1(id*1.7+rnd)))*(.55+.6*sqrt(max(0.,1.-f_*f_*8.))); else c*=1.+1.6*smoothstep(.17,.0,sy); }
      c+=vec3(1.,.72,.42)*.20*exp(-abs(h.y-1.45)*3.5); }
    else if(sidew) c=vec3(.52,.40,.29)*(.80+.25*vn(h.zy*3.)); }
  // a row of reclining chairs down the massage shop, or stools along the bar
  if(spa||bar_){ float rz=spa?1.5:.95,rt=rz/max(rd.z,1e-3); vec3 e=ro+rd*rt; float w=spa?.92:.62,cx2=fract(e.x/w)-.5; float body=spa?step(abs(cx2),.38)*step(e.y,1.12-.5*cx2*cx2*1.6)*step(0.,e.y):max(step(abs(cx2),.05)*step(e.y,.78),step(abs(cx2),.27)*step(.74,e.y)*step(e.y,.84)); if(rt<t&&body>.5&&e.x>.12&&e.x<sz.x-.12){ t=rt; h=e; back=false; sidew=false; vec3 cc=spa?vec3(.52,.40,.30)*(.55+.5*e.y)*(.75+.25*sin(e.y*22.)):vec3(.09); if(spa&&e.y>.80) cc=vec3(.80,.78,.74)*(.7+.3*cos(cx2*8.)); return cc*tone*1.05; } }
  vec3 stock=goods(g,kind,rnd);
  if(bar&&cafe) c=q.y>.92?vec3(.72,.64,.54):vec3(.42,.28,.18)*(.66+.34*smoothstep(.03,.08,fract(q.x*4.2)))*(.85+.3*vn(vec2(floor(q.x*4.2)*5.,q.y*3.))); else if(bar) c=q.y>.9?vec3(.6):vec3(.18,.15,.13)*(.6+.7*vn(vec2(q.x*2.,q.y*30.)));
  else if(sidew&&!back){ if(!cafe&&!hire) c=vec3(.34,.31,.27)*(.75+.35*vn(h.zy*3.)); if(kind<.5&&h.y<1.3) c*=vec3(.55,.75,.72); float fr=step(abs(h.y-1.85),.28)*step(abs(mod(h.z,1.3)-.65),.24)*plain; { float hz2=smoothstep(-.02,.02,h.y-1.80-.05*sin(h.z*9.+rnd*20.)); c=mix(c,mix(vec3(.10,.20,.17),hsv(.06+.07*h1(floor(h.z/1.3)+rnd),.55,.75),hz2),fr); } }
  else if(!back){ if(rd.y>0.){ float tube=smoothstep(.07,.03,abs(mod(h.x,1.6)-.8))*step(abs(mod(h.z,1.7)-.85),.62); c=vec3(.35)+tube*vec3(5.); } else { vec2 f=floor(h.xz/.4); c=vec3(.28+.16*mod(f.x+f.y,2.)); } }
  c=mix(c,stock*gain,shelf); if(back||sidew) c*=.55+.6*smoothstep(0.,sz.y,h.y); if(cafe) c*=gain;
  c=mix(vec3(dot(c,vec3(.33))),c,mart?.85:cafe?.90:.62); c*=tone*(.40+.60*smoothstep(deep*1.25,0.,h.z))*(mart?1.25:bar_?.85:1.05);
  if(bar_) c+=tone*.9*smoothstep(.05,.0,abs(h.y-.98))*step(1.2,h.z)+tone*.5*smoothstep(.06,.0,abs(h.y-2.4))*(back?1.:0.);
  return c;
}
/** the walls that only close a gap get the light of the street and nothing finer: they are dark, and nobody looks at them for long */ uniform float uLow;
vec3 plain(vec3 p){ return vec3(.022,.023,.027)*1.1+uHaze*.7+(p.x<0.?stripL(p.z)*.42+stripR(p.z)*.16:stripR(p.z)*.42+stripL(p.z)*.16)*exp(-max(p.y-3.4,0.)*.17); }
void main(){ bool who_=false;
  vec3 n=normalize(vN+vec3(0.,1e-5,0.)),v=vV; float dist=length(v); vec3 rd=v/dist; if(dot(n,v)>0.) n=-n;
  float m=floor(vK.x+.5),r=vK.y,seed=vK.z,side=vK.w,amount=smoothstep(26.,120.,dist),tear=.38*smoothstep(20.,110.,dist),hue=.80; vec2 uv=vU.xy,sz=max(vU.zw,vec2(.01)); vec2 M=uv*sz;
  float keep=form(vP,dist); if(uDots>.5&&keep<=.001&&dist>uFar) discard;
  vec3 alb=vT.rgb,emi=vec3(0.); float gloss=0.; float seed0=fract(dot(vT.rgb,vec3(17.3,31.7,53.1))+seed*.0); vec3 lrd=vec3(-side*rd.z*sign(vL.y),rd.y,side*rd.x);
  float cover=1.; if(uRoom<-1.&&vT.w>.5){ cover=smoothstep(-uRoom-6.,-uRoom,dist); if(cover<=.02) discard; cover+=(fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))-.5)*.2; } // close to, the finely built one stands here
  if(m<.5||m>28.5&&m<29.5){ // old plaster: rain streaks, patches, damp at the foot; close to, cracks and places where it has come away. 29: the same in the building's second colour
    vec2 W2=abs(n.z)>.6?vec2(vP.x,vP.y):vP.zy; float s=fbm(vec2(vP.z*.9+vP.x,vP.y*.35)+seed0*9.),st=smoothstep(.45,.85,vn(vec2((vP.z+vP.x)*5.,vP.y*.22)+seed0*31.)),g2=fbm(W2*1.7+seed0); if(m>1.) alb=r>.5?alb*vec3(.62,.60,.58):mix(alb,vec3(.46,.45,.42),.62); alb*=.55+.75*s; alb*=1.-.42*st; alb=mix(alb,alb*vec3(.55,.62,.5),smoothstep(.62,.8,g2));
    if(m<.5&&r<.5&&sz.x>6.&&abs(n.z)>.6&&dist<130.){ // the blind side of a house, where a row ends: somebody painted a shop's board across it years ago, and there are bills pasted up at the height of a hand
      float out_=side*vN.z>0.?uv.x:1.-uv.x; if(side*n.z<0.) out_=1.-out_; float fade=smoothstep(130.,70.,dist);
      if(sz.y<3.3&&fract(vT.w)>.004){ float cl=floor(fract(vT.w)*100.+.5); vec2 q=vec2((out_-.06)/.88,(uv.y-.20)/.52); if(min(q.x,q.y)>0.&&max(q.x,q.y)<1.){ vec3 tx=dyed(textureLod(uSigns,(vec2(mod(cl,4.),floor(cl/4.)+8.*step(.5,h1(seed*17.3+3.)))+vec2(q.x,1.-q.y))*vec2(.25,1./24.),max(0.,log2(dist*.0020*512./6.2)+1.)).rgb,floor(h1(seed*9.1)*4.)); float left=smoothstep(.30,.52,fbm(W2*vec2(1.7,2.1)+seed*31.)+.10*vn(W2*vec2(17.,3.)))*(1.-.4*st); alb=mix(alb,(tx*tx*.62+.018)*(.6+.5*s),left*.80*fade); } }
      else if(sz.y>3.3){ vec2 g=vec2(M.x/.66,(M.y-1.02)/.70); vec2 i=floor(g),f=(g-i)*vec2(.66,.70); float h=h2(i+seed*53.); if(i.y>=0.&&i.y<2.&&h<.34&&i.x>.5&&i.x<9.5){ vec2 q=(f-vec2(.07+.05*fract(h*31.),.04+.08*fract(h*17.)))/vec2(.50,.50); if(min(q.x,q.y)>0.&&max(q.x,q.y)<1.){ if((side*vN.z>0.)!=(side*n.z>0.)) q.x=1.-q.x; vec3 ad=textureLod(uFaces,vec2((floor(fract(h*71.)*4.)+clamp(q.x,.01,.99))/4.,1.-q.y),max(0.,log2(dist*.0020*512./.5))).rgb; float torn=smoothstep(.30,.42,vn(W2*9.+h*40.)+.25*fract(h*7.)); alb=mix(alb,ad*ad*.55+.02,torn*fade); } } } }
    if(m<.5&&r>.5) alb*=1.-.45*smoothstep(.42,.8,vn(vec2(vP.z*9.+vP.x*9.,vP.y*.6+seed0)))*(r>1.5?1.-uv.y:uv.y);
    if(dist<48.){ float k=smoothstep(48.,26.,dist),pe=g2*.8+.2*vn(W2*11.),off=smoothstep(.585,.60,pe)*(m<.5?1.:.5),rim=off*(1.-smoothstep(.60,.625,pe)); vec3 under=mix(vec3(.30,.26,.22),vec3(.34,.17,.11),step(.5,fract(seed0*7.)))*(.55+.5*vn(W2*vec2(14.,30.))); alb=mix(alb,under*(1.-.6*rim),off*k*.85); float cr=abs(vn(W2*vec2(1.5,.9)+seed0*5.)-.5)+.03*vn(W2*13.); alb*=1.-.55*k*smoothstep(.022,.010,cr)*step(.45,vn(W2*.6+3.)); }
  } else if(m>24.5){ // what the floors above the shops, the temple, the pier and the beach are made of
    float px=max(fwidth(M.x),fwidth(M.y));
    if(m<25.5){ // a flat's window: who is up, what the room is like, what is pulled across it. Nothing in it moves
      float id=floor(r+.001),sty=floor(fract(r+.001)*10.+.5),a=h1(seed*57.3+id*13.1),b=h1(seed*91.7+id*5.3+2.),e=h1(seed*23.9+floor(r*10.+.5)*3.7+5.); float lit=a<.36?.55+.45*b:a<.46?.16:0.; vec3 lamp=a>.40&&a<.46?vec3(.50,.66,1.):b<.60?vec3(1.,.70,.40):b<.86?vec3(.90,1.,.95):b<.94?vec3(1.,.40,.34):vec3(.78,.42,1.);
      vec2 cw=sty<.5?vec2(.86,9.):sty<1.5?vec2(.46,.5):sty<2.5?vec2(.62,9.):sty<3.5?vec2(.85,1.15):sty<4.5?vec2(.9,.12):vec2(9.); vec2 n2=max(vec2(1.),floor(sz/cw+.5)),fm=abs(fract(uv*n2+.5)-.5)*sz/n2; float w=sty>4.5?.05:sty>3.5?min(.03,fm.x+.02)*.6:.024; float bar=max(smoothstep(w+px,w,fm.x),smoothstep((sty>3.5&&sty<4.5?.008:w)+px,(sty>3.5&&sty<4.5?.008:w),fm.y))*w/(w+px*.5); if(sty>2.5&&sty<3.5&&M.y<.72) bar=max(bar,.96); if(sty>4.5) bar*=.5;
      vec3 dye=hsv(h1(seed*13.7+id*3.1+1.),.30+.35*b,.62),c=vec3(.004,.005,.007); float cov=0.,pl=.66+.34*sin(M.x*46.+2.2*sin(M.x*9.+seed*20.)+e*30.); pl=mix(pl,.72,clamp(px*14.,0.,1.));
      if(e<.26){} else if(e<.52){ float q=.10+.24*fract(e*17.),x=min(uv.x,1.-uv.x)+.012*sin(M.y*3.+e*40.); cov=smoothstep(q+.012,q,x); } else if(e<.70) cov=1.; else if(e<.82){ float q=.35+.4*fract(e*23.); cov=smoothstep(q-.01,q,uv.y); pl=mix(.62+.38*step(.35,fract(M.y*22.)),.76,clamp(px*30.,0.,1.)); dye=mix(vec3(.60,.47,.30),dye,step(.76,e)); } else if(e<.90){ cov=smoothstep(.66,.64,uv.y)*.96; dye=vec3(.52,.50,.45); pl=.8+.25*vn(M*vec2(9.,14.)+seed*9.); } else { cov=.45; pl=1.; dye=vec3(.7); }
      if(lit>0.){ vec3 rm=vec3(.30+.25*uv.y); if(dist<46.&&cov<.97){ vec3 R=vec3(sz.x+1.7,2.75,3.3),ro=vec3(M.x+.85,M.y+(sty>2.5&&sty<3.5?.02:clamp(2.42-sz.y,.1,1.)),0.),iv=1./(lrd+vec3(1e-5)),t3=(step(0.,lrd)*R-ro)*iv; float t=min(t3.x,min(t3.y,t3.z)); vec3 h=ro+lrd*t; bool back=t==t3.z,sd=t==t3.x; vec3 wl=hsv(h1(seed*3.3+id+7.)*.55+.05,.10+.28*b,.62),lp=vec3(R.x*.5,2.5,1.5); float d=length(h-lp);
          rm=wl; if(back){ vec2 q=h.xy; float dr=R.x*(.12+.2*b); if(q.x>dr&&q.x<dr+.82&&q.y<2.02) rm=vec3(.22,.13,.08)*(q.x<dr+.05||q.x>dr+.77||q.y>1.97?1.6:1.); float wx=R.x*(.56+.12*e); if(q.x>wx&&q.x<wx+1.15&&q.y<1.95) rm=mix(vec3(.30,.19,.11),vec3(.42,.40,.36),step(.5,h1(id+seed*8.)))*(.8+.3*step(.02,abs(q.x-wx-.575))); vec2 pc=abs(q-vec2(dr+1.25,1.62))-vec2(.17,.23); if(max(pc.x,pc.y)<0.) rm=max(pc.x,pc.y)>-.025?vec3(.10,.08,.05):hsv(h1(seed*5.+id),.45,.55); if(b>=.60&&b<.86&&abs(q.y-2.36)<.024&&abs(q.x-R.x*.5)<.62) rm=vec3(6.); }
          else if(sd){ float y=h.y; rm*=.85; if(abs(y-1.55)<.02&&h.z>.8&&h.z<2.2) rm=vec3(.26,.17,.10); if(y>1.57&&y<1.57+.24*h1(floor(h.z*9.)+seed*50.)&&h.z>.85&&h.z<2.15) rm=hsv(h1(floor(h.z*9.)+seed),.5,.5); } else if(lrd.y>0.){ rm=vec3(.62); if(length(h.xz-lp.xz)<.15) rm=vec3(5.); } else rm=vec3(.26,.17,.11);
          rm*=.30+1.5/(1.+d*d*.55); float bt=1.55/max(lrd.z,1e-3); vec3 q=ro+lrd*bt; if(bt<t){ float bx=R.x*.5-.9+.6*(b-.5); vec2 z=vec2(q.x-bx,q.y); if(z.x>0.&&z.x<1.8&&z.y<.62+.32*step(1.68,z.x)) rm=mix(vec3(.10,.07,.05),dye*.55,step(.34,z.y)*step(z.y,.62)); vec2 g=vec2(q.x-bx-2.2,q.y); if(e>.12&&abs(g.x)<.02&&g.y<1.15||length(g-vec2(0.,1.25))<.19&&length(g-vec2(0.,1.25))>.15) rm=vec3(.05); } }
        c=mix(rm*lamp,dye*lamp*pl*(.42+.30*uv.y),cov)*lit*.82; }
      alb=mix(dye*pl*.42*cov,sty<.5||sty>1.5&&sty<2.5||sty>3.5?vec3(.27,.27,.26):vec3(.20,.12,.075),bar); emi=c*(1.-bar); gloss=(1.-bar)*(.9-.4*cov); amount*=.8;
    } else if(m<26.5){ float sl=M.y/.062,f=clamp(fwidth(sl)*1.6,0.,1.),q=h1(seed0*11.3+2.); vec3 c=q<.3?vec3(.10,.30,.28):q<.5?vec3(.13,.27,.15):q<.68?vec3(.16,.24,.36):q<.86?vec3(.30,.17,.09):vec3(.44,.40,.31); vec2 ed=min(M,sz-M); float fr=step(min(ed.x,ed.y),.055)+step(abs(M.y-sz.y*.5),.03); if(r>.4) fr=1.; alb=c*(fr>.5?1.:mix(.32+.85*fract(sl),.74,f)); alb=mix(alb,vec3(.26,.20,.15),smoothstep(.55,.72,fbm(M*vec2(7.,2.)+seed*20.))*.7);
    } else if(m<27.5){ vec2 g=M/.21,f=fract(g)-.5; float k=clamp(px*7.,0.,1.); vec2 f2=fract(g+lrd.xy/max(lrd.z,.15)*.33)-.5; bool dia=h1(seed0*6.1)<.5; float d1=dia?.40-abs(f.x)-abs(f.y):min(.34-length(f),max(length(abs(f)-.24)-.06,-1.)*3.),d2=dia?.40-abs(f2.x)-abs(f2.y):.34-length(f2); float hole_=smoothstep(-.02,.02,d1),thr=hole_*smoothstep(-.02,.02,d2); alb=vec3(.40,.39,.36)*(.6+.55*fbm(vP.zy*1.3+seed0*4.)); float g3=fbm(vP.zy*vec2(3.,.7)); alb*=1.-.5*smoothstep(.5,.8,g3); alb*=mix(mix(1.,.38,hole_),.60,k); alb*=1.-mix(thr*.94,.25,k); if(r>.5&&h1(seed*43.)<.4) emi=vec3(1.,.74,.42)*.42*mix(thr,.22,k);
    } else if(m<28.5){ float a=M.x*82.; if(r>1.5) a=M.x*60.; float k=clamp(px*22.,0.,1.),q=h1(seed*19.+r*3.); vec3 c=q<.45?vec3(.33,.34,.35):q<.65?vec3(.16,.26,.34):q<.8?vec3(.17,.28,.21):vec3(.34,.20,.15); alb=c*mix(.62+.42*sin(a),.62,k); float ru=fbm(M*vec2(1.1,.8)+seed*30.+r),dr=vn(vec2(M.x*7.,M.y*.5+seed*8.)); alb=mix(alb,vec3(.26,.105,.045)*(.6+.6*vn(M*9.)),smoothstep(.50,.72,ru*.7+dr*.35)); alb*=1.-.4*smoothstep(.016+px,.006,abs(fract(M.x/.9)-.5)*.9)*step(r,1.5); gloss=.12;
    } else if(m<30.5){ // carved, gilded and set with glass. 0: gold scrolls, 1: glass mosaic, 2: gold flowers printed on red lacquer, 3: white plaster flowers, 4: a row of lotus petals, 5: gold scrolls on blue glass, 6: gold on black
      float kd=floor(r+.01),up=smoothstep(1.,-.4,n.y),wide=clamp(1.3-px*26.,0.,1.); vec3 au=vec3(.95,.58,.15);
      if(kd<.5||kd>4.5){ vec2 g=M/.30; g.x+=.5*mod(floor(g.y),2.); vec2 i=floor(g),f=(fract(g)-.5)*vec2(mod(i.x+i.y,2.)<.5?1.:-1.,1.); float d=length(f)+.02,a=atan(f.y,f.x),sp=abs(fract(a/6.28318+log(d)*.62+.25)-.5)*2.,h=smoothstep(.15,.75,sp)*smoothstep(.60,.42,d)+.55*smoothstep(.10,.05,abs(d-.52))+.5*smoothstep(.10,.04,length(abs(f)-.46)); h=mix(.52,min(h,1.),wide); float back_=kd>.5?smoothstep(.42,.22,h):0.;
        alb=mix(au*(.10+1.05*h*h),kd>5.5?vec3(.02,.015,.012):kd>4.5?vec3(.02,.06,.22)*(.6+.8*h2(floor(M/.035))):vec3(0.),back_); emi=vec3(1.,.60,.22)*(.03+.26*h*h*h)*(.35+.65*up)*(1.-back_); gloss=.55*(1.-.5*back_); hue=.9; }
      else if(kd<1.5){ vec2 q=vec2(M.x+M.y,M.x-M.y)/.085,i=floor(q),f=abs(fract(q)-.5); float w=px/.085,ln=smoothstep(.40-w,.46+w*.5,max(f.x,f.y)); float ring=mod(floor((i.x-i.y)*.5),6.),t=h2(i); vec3 gl=ring<1.?vec3(.42,.02,.03):ring<2.?vec3(.02,.09,.34):ring<3.?vec3(.02,.26,.13):ring<4.?vec3(.60,.62,.60):vec3(.62,.36,.06); float glint=pow(.5+.5*sin(t*44.+dot(rd,vec3(23.,31.,19.))),18.); alb=mix(gl*(.55+.8*t),au*.62,clamp(ln,0.,1.)*.9); alb=mix(vec3(.34,.24,.10),alb,clamp(1.5-px*18.,0.,1.)); emi=(gl*1.4+.12)*glint*(1.-ln)*wide*.8+alb*.10*up; gloss=.8; hue=.9; }
      else if(kd<2.5){ vec2 g=M/.26; g.x+=.5*mod(floor(g.y),2.); vec2 f=fract(g)-.5; float d=length(f),a=atan(f.y,f.x),fl=smoothstep(.02+px*4.,-.01,d-.20-.075*cos(a*8.))*(1.-smoothstep(.05,.03,abs(d-.12)))+smoothstep(.03,.01,abs(abs(f.x)+abs(f.y)-.47)); fl=mix(.38,min(fl,1.),wide); alb=mix(vec3(.26,.018,.016)*(.7+.5*vn(M*3.)),au*.8,fl); emi=vec3(1.,.6,.22)*.10*fl*(.4+.6*up); gloss=.45; }
      else if(kd<3.5){ vec2 g=M/.24,f=fract(g)-.5; float d=length(f),a=atan(f.y,f.x),h=smoothstep(.05,-.03,d-.22-.10*cos(a*5.))*(.6+.4*smoothstep(.0,.2,d)); h=mix(.4,h,wide); alb=vec3(.62,.60,.55)*(.45+.65*h)*(.75+.35*vn(vP.zy*vec2(9.,2.))); }
      else { float x=M.x/.20,f=abs(fract(x)-.5)*2.,top=pow(1.-f*f,.55),h=step(uv.y,top)*(.35+.65*smoothstep(top,top*.2,uv.y))+.25*step(top,uv.y)*(.5+.5*uv.y); h=mix(.6,h,wide); alb=mix(au,vec3(.66,.62,.54),step(4.5,r))*(.18+.95*h*(1.-.6*smoothstep(.12,.02,abs(f-.45))*step(uv.y,top))); emi=vec3(1.,.6,.22)*.16*h*h*(.4+.6*up); gloss=.45; hue=.9; }
    } else if(m<31.5){ // glazed tiles laid like the scales of a fish, each row over the one below. 0: orange, 1: green, 2: amber, 3: blue
      vec2 g=vec2(M.x/.17,M.y/.15); float row=floor(g.y),fy=fract(g.y),x=g.x+.5*mod(row,2.),fx=abs(fract(x)-.5)*2.,cut=.52*fx*fx; if(fy<cut){ row-=1.; fy+=1.; x=g.x+.5*mod(row,2.); fx=abs(fract(x)-.5)*2.; } float id=h2(vec2(floor(x),row)+floor(r)*3.),tip=(fy-.52*fx*fx),wide=clamp(1.4-px*12.,0.,1.); vec3 b=r<.5?mix(vec3(.60,.15,.025),vec3(.66,.24,.035),id):r<1.5?mix(vec3(.02,.13,.06),vec3(.04,.22,.09),id):r<2.5?mix(vec3(.62,.36,.05),vec3(.70,.46,.10),id):mix(vec3(.02,.05,.18),vec3(.04,.09,.28),id);
      float sh=.35+.75*smoothstep(1.05,.05,tip)-.5*smoothstep(.10,.0,tip)*(1.-smoothstep(.0,.03,tip)*.0); alb=b*mix(.72,sh,wide)*(.62+.5*fbm(vP.zy*.9+vP.x)); alb*=1.-.45*wide*step(.955,id); emi=alb*.09; gloss=.55*mix(.6,smoothstep(1.,.2,tip),wide);
    } else if(m>32.5){ float hh=fract(r),k=floor(r+.001); alb=(k>2.5?vec3(.60,.585,.54):k>1.5?vec3(.42,.34,.21)*(.7+.5*vn(M*vec2(60.,60.))):hsv(hh,k>.5?.35:.82,k>.5?.62:.42))*(.72+.4*fbm(vP.zy*3.+vP.x*2.)); gloss=k>1.5&&k<2.5?0.:.3;
    } else { float bd=floor(M.y/.14),f=fract(M.y/.14); alb=mix(vec3(.24,.14,.08),vec3(.20,.17,.14),h1(bd+seed*3.))*(.65+.5*vn(vec2(M.x*2.+bd*7.,M.y*40.)))*(.45+.55*smoothstep(0.,.1+px*4.,f)); }
  } else if(m<1.5){ // a window: frame, bars, a room or a curtain
    float cols=max(1.,floor(sz.x/.62+.5)); vec2 g=vec2(uv.x*cols,uv.y*2.); vec2 f=abs(fract(g)-.5); float bar=max(smoothstep(.5-.05*cols/sz.x,.5-.03*cols/sz.x,f.x),smoothstep(.5-.05/sz.y*2.,.5-.03/sz.y*2.,f.y)*step(.35,h1(seed*3.+r)));
    float on=h1(seed*57.3+r*13.1+floor(uv.x*1.)); vec3 lit=on>.95?vec3(.7,.86,1.):vec3(1.,.70,.38);
    vec3 c=vec3(.004,.005,.007);
    if(on>.70){ float cur=step(.45,h1(r*7.+seed*3.)); float pleat=.6+.4*sin(M.x*38.+seed*9.); c=lit*mix((.35+.9*uv.y)*pleat*.55,.3+.9*smoothstep(0.,1.,uv.y+lrd.y*.8),1.-cur)*(on>.86?1.:.45); if(on>.97) c*=.55+.45*vn(vec2(uTime*.6,seed*40.)); }
    alb=vec3(.42,.42,.4)*.6; emi=c*(1.-bar)*.8; alb*=bar; gloss=(1.-bar)*.9;
  } else if(m<2.5){ if(uRoom>1.&&vT.w>.5){ cover=smoothstep(uRoom-6.,uRoom,dist); if(cover<=.02) discard; cover+=(fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))-.5)*.2; } /* close to, the real room behind it */ { float kd=floor(r+.01),shut=kd>4.5||sz.x>6.5?1.:h1(seed*91.); emi=room(uv,sz,lrd,kd,seed,kd>8.5?6.5:3.6)*(shut<.16?.06:shut<.45?.42:.88); amount*=.8; } float gl=step(.62,fract(r)); gloss=gl*.8; alb*=0.; if(gl>.5){ float f=min(min(uv.x*sz.x,(1.-uv.x)*sz.x),min(abs(uv.x-.5)*sz.x,min(uv.y,1.-uv.y)*sz.y)); float b=smoothstep(.05,.035,f); emi*=1.-b; alb=vec3(.5)*b; }
  } else if(m<3.5){ float rib=.5+.5*sin(M.y*52.); alb*=(.35+.65*rib)*(.7+.5*fbm(M*1.4+seed*7.)); gloss=.12; float tag=smoothstep(.62,.68,fbm(M*vec2(2.2,3.)+seed*50.))*step(.6,h1(seed*5.)); alb=mix(alb,vec3(.5),tag*step(uv.y,.7)*.5);
  } else if(m<4.5){ // a lit sign with Thai on it
    vec2 q=uv; if(abs(vN.x)<.5&&side*n.z<0.) q.x=1.-q.x; float cell=r<0.?floor(fract(vT.w)*100.+.5):floor(r+.01); if(r<-1.5) cell=32.+HANG[int(cell)]; float tall=step(32.,cell),page=step(.5,h1(seed*17.3+3.)); cell=mod(cell,32.); /* which of the two printings */
    vec2 cs=tall>.5?vec2(1./16.,1./6.):vec2(.25,1./24.); vec2 at=tall>.5?vec2(mod(cell,16.),4.+page):vec2(mod(cell,4.),floor(cell/4.)+8.*page);
    vec3 tx=dyed(texture(uSigns,(at+vec2(q.x,1.-q.y))*cs).rgb,abs(vL.y)-1.); tx*=tx; float live=h1(seed*61.+cell),pw=live<.35?.62:1.10; float fl=h1(seed*71.)>.75?.84+.16*sin(uTime*.8+seed*40.):1.; /* some breathe, slowly: nothing in this city ever flashes */ float tubes=.80+.30*exp(-pow((fract(uv.y*max(1.,floor(sz.y/.45)))-.5)*2.2,2.));
    emi=tx*2.1/(1.+3.2*dot(tx,vec3(.3,.55,.15)))*tubes*pw*fl; alb=vec3(.05)+tx*.25; { vec3 L=vec3(.3,.55,.15); float av=0.; for(int i=0;i<3;i++) av+=dot(textureLod(uSigns,(at+vec2(tall>.5?.5:.25+.25*float(i),tall>.5?.25+.25*float(i):.5))*cs,6.).rgb,L)/3.; float pale=smoothstep(.38,.68,av); emi*=mix(1.,mix(.34,.12,1.-smoothstep(.12,.55,dot(tx,L))),pale); } /* a big pale board is turned down, its dark letters more, so they stay readable instead of drowning in their own light */ amount*=.6; tear*=.4;
  } else if(m<5.5){ float s=step(.5,fract(M.x*1.6)); alb=mix(vT.rgb*1.2,vec3(.62,.60,.55),s)*.8; alb*=.75+.3*sin(M.x*20.); 
  } else if(m<6.5){ alb=vec3(.10,.105,.12)*(.7+.6*vn(M*6.+seed)); gloss=.35;
  } else if(m<7.5){ { float hh=fract(r),hs=h1(seed*37.); if(hh>.8) hh=hs<.36?.985:hs<.56?.075:hs<.74?.53:hs<.86?.90:.80; emi=hsv(hh,.86,1.)*1.35; if(r>=1.) emi=vec3(1.,.80,.52)*1.3; if(r>=2.) emi=vec3(.80,.92,1.)*1.2; amount*=.2; tear=0.; } if(r>=3.) emi=vec3(1.,.05,.03)*2.6*(.55+.45*sin(uTime*1.6+seed*6.3)); if(r>=4.) emi=hsv(r-4.,.80,1.)*1.35; // 4 and up: exactly this hue
  } else if(m<8.5){ vec2 q=M-vec2(sz.y*.5,sz.y*.5); float d=length(q)/(sz.y*.42); alb=vec3(.55,.56,.54)*(.6+.4*fbm(M*4.+seed)); if(d<1.) alb*=.16+.5*smoothstep(.06,.0,abs(fract(d*4.)-.5)-.12)*.5+.3*step(.72,cos(atan(q.y,q.x)*3.+uTime*(6.+9.*seed)))*step(d,.8);
  } else if(m<9.5){ float l=fbm(vP.zy*7.+vP.x*5.); alb=mix(vec3(.02,.07,.03),vec3(.10,.26,.07),l*1.3); if(r>1.5){ float v=uv.x*7.-uv.y*2.3,w=fwidth(v),f=abs(fract(v)-.5),cut=.47-.40*uv.y; if(w<.7&&f>cut) discard; float rib=smoothstep(.10,.02,uv.y); alb=mix(vec3(.05,.115,.035),vec3(.20,.30,.09),.35+.65*l)*(.65+.5*h1(floor(v)+seed*9.)); alb=mix(alb,vec3(.34,.33,.13),rib); emi=alb*vec3(1.,.8,.5)*smoothstep(10.,5.6,M.y+vP.y*.0+6.)*.0+alb*vec3(1.,.72,.40)*.16*(.5+.5*uv.y); } 
  } else if(m<10.5){ // the giant screen: somebody from the course, watching you go by
    vec2 g=vec2(uv.x,1.-uv.y); float ph=fract(uTime*.11+seed*4.),who=floor(mod(uTime*.11+seed*4.,4.)); float on=smoothstep(0.,.05,ph)*smoothstep(1.,.95,ph); vec2 b=min(g,1.-g)*sz; float edge=min(b.x,b.y); // the metal frame round it, then the picture, wall to wall
    vec2 q=clamp((g*sz-.24)/(sz-.48),.004,.996); vec3 ad=texture(uFaces,vec2((who+q.x)/4.,q.y)).rgb; if(edge>.24){ emi=ad*ad*(.25+.75*on)*.8; alb*=0.; } else { alb=vec3(.10,.10,.11); emi=vec3(.75,.85,1.)*.35*step(.17,edge); } tear=0.;
  } else if(m<11.5){ // glass tower: offices, here and there somebody left the lights on. You see the lamps in the ceiling, a back wall, desks
    vec2 g=vec2(M.x/1.5,M.y/3.2),i=floor(g),f=fract(g); float fl=h1(i.y*1.7+seed*77.),on=h2(vec2(floor((i.x+floor(fl*3.))/3.),i.y)+seed*77.); float w=smoothstep(.0,.03,f.x-.03)*smoothstep(.0,.03,.97-f.x)*step(.16,f.y),lit=step(.76,on); vec3 lp=on>.93?vec3(1.,.76,.46):vec3(.72,.88,1.),c=vec3(0.);
    if(lit>0.){ float av=smoothstep(60.,130.,dist),y0=(f.y-.16)*3.2; vec3 q=vec3(.34); if(av<1.){ float tc=lrd.y>0.?(2.6-y0)/max(lrd.y,1e-3):y0/max(-lrd.y,1e-3),tb=5.5/max(lrd.z,1e-3),t=min(tc,tb); vec2 p=vec2(M.x+lrd.x*t,lrd.z*t); if(tb<tc){ float y=y0+lrd.y*tb; q=vec3(.30)*(.75+.3*step(.06,abs(fract(p.x/2.4)-.5))); if(y<1.25) q=mix(vec3(.09),vec3(.20),step(.5,h1(floor(p.x/1.1)+i.y*3.))); } else if(lrd.y>0.) q=mix(vec3(.20),vec3(3.6),step(abs(fract(p.x/1.8)-.5),.10)*step(abs(fract(p.y/2.1)-.5),.36)); else q=vec3(.13); float td=2.2/max(lrd.z,1e-3); vec2 d=vec2(M.x+lrd.x*td,y0+lrd.y*td); if(td<t&&d.y>0.&&d.y<.75+.42*step(abs(fract(d.x/1.7)-.5),.17)) q=vec3(.05); } c=mix(q,vec3(.42),av)*lp*(.55+.5*fract(on*31.)); if(on>.76&&on<.82) c*=.25; }
    emi=c*w*.62; alb=vec3(.045,.055,.075)*w+vec3(.10,.10,.11)*(1.-w); gloss=w*.85;
  } else if(m<12.5){ alb=mix(vec3(.34,.035,.03),vec3(.50),step(.5,fract(vP.z*.5)))*(.5+.6*vn(vP.zx*5.)); hue=.5;
  } else if(m<13.5){ float k=vn(vP.zy*vec2(9.,14.)+vP.x*7.); alb=vec3(.95,.60,.16)*(.45+.8*k); emi=vec3(1.,.60,.22)*(.05+.50*pow(k,3.))*(.35+.65*smoothstep(1.,-.4,n.y)); gloss=.3; hue=.9;
  } else if(m<14.5){ float s=.5+.5*sin(M.y*26.),t=step(.5,fract(M.x*2.5+.5*floor(M.y*4.))); alb=mix(vec3(.46,.10,.04),vec3(.55,.24,.04),t)*(.45+.7*s); emi=alb*.12;
  } else if(m<15.5){ alb=hsv(h1(r*17.+seed*3.),.35+.5*h1(r*3.),.75)*(.7+.35*sin(M.x*14.+seed*8.));
  } else if(m<16.5){ vec2 g=M/.105,i=floor(g),f=fract(g)-.5; float d=length(f); float k=floor(h1(r*5.3+seed*9.+floor(M.x/.9))*5.); vec3 c=k<1.?vec3(.95,.45,.05):k<2.?vec3(.85,.08,.10):k<3.?vec3(.95,.8,.12):k<4.?vec3(.35,.65,.1):vec3(.5,.06,.3); alb=c*(.5+.7*h2(i))*smoothstep(.52,.36,d)*(1.1-d); emi=alb*.05; hue=.45;
  } else if(m<17.5){ alb=vec3(.40,.40,.41)*(.55+.6*(uLow>.5?.25+.5*vn(vP.zy*vec2(1.1,2.3)+vP.x):fbm(vP.zy*vec2(.5,1.3)+vP.x))); float j=smoothstep(.03,.0,abs(fract(vP.z/3.)-.5)*3.-.0)*.0; alb*=1.-.35*smoothstep(.55,.9,vn(vec2(vP.z*3.,vP.y*.25)));
  } else if(m<18.5){ float w=fract(M.x/2.6),in1=step(.13,w)*step(w,.87)*step(.42,uv.y)*step(uv.y,.8); alb=vec3(.6,.62,.66); vec3 c=vec3(.8,.95,1.)*1.7*(.75+.35*step(.5,vn(vec2(M.x*2.2,3.)))*step(uv.y,.62)); emi=c*in1; alb*=1.-in1; if(uv.y>.2&&uv.y<.27) emi+=vec3(.1,.4,1.)*.9; gloss=.6*(1.-in1);
  } else if(m<19.5){ alb=vec3(.26,.14,.07)*(.6+.6*vn(vec2(M.x*2.,M.y*22.)+seed)); if(r>3.5){ float y=vP.y; alb=vec3(.30,.25,.20)*(.55+.45*smoothstep(.2,.5,abs(fract(y*5.5)-.5)))*(.7+.5*vn(vec2(uv.x*6.,y*9.))); if(r<4.3){ float tw=fract(y*4.4+atan(n.z,n.x)/6.283),w=fwidth(y*4.4); float bulb=smoothstep(.16+w,.02,abs(tw-.5)*.8)*step(.35,fract(atan(n.z,n.x)*2.6+floor(y*4.4)*.37)); emi=vec3(1.,.66,.28)*mix(bulb*2.6,.42,smoothstep(.25,.8,w))*smoothstep(.3,.8,y)*(.75+.25*sin(uTime*1.7+y*3.+seed*20.)); } } 
  } else if(m<20.5){ emi=vec3(1.,.60,.26)*1.5; if(r>.5) emi=vec3(.80,.92,1.)*1.3; amount=0.;                                   // tunnel strip
  } else if(m<21.5){ float b=.62+.38*sin(uv.x*6.283*6.); alb=vec3(.7,.05,.04); emi=vec3(1.,.11,.045)*(.05+.85*pow(max(0.,1.-abs(uv.y-.42)*1.9),2.2))*b*(.35+.65*h1(seed*7.)); amount=max(amount,.25); hue=1.; // paper lantern
  } else if(m>23.5){ vec2 q=uv; if(side*n.z>0.) q.x=1.-q.x; vec3 tx=texture(uBoard,vec2(q.x,1.-q.y)).rgb; if(dot(n,vec3(0.,0.,1.))*side<0.&&r>.5){ alb=vec3(.2); } else { emi=tx*tx*1.15; alb=tx*tx*.5; } amount*=.3; tear=0.;
  } else if(m>22.5){ vec2 N=vec2(256.,96.),g=uv*N,i=floor(g),f=fract(g)-.5; float h=h2(i),in1=smoothstep(h*.72,h*.72+.28,uSay.x),out1=smoothstep(h*.6,h*.6+.4,uSay.y); vec2 drift=vec2(sin(h*40.+uTime*1.3),cos(h*31.+uTime*1.1))*(.10+1.6*(1.-in1)); f-=drift*.26; vec4 w=textureLod(uWord,vec2(i.x+.5,N.y-i.y-.5)/N,1.5);
    float on=w.r*in1*(1.-out1),r0=.47*sqrt(on)*(.86+.14*sin(uTime*2.+h*6.)); float d=length(f*vec2(1.,1.)); float aa=clamp(fwidth(g.x),.02,.5); float k=smoothstep(r0+aa*.6,r0-aa*.6,d)*step(.03,on); if(k<.02) discard; vec3 A=uSay.z<.5?vec3(.96,.98,1.):uSay.z<1.5?vec3(1.,.80,.50):vec3(1.,.30,.22); o=vec4(A*k*(.80+.85*w.g),1.); return;
  } else { who_=true; vec4 b=texture(uPeople,vec2((floor(seed)+uv.x)/16.,1.-uv.y)); if(b.a<.5) discard; alb=b.rgb*b.rgb*1.5; float skin=smoothstep(.10,.22,b.r-b.b)*step(b.b,b.g+.02)*step(b.g,b.r); alb=mix(alb*vT.rgb,alb,skin); emi=alb*.05; tear=.30*smoothstep(8.,60.,dist);
    if(vT.w>.5){ float lm=dot(b.rgb,vec3(.3,.55,.15)),go=smoothstep(9.,24.,dist); alb=vec3(0.); emi=vec3(.80,.90,1.)*(.05+.62*lm*lm)*go; amount=1.; tear=mix(1.05,.22,go)*(.75+.5*vn(uv*vec2(5.,9.)-uTime*vec2(0.,.8))); if(go<.02) discard; } n=normalize(vec3(-side*.75+(uv.x-.5)*1.2,.3,-.6*sign(vP.z-uCam.z))); }
  gTall=mix(.36,1.,smoothstep(.2,.7,n.y)); vec3 Lt=uLow>.5?plain(vP):lightAt(vP,n,vAux); if(who_) Lt/=1.+max(0.,max(Lt.r,max(Lt.g,Lt.b))-.6)*1.1; // a face is never burnt out by the lamp above it
  { float dk=vL.x; Lt*=1.-max(dk,0.); emi+=alb*max(-dk,0.)*(fract(seed*7.7)<.6?vec3(1.05,1.15,1.1):vec3(1.2,.86,.52)); }
  vec3 c=night(alb*Lt,hue)+emi; if(gloss>.01) c+=sheen(vP,n,vAux)*gloss*.42;
  float fog=1.-exp(-dist*dist*.000032); c=mix(c,uHaze*(.9+.5*exp(-max(vP.y,0.)*.05)),fog);
  if(uLow>.5){ o=vec4(c*keep,cover); return; }
  o=vec4(ink(c,vP,n,dist,keep,amount,tear*(.6+.4*smoothstep(2.,16.,vP.y))),cover);
}`;

// ---------------------------------------------------------------- the road
export const ROAD_VS = HEAD + BEND + `
layout(location=0) in vec2 aP; out vec3 vP; out vec4 vAux; uniform float uFrom; uniform float uWay; uniform vec4 uStreet; uniform vec4 uCutA; uniform vec4 uCutB;
void main(){ vec4 aux; float z=clamp(uFrom+uWay*aP.y,uStreet.x,uStreet.x+uStreet.y); vec3 q=vec3(0.,0.,z); bend(q,aux); float k=aux.x+.02; float x=abs(aP.x)<=1.?aP.x*k:sign(aP.x)*mix(k,uStreet.z>3.5&&uStreet.z<4.5?min(aux.y+.6,aux.x+1.2):min(aux.y+.6,aux.x+9.),(abs(aP.x)-1.)); float ea=z-uStreet.x,eb=uStreet.y-ea; vec4 ct=ea<eb?uCutA:uCutB; float cp=aP.x<0.?ct.y:ct.z; float y=abs(aP.x)>1.?.16*(cp<.5?1.:smoothstep(cp+.1,cp+1.7,min(ea,eb))):0.;
  vec3 p=vec3(x,y,z); vec3 w=bend(p,aux); vP=p; vAux=aux; gl_Position=uVP*vec4(w,1.); }`;
export const ROAD_FS = HEAD + NOISE + LIGHT + DOTS + `
in vec3 vP; in vec4 vAux; out vec4 o; uniform sampler2D uRefl; uniform vec2 uRes; uniform float uRain; /* water on a road lies still. Only drops landing in it move it, in rings */ uniform float uSpeed; uniform vec4 uCutA; uniform vec4 uCutB; uniform vec2 uWays; // ways out at each end: 1 left, 2 straight, 4 right
float ln(float x,float w){return smoothstep(w,w*.6,abs(x));}
void main(){
  vec3 v=vP-uCam; float dist=length(v); vec3 rd=v/dist; float hf=vAux.x,z=vP.z,x=vP.x; bool path=abs(x)>hf+.012; float ea=z-uStreet.x,eb=uStreet.y-ea; bool A=ea<eb; float e=min(ea,eb); vec4 ct=A?uCutA:uCutB; if(e<0.||e<(path?(x<0.?ct.y:ct.z):ct.x)) discard; float line=ct.w+1.6; // the crossing starts here
  vec2 X=path?vec2(x+sign(x)*vP.y,z):vP.xz; float tex=fbm(X*vec2(3.,2.2)),px_=max(length(dFdx(vP.xz)),length(dFdy(vP.xz))),fine=mix(vn(X*22.),.5,smoothstep(.25,.75,px_*22.)); /* grain finer than a dot of the screen can only shimmer: far off it is one even grey */ vec3 alb=vec3(.066,.068,.076)*(.42+.62*tex+.75*fine*vn(vP.xz*47.)); float mark=0.; vec3 mc=vec3(.95,.93,.86);
  float two=step(5.,hf);
  if(!path){
    float wear=.35+.75*smoothstep(.25,.6,fbm(vP.xz*vec2(4.,3.)+4.));
    float tun=isK(2.)?smoothstep(108.,120.,e):0.,open=step(line+4.6,e),toEnd=(x<0.)==(!A)?1.:0.; // toEnd: this half of the road leads into the junction
    if(two>.5){
      mark=max(mark,ln(abs(x)-hf+.45,.07)*open);
      float solid=step(e,line+34.); mark=max(mark,ln(abs(x)-.17,.06)*open); mc=mix(mc,vec3(.95,.74,.42),step(abs(x),.4));
      float lane=hf*.5; mark=max(mark,ln(abs(x)-lane,.065)*open*max(step(fract(z/9.),.38),solid*toEnd));
      // which way each lane may go
      float ways=A?uWays.x:uWays.y; for(int k=0;k<2;k++){ float ay=e-(k==0?line+15.:line+40.); vec2 q=vec2(abs(x)-hf*.25,-ay); bool inner=abs(x)<hf*.5; if(!inner) q.x=abs(x)-hf*.74; q.x=-q.x; // q: x to the rider's right, y ahead
        bool L=!inner&&mod(ways,2.)>.5,S=mod(floor(ways/2.),2.)>.5,Rr=inner&&ways>3.5; if(abs(q.x)<1.2&&abs(q.y)<2.8&&toEnd>.5){ float up=S?1.3:.5; mark=max(mark,step(abs(q.x),.09)*step(-2.2,q.y)*step(q.y,up)); if(S) mark=max(mark,step(abs(q.x),.36*(1.-clamp(q.y-1.3,0.,1.1)/1.1))*step(1.3,q.y)*step(q.y,2.4));
          for(float sd=-1.;sd<2.;sd+=2.) if(sd<0.?L:Rr){ float bx=q.x*sd; mark=max(mark,step(abs(q.y-.42),.10)*step(0.,bx)*step(bx,.52)); mark=max(mark,step(.52,bx)*step(bx,1.02)*step(abs(q.y-.42),.42*(1.-(bx-.52)/.5))); } } }
    }
    // the crossing and the line you stop at
    if(e>line&&e<line+3.2) mark=max(mark,step(fract(x/1.+.25),.52)*step(abs(x),hf-.35)*step(line+.1,e)*step(e,line+3.));
    if(toEnd>.5) mark=max(mark,step(line+4.2,e)*step(e,line+4.6)*step(.2,abs(x))*step(abs(x),hf-.4));
    alb=mix(alb,mc*.40*(.8+.3*fine),mark*wear*.9); vec2 mh=vec2(x-hf*.55*sign(h1(floor(z/43.))-.5),mod(z,43.)-20.); float d=length(mh); alb*=1.-.5*ln(d-.31,.03)-.25*step(d,.29)*step(.4,fract(mh.x*14.))*step(.25,fract(mh.y*7.));
    float patchy=smoothstep(.58,.6,vn(floor(vP.xz*vec2(.45,.12))+.5)); alb*=1.-.13*patchy; float ck=abs(vn(vP.xz*vec2(1.3,.45)+3.*vn(vP.xz*2.7))-.5); alb*=1.-.5*(1.-mark)*smoothstep(.012,.0,ck)*smoothstep(.55,.7,vn(vP.xz*.09+9.)); alb*=1.-.22*exp(-pow((abs(abs(x)-hf*.5)-.85)*2.2,2.));
  } else { vec2 g=vP.xz/.45,f=fract(g); float kerbHere=e>(x<0.?ct.y:ct.z)+1.8?1.:0.; alb=vec3(.19,.18,.17)*(.55+.6*h2(floor(g)))*(.5+.5*step(.06,f.x)*step(.06,f.y))*(.7+.5*tex); if(abs(abs(x)-hf)<.32&&kerbHere>.5) { float worn=smoothstep(.50,.62,fbm(X*vec2(7.,2.3)+5.)+.10*smoothstep(.10,.0,vP.y)); alb=mix(mix(vec3(.30,.034,.03),vec3(.44,.43,.41),step(.5,fract(z*.42)))*(.62+.38*fine),vec3(.15,.145,.14)*(.6+.6*fine),worn); } alb*=1.-.62*smoothstep(.55,.0,vAux.y-abs(x)); /* dirt where the wall meets the ground */ }
  float wet=vAux.w*(path?.5:1.); float pud=smoothstep(.47,.60,fbm(vP.xz*vec2(.38,.17)+31.)*.92+.10*fbm(vP.xz*2.1)+.05*wet)*wet;
  vec2 rip=(vec2(vn(vP.xz*vec2(5.,2.4)),vn(vP.xz*vec2(5.6,2.8)+19.))-.5)*(1.-smoothstep(.25,.75,px_*5.6));
  float ring=0.; if(uRain>.01&&dist<16.&&!(isK(2.)&&e>110.)){ for(int k=0;k<2;k++){ vec2 rg=vP.xz*(k==0?3.1:4.3)+float(k)*5.3,ci=floor(rg),cf=fract(rg)-.5; float ph=uTime*1.5+h2(ci+3.*float(k))*7.,rt=fract(ph),id=h2(ci+floor(ph)*1.7); vec2 ofs=(vec2(h2(ci+floor(ph)),h2(ci+8.+floor(ph)))-.5)*.5; float rr=length(cf-ofs); ring+=step(.55,id)*smoothstep(.035,.0,abs(rr-rt*.24))*(1.-rt)*(1.-rt); } ring*=smoothstep(16.,5.,dist)*wet*min(1.,uRain*2.); }
  vec3 L=lightAt(vP,vec3(0.,1.,0.),vAux); vec3 c=night(alb*L*mix(1.,.38,max(pud,wet*.35)),.75);
  float gs=dist<5.?150.:75.; float grit=vn(vP.xz*gs)*vn(vP.xz*gs*.61+5.)*(1.-smoothstep(.3,.9,px_*gs*.61)); c+=L*smoothstep(.58,.86,grit)*.05*(1.-pud)*smoothstep(22.,4.,dist);
  float cosv=max(-rd.y,.015),fr=.03+.97*pow(1.-cosv,4.6); vec2 s=gl_FragCoord.xy/uRes; float near=1./(1.+dist*.05);
  float rough=mix(.14+.05*tex,.022,pud)*near; float lod=mix(3.7,2.4,pud)*mix(.55,1.,near); vec2 wob=vec2((rip.x*.15+ring*1.2)*mix(.010,.004,pud),(rip.y*.15+ring)*mix(.03,.010,pud))*near; /* only a drop of rain moves it: nudged by bumps in the ground it wriggles as you ride */
  vec3 R=vec3(0.); float W=0.,hop=.5*exp2(lod)/float(textureSize(uRefl,0).x); /* every other look half a block to the side, or a line of light hops from block to block as you move */ for(int i=0;i<9;i++){ float k=(float(i)-4.)/4.; float w=exp(-k*k*2.2); vec2 q=s+wob+vec2((fine-.5)*rough*.05+(i%2==0?hop:-hop),k*rough); R+=min(textureLod(uRefl,clamp(q,.002,.998),lod).rgb,vec3(4.))*w; W+=w; } R/=W; R/=1.+max(R.r,max(R.g,R.b))*.38;
  c+=R*(fr*mix(.52,.80,pud)+.013*wet)*wet*(path?.45:1.)*(.72+.5*fine*(1.-pud)+.28*pud)+ring*(L*.02+R*.22);
  float fog=1.-exp(-dist*dist*.000032); c=mix(c,uHaze*1.1,fog);
  // mist lying on the road
  float mist=smoothstep(.42,.85,fbm(vP.xz*vec2(.16,.07)+uTime*vec2(.10,.05)))*smoothstep(5.,26.,dist); c+=(uHaze*1.6+L*.012)*mist;
  o=vec4(ink(c,vP,vec3(0.,1.,0.),dist,form(vP,dist),smoothstep(30.,130.,dist)*(path?1.:.6),.2),1.);
}`;

// ---------------------------------------------------------------- the sea, or the river
export const SHORE_VS = HEAD + BEND + `
layout(location=0) in vec2 aP; out vec3 vP; out vec4 vAux; uniform vec4 uStreet; uniform vec2 uRun; uniform float uSea; // how far below your eyes the sea lies: from the hill it is a long way down
void main(){ vec4 aux; float z=mix(uRun.x,uRun.y,aP.y); bend(vec3(0.,0.,z),aux); float d=aP.x; vec3 p=vec3(uStreet.w*(aux.y+d),(uStreet.z>6.5)?-.9:-.25-.9*smoothstep(0.,18.,d),z); vec3 w=bend(p,aux); if(uSea>-900.){ float dy=(uSea-w.y)*smoothstep(1.,20.,d); w.y+=dy; p.y+=dy; } vP=vec3(d,p.y,z); vAux=aux; gl_Position=uVP*vec4(w,1.); }`;
export const SHORE_FS = HEAD + NOISE + LIGHT + DOTS + `
in vec3 vP; in vec4 vAux; out vec4 o; uniform sampler2D uRefl; uniform vec2 uRes;
void main(){ float d=vP.x; vec3 p=vec3(uStreet.w*(vAux.y+d),vP.y,vP.z),v=p-uCam; float dist=length(v); vec3 rd=v/dist; bool river=uStreet.z>6.5;
  float edge=river?-1.:15.+2.*vn(vec2(p.z*.06,3.))+1.5*sin(uTime*.42+p.z*.05)+.7*vn(vec2(p.z*.5,uTime*.3)); vec3 c; vec3 L=lightAt(vec3(p.x*.55,p.y,p.z),vec3(0.,1.,0.),vAux);
  if(d<edge){ float g=fbm(vec2(d*1.4,p.z*1.4)),fine=vn(vec2(d,p.z)*19.); float damp=smoothstep(edge-4.5,edge-1.,d); vec3 alb=vec3(.36,.31,.23)*(.5+.6*g+.35*fine)*(1.-.62*damp); c=night(alb*L*(1.+.4/(1.+d*.2)),.8); c+=damp*vec3(.02,.024,.03); }
  else { vec2 w=vec2(d,p.z); float t=uTime; vec2 rip=vec2(vn(w*vec2(.9,.28)+vec2(-t*.9,t*.1)),vn(w*vec2(1.7,.6)+vec2(-t*1.3,-t*.2)+7.))-.5; rip+=(vec2(vn(w*vec2(3.4,1.6)+vec2(-t*2.,0.)),vn(w*vec2(4.1,1.9)+vec2(-t*1.6,3.)))-.5)*.5; float near=1./(1.+dist*.02);
    vec2 s=gl_FragCoord.xy/uRes; vec3 Q=vec3(0.); for(int i=0;i<5;i++){ float k=(float(i)-2.)*.5; Q+=min(textureLod(uRefl,clamp(s+vec2(rip.x*.02,rip.y*.09*near+k*.05*near),.002,.998),1.6).rgb,vec3(5.)); } Q/=5.; float fr=.06+.94*pow(1.-max(-rd.y,.01),4.);
    c=vec3(.0025,.004,.006)+uHaze*.25+Q*fr*(.55+.9*max(rip.x+.35,0.)); vec3 H=normalize(vec3(-.42,.50,.76)-rd),N=normalize(vec3(rip.x*.5,1.,rip.y*.5)); c+=vec3(.55,.56,.60)*pow(max(dot(N,H),0.),260.)*.9;
    if(!river){ float fo=0.; for(float i=0.;i<3.;i+=1.){ float at=edge+.4+i*4.4+fract(uTime*.07+i*.37)*-4.; float q=d-at-1.2*vn(vec2(p.z*.13+i*9.,uTime*.12)); fo=max(fo,smoothstep(.9,.0,abs(q))*smoothstep(.25,.75,vn(vec2(p.z*2.2,d*3.-uTime*.6)+i*5.))*(1.-i*.26)); } c+=fo*(L*.55+vec3(.05,.055,.06)); } }
  float fog=1.-exp(-dist*dist*.000022); c=mix(c,uHaze*1.1,fog); o=vec4(ink(c,p,vec3(0.,1.,0.),dist,1.,smoothstep(40.,140.,dist)*.5,.25),1.); }`;

// ---------------------------------------------------------------- vehicles
/** a car you ran into: it was never solid. Its skin comes apart into fine points of light that stream past you */
export const DUST_VS = HEAD + NOISE + LIGHT + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC; layout(location=7) in vec4 iD; uniform vec2 uRes; out vec4 vC;
void main(){ float id=float(gl_VertexID),b=iC.w,h=h1(id*.0131),h2_=h1(id*.0377+3.),h3=h1(id*.0713+7.); vec3 n=aN,q=aP*6.; q+=(vec3(h,h2_,h3)-.5)*.05;
  float e=1.-pow(1.-b,2.2),late=smoothstep(h*.35,1.,b); q+=n*(.25+1.5*h)*e+(vec3(h2_,h3,h)-.5)*vec3(3.4,2.4,3.4)*e*e; q.y+=(.5+1.6*h3)*b*b; q+=vec3(sin(q.y*3.+b*5.+h*6.),sin(q.z*2.6+b*4.),cos(q.x*2.8+b*5.))*.30*e; q.y=max(q.y,.03);
  bool soul=iD.w>.5; if(soul){ q=aP*6.+n*(.004+.012*h); float up=smoothstep(.9,1.32,q.y),go=fract(h3+uTime*(.10+.12*h2_)); float leave=step(.86-.30*up,h)*go; q+=vec3(sin(go*7.+h*20.)*.07,.34*go,cos(go*6.+h2_*20.)*.07)*leave; late=leave; b=0.; q.y+=.004*sin(uTime*1.4+iD.z*9.)*smoothstep(.5,1.,q.y); }
  float c=cos(iA.w),s=sin(iA.w); vec3 p=vec3(q.x*c+q.z*s,q.y+iD.y,-q.x*s+q.z*c)+vec3(iA.x,0.,iA.z); vec4 aux; vec3 w=bend(p,aux); gl_Position=uVP*vec4(w,1.); float d=max(gl_Position.w,.25);
  gl_PointSize=clamp(uRes.y*.0075*(.5+.9*h2_)/d,1.,uRes.y*.0062); vec3 col=mix(aC.rgb+vec3(.12),vec3(.80,.90,1.),.35+.5*b)+.25; vC=vec4(col*(.55+.6*h3)*(1.-late)*smoothstep(.35,1.6,d)*(.55+.45*smoothstep(0.,.12,b)),1.); if(soul){ float want=uRes.y*.0052*(.5+.8*h2_)/d,small=min(1.,want*want)*smoothstep(48.,16.,d); gl_PointSize=clamp(want,1.,uRes.y*.0042); float rim=.35+.65*pow(clamp(1.-abs(dot(normalize(n+vec3(0.,1e-4,0.)),vec3(0.,.35,.93))),0.,1.),1.4); vec3 lit=min(stripL(iA.z)+stripR(iA.z),vec3(1.6)); vC=vec4((vec3(.62,.72,.86)*.55+lit*.30)*rim*(.35+.65*h3)*(1.-late)*.62*small*smoothstep(.5,2.2,d)*min(1.,d*.22+.35),1.); } }`;
export const DUST_FS = HEAD + `in vec4 vC; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; o=vec4(vC.rgb*(1.-r)*1.1,1.); }`;
export const SHADE_VS = HEAD + BEND + `
layout(location=0) in vec2 aP; layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; out vec2 vQ; flat out vec3 vS; out float vK; uniform vec4 uStreet,uCutA,uCutB;
void main(){ vec2 h=iB.xy+.45,q=aP*h; float c=cos(iA.z),s=sin(iA.z); vec4 aux,here; bend(vec3(0.,0.,iA.y),here); /* on the pavement it lies on the pavement, as high as the road's own shader builds it there; a place of its own (aux.w 1) is flat */
  float up=0.,far=abs(iA.x); if(here.w<.95&&far>here.x+.05&&far<here.y+.4){ float ea=iA.y-uStreet.x,eb=uStreet.y-ea; vec4 ct=ea<eb?uCutA:uCutB; float cp=iA.x<0.?ct.y:ct.z; up=.16*(cp<.5?1.:smoothstep(cp+.1,cp+1.7,min(ea,eb))); }
  float x=iA.x+q.x*c+q.y*s; vK=up>.03?abs(x)-here.x:1.; vec3 w=bend(vec3(x,.022+up,iA.y-q.x*s+q.y*c),aux); vQ=q; vS=vec3(iB.xy,iA.w); gl_Position=uVP*vec4(w,1.); }`;
export const SHADE_FS = HEAD + `in vec2 vQ; flat in vec3 vS; in float vK; out vec4 o; void main(){ if(vK<0.) discard; vec2 d=max(abs(vQ)-vS.xy*.8,0.); float r=length(d)/(vS.x*.2+.42); o=vec4(0.,0.,0.,vS.z*.86*pow(max(0.,1.-r),1.7)); }`;
export const CAR_VS = HEAD + NOISE + BEND + `
layout(location=0) in vec4 aM; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec3 aX;
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC; layout(location=7) in vec4 iD; // x, metres rolled, z, yaw; paint A+roll; paint B+burst; brake/lift/seed/ghost + speed in 64ths
out vec3 vV,vP,vN,vL,vLN; out vec4 vC,vAux; out vec3 vX; flat out vec4 vA; flat out vec4 vB; flat out vec4 vD; flat out vec3 vW; uniform vec4 uWheel;
void main(){
  vec3 aP=aM.xyz,q=aP*6.,n=aN; float part=floor(aM.w*32767.+.5); vW=vec3(iA.y,fract(iD.w)*64.,part);
  if(part>.5){ vec2 ax=vec2(uWheel.x,mod(part,2.)>.5?uWheel.y:uWheel.z),d=q.yz-ax; float a=mod(iA.y/uWheel.x,6.28318531),k=cos(a),j=sin(a); q.yz=ax+vec2(d.x*k-d.y*j,d.x*j+d.y*k); n.yz=vec2(n.y*k-n.z*j,n.y*j+n.z*k); } /* wheels that are their own piece really turn; and the whole of it leans */ float cr=cos(iB.w),sr=sin(iB.w); q.xy=vec2(q.x*cr+q.y*sr,-q.x*sr+q.y*cr); n.xy=vec2(n.x*cr+n.y*sr,-n.x*sr+n.y*cr);
  float b=iC.w; if(b>0.){ vec3 h=vec3(h2(aP.xy*431.+aP.z*97.),h2(aP.yz*377.+aP.x*53.),h2(aP.zx*511.+aP.y*31.))-.5; q+=(h*vec3(3.6,2.6,4.)+n*.9+vec3(0.,.9*b,0.))*b*b; }
  float c=cos(iA.w),s=sin(iA.w); vec3 p=vec3(q.x*c+q.z*s,q.y+iD.y,-q.x*s+q.z*c); n=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c);
  p+=vec3(iA.x,0.,iA.z); vec4 aux; vec3 w=bend(p,aux); vP=p; vN=n; vL=aP*6.; vLN=aN; vC=aC; vX=aX; vAux=aux; vA=iB; vB=iC; vD=iD; vV=vec3(dot(w,gR),w.y*uMirror,dot(w,gF)); gl_Position=uVP*vec4(w,1.);
}`;
export const CAR_FS = HEAD + NOISE + LIGHT + DOTS + `
/** a figure on a number plate, its middle at 0: how far p (metres) is from the nearest stroke */
const int FIG[10]=int[10](63,6,91,79,102,109,125,7,127,111);
float figure(vec2 p,int n){ int m=FIG[n]; vec2 h=vec2(.0115,.0225); float d=9.; for(int k=0;k<7;k++){ if((m>>k&1)==0) continue; bool lie=k==0||k==3||k==6; vec2 c=k==0?vec2(0.,h.y):k==3?vec2(0.,-h.y):k==6?vec2(0.):vec2(k<3?h.x:-h.x,(k==1||k==5)?h.y*.5:-h.y*.5),r=lie?vec2(h.x,0.):vec2(0.,h.y*.5); d=min(d,length(max(abs(p-c)-r,0.))); } return d; }
in vec3 vV,vP,vN,vL,vLN; in vec4 vC,vAux; in vec3 vX; flat in vec4 vA; flat in vec4 vB; flat in vec4 vD; flat in vec3 vW; out vec4 o; uniform float uKind; uniform vec4 uWheel; // radius, front axle, back axle, how far out the wheels are
void main(){
  float spun=smoothstep(4.,11.,vW.y); if(vW.z>2.5){ float g=h2(floor(gl_FragCoord.xy)+.5); if(vW.z<4.5?g<spun*.88:g>spun*.62) discard; } // at speed the spokes melt into a blur
  float b=vB.w; if(b>0.&&h2(floor(vL.xy*26.)+floor(vL.z*26.)*7.)<b*1.15) discard;
  vec3 n=normalize(vN+vec3(0.,1e-5,0.)),v=vV; float dist=length(v); if(dot(n,v)>0.) n=-n;
  float keep=form(vP,dist); if(uDots>.5&&keep<=.001) discard;
  vec3 alb=vC.rgb*(1.-clamp(vX.x+vX.y,0.,1.))+vA.rgb*vX.x+vB.rgb*vX.y; if(vX.x+vX.y>.5) alb*=vX.z>.05?.55:.8;
  if(vX.z<.05&&vX.y>.5){ float w1=vn(vec2(vL.x*9.+vL.y*5.,vL.y*22.-vL.z*6.)),w2=vn(vec2(vL.x*21.,vL.y*13.+4.)); n=normalize(n+vec3(w2-.5,(w1-.5)*1.1,0.)*.3); alb*=.88+.22*w1; }
  if(abs(uWheel.x-.272)<.002&&vL.z<-1.02&&abs(vL.x)<.083&&vL.y>.457&&vL.y<.523&&vLN.z<-.7&&dist<45.){ // every scooter has a number of its own; made up, and kept as long as it stands there
    float e=.0006+dist*.0007,x=vL.x/.0375+2.,k=clamp(floor(x),0.,3.); int n=int(floor(h2(vec2(vD.z*913.7+k*3.1,k*7.7+vD.z*31.))*9.99)); if(k<.5&&n==0) n=3; float d=figure(vec2((x-k-.5)*.0375,vL.y-.4905),n); alb=mix(vec3(.40,.40,.384),vec3(.022),mix(smoothstep(.0036+e,.0036-e,d),.42,smoothstep(.006,.016,e))); }
  float gls=vX.z,lens=1.; vec3 xtra=vec3(0.);
  if(uWheel.x>0.){ float r=uWheel.x,fr=step(abs(vL.z-uWheel.y),abs(vL.z-uWheel.z)),e=.004+dist*.0012; vec2 q=vec2(vL.y-r,vL.z-mix(uWheel.z,uWheel.y,fr)); float d=length(q)/r; bool out_=abs(vL.x)>uWheel.w&&vW.z<.5;
    if(out_&&d<1.02){ float a=atan(q.y,q.x)-mod(vW.x/r,6.28318531),face=smoothstep(.45,.75,abs(normalize(vLN).x)),s=abs(fract(a*.79577472)-.5)*1.2566*d*r,sp=smoothstep(.030+e,.030-e,s-.020*(1.-d)),was=.055/max(.055,1.2566*d*r*.5); sp=mix(sp,was,smoothstep(7.,17.,vW.y*.33/r));
      float rim=smoothstep(.74+e/r,.74-e/r,d),lip=rim*smoothstep(.64-e/r,.64+e/r,d),cap_=smoothstep(.20+e/r,.20-e/r,d),nut=0.; { float b=abs(fract(a*.79577472+.5)-.5)*1.2566*d*r; nut=smoothstep(.013+e,.013-e,length(vec2(b,(d-.13)*r))); }
      vec3 metal=vec3(.26,.27,.29),dark=vec3(.022,.022,.026),c=mix(dark,metal,max(max(sp,lip),cap_)); c=mix(c,vec3(.05),nut*smoothstep(12.,5.,vW.y)); vec3 rub=vec3(.034,.034,.038)*(1.+1.6*step(abs(fract(a*.31830989)-.5),.11)*smoothstep(.022,.010,abs(d-.86))*smoothstep(16.,7.,vW.y));
      alb=mix(vec3(.034,.034,.038)*(.7+.5*step(.3,fract(a*7.))),mix(rub,c,rim),face); gls=mix(.0,.85*max(max(sp,lip),cap_),rim*face); } }
  if(uKind>.5&&uKind<2.5&&dist<60.){ vec3 L=vL,N=normalize(vLN); float ax=abs(L.x),e=.0025+dist*.0009,fade=smoothstep(55.,30.,dist); bool car=uKind<1.5;
    // windows cut clean, with a trim line, and the seats dark behind the glass
    float y0=car?.93:1.22,y1=car?1.36:1.82; if(L.y>y0-.03&&L.y<y1+.03&&N.y<.72&&!(car&&ax>.80)){
      float t=(L.y-y0)/(y1-y0),in1=smoothstep(y0-e,y0+e,L.y)*smoothstep(y1+e,y1-e,L.y),g=0.; float back=smoothstep(car?.30:.55,car?.42:.66,abs(N.z)),sidew=1.-back;
      float w=car?.725-.13*t:.745; g=back*smoothstep(w+e,w-e,ax);
      if(car){ float a0=.70-.75*t,a1=-1.31+.5*t; g=max(g,sidew*smoothstep(a0+e,a0-e,L.z)*smoothstep(a1-e,a1+e,L.z)*smoothstep(.035-e,.035+e,abs(L.z+.42))); }
      else g=max(g,sidew*smoothstep(1.95+e,1.95-e,L.z)*smoothstep(-2.2-e,-2.2+e,L.z)*smoothstep(.03-e,.03+e,min(abs(L.z+1.1),min(abs(L.z-.1),abs(L.z-1.15)))));
      g*=in1; vec3 body=(car?vB.rgb:vA.rgb)*.8; float seat=0.; for(float k=-1.;k<2.;k+=2.){ vec2 q=vec2(L.x-k*.36,L.y-(car?1.06:1.42)); seat=max(seat,smoothstep(.012,-.012,length(max(abs(q)-vec2(car?.085:.10,.055),0.))-.03)); seat=max(seat,smoothstep(.02,-.02,length(max(abs(q+vec2(0.,.17))-vec2(.17,.07),0.))-.04)); }
      { float zc=car?-.13:.52,up_=car?1.215:1.62; vec2 q=vec2(back>.5?L.x-(car?.36:.38):L.z-zc,L.y-up_); float who=smoothstep(.10+e,.10-e,length(q*vec2(1.2,.92)))+smoothstep(.02+e,.02-e,length(max(abs(q+vec2(0.,.245))-vec2(back>.5?.13:.07,.10),0.))-.085); seat=max(seat,min(1.,who)*step(car?0.:-2.,L.y)); } // somebody is driving it
      vec3 pane=vec3(.020,.024,.032); if(back<=.5){ vec3 far_=L.x>0.?stripL(vP.z):stripR(vP.z); xtra+=far_*(.030+.055*smoothstep(y0,y1,L.y))*(1.-seat)*g*fade; } if(back>.5){ float glow=.045*smoothstep(y0,y1,L.y)+.02; xtra+=stripL(vP.z)*glow*.35*(1.-seat)*g+stripR(vP.z)*glow*.35*(1.-seat)*g; if(L.z<0.) for(float k=0.;k<7.;k+=1.) pane+=vec3(.018)*smoothstep(e,0.,abs(L.y-y0-.05-k*.05)); }
      alb=mix(mix(vec3(.018),body,smoothstep(0.,.02,min(abs(L.y-y0),abs(y1-L.y)))),pane,g); gls=mix(.8,1.,g); if(car) { float tr=smoothstep(.010+e,.010,abs(L.y-y0+.012))*sidew*smoothstep(.76,.70,L.z)*smoothstep(-1.4,-1.34,L.z); alb=mix(alb,vec3(.34,.35,.37),tr*fade); } }
    if(abs(N.x)>.55){ // doors: where they shut, and what you pull
      float seam=1.,lo=car?.40:.46,hi=car?.915:1.20; float d=car?min(abs(L.z+.42),min(abs(L.z-.74+.10*smoothstep(.75,.4,L.y)),abs(L.z+1.30-.22*smoothstep(.75,.5,L.y)))):min(abs(L.z-1.15),min(abs(L.z-.1),abs(L.z+1.1))); seam=1.-smoothstep(.0045,.0045+e,d)*1.; seam*=step(lo,L.y)*step(L.y,hi); seam=max(seam,(1.-smoothstep(.004,.004+e,abs(L.y-lo)))*step(car?-1.0:-1.1,L.z)*step(L.z,car?.70:1.15)); alb*=1.-.8*seam*fade; gls*=1.-.7*seam*fade;
      float hy=car?.835:1.06; for(float k=0.;k<2.;k+=1.){ vec2 q=vec2(L.z-(car?(k<.5?-.27:-1.08):(k<.5?.28:-.0+.02)),L.y-hy); if(!car&&k>.5) break; float h=length(max(abs(q)-vec2(.075,.008),0.))-.010; float hs=length(max(abs(q+vec2(0.,.010))-vec2(.085,.014),0.))-.014; alb*=1.-.5*smoothstep(e,-e,hs)*fade; alb=mix(alb,vec3(.42,.43,.45),smoothstep(e,-e,h)*fade*.9); }
      float cr=car?.745:.98; alb*=1.+.35*exp(-pow((L.y-cr)/.018,2.))-.25*exp(-pow((L.y-cr+.035)/.02,2.)); }
    if(N.z<-.45){ // the back: boot lid, bumper, lamps with something inside them, a plate you can read
      float w=car?.80:.74; float s=min(max(abs(ax-w),0.),9.); float seam=(1.-smoothstep(.0045,.0045+e,s))*step(car?.60:.55,L.y)*step(L.y,car?.90:2.0); seam=max(seam,(1.-smoothstep(.005,.005+e,abs(L.y-(car?.605:.55))))*step(ax,w)); alb*=1.-.8*seam*fade; alb*=1.-.45*exp(-pow((L.y-(car?.44:.50))/.016,2.));
      float py=car?.54:.665; vec2 q=vec2(L.x,L.y-py); float pl=smoothstep(e,-e,length(max(abs(q)-vec2(.225,.052),0.))-.008),fr=smoothstep(e,-e,length(max(abs(q)-vec2(.240,.066),0.))-.012); alb=mix(alb,vec3(.03),fr); alb=mix(alb,vec3(.46,.46,.44),pl); if(fr>.5){ gls=.1; lens=0.; }
      float ink_=0.,cw=.052,x0=q.x+.182; float ci=floor(x0/cw); if(ci>=0.&&ci<7.&&ci!=2.){ vec2 c=vec2(x0-(ci+.5)*cw,q.y); int dg=int(h1(vD.z*31.+ci*7.3)*9.99); if(dg==1) dg=7; int M=dg==0?63:dg==2?91:dg==3?79:dg==4?102:dg==5?109:dg==6?125:dg==7?7:dg==8?127:111; vec2 h=vec2(.0135,.0255); float bw=.0044; vec2 u=abs(c);
        #define SG(a) ((M&(a))!=0)
        float k=9.; if(SG(1)) k=min(k,length(vec2(max(u.x-h.x,0.),c.y-h.y))); if(SG(8)) k=min(k,length(vec2(max(u.x-h.x,0.),c.y+h.y))); if(SG(64)) k=min(k,length(vec2(max(u.x-h.x,0.),c.y))); if(SG(2)) k=min(k,length(vec2(c.x-h.x,max(abs(c.y-h.y*.5)-h.y*.5,0.)))); if(SG(4)) k=min(k,length(vec2(c.x-h.x,max(abs(c.y+h.y*.5)-h.y*.5,0.)))); if(SG(32)) k=min(k,length(vec2(c.x+h.x,max(abs(c.y-h.y*.5)-h.y*.5,0.)))); if(SG(16)) k=min(k,length(vec2(c.x+h.x,max(abs(c.y+h.y*.5)-h.y*.5,0.)))); ink_=smoothstep(bw+e*.7,bw-e*.7,k); } alb=mix(alb,vec3(.02,.02,.03),ink_*pl*smoothstep(26.,16.,dist)+.35*pl*smoothstep(16.,26.,dist)*step(abs(q.y),.03)*step(abs(q.x),.18));
      if(vC.r>.6&&vC.g<.2&&lens>.5){ float cell=.62+.55*smoothstep(.2,.5,abs(fract(L.y*(car?26.:11.))-.5))*(.8+.4*smoothstep(.1,.5,abs(fract(L.x*24.)-.5))); lens=mix(1.,cell,smoothstep(28.,14.,dist)); if(car&&ax<.60&&ax>.50&&L.y>.62&&L.y<.8) { lens*=.35; alb=mix(alb,vec3(.5),.6); } } }
    if(N.z>.45&&vC.a>.5&&vC.g>.7){ float yy=car?.64:.78; vec2 q=vec2(ax-(car?.66:.70),L.y-yy); float r=length(q*vec2(.9,1.)); lens=mix(1.,.35+1.5*smoothstep(.06,.02,r)+.4*smoothstep(.012,.0,abs(r-.066)),smoothstep(26.,12.,dist)); }
    if(N.z>.45&&car&&L.y>.40&&L.y<.56&&ax<.47){ float bar=smoothstep(.30,.42,abs(fract(L.y*34.)-.5)); alb=mix(vec3(.012),vec3(.16,.165,.175),bar); gls=.6; }
  }
  if(uKind>2.5&&dist<70.&&vX.z>.9&&vC.b<.05&&vC.b>.02&&vC.a<.1&&vL.z>0.){ // the cab: whoever is driving, behind dark glass
    float e=.004+dist*.0012,yc=uKind<3.5?2.03:1.40,w=abs(normalize(vLN).z); vec2 q=vec2(w>.4?vL.x-(uKind<3.5?.62:.38):vL.z-.72,vL.y-yc); float who=max(smoothstep(e,-e,length(q*vec2(1.18,.92))-.105),max(smoothstep(e,-e,length(max(abs(q+vec2(0.,.15))-vec2(0.,.05),0.))-.052),smoothstep(e,-e,length(max(abs(q+vec2(0.,.42))-vec2(.07,.12),0.))-.15)));
    alb=vec3(.02); xtra+=mix(vec3(.022,.026,.031)+.011*(stripL(vP.z)+stripR(vP.z)),vec3(.004),who); }
  if(uKind>2.5&&uKind<3.5&&vC.a>.3&&abs(vLN.x)>.6&&vL.y>1.4&&dist<90.){ // a bus at night: a lit room going by, with people in it
    float e=.004+dist*.0012,s=vL.x>0.?1.:-1.,k=floor(vL.z/.86),here=step(h2(vec2(k+s*31.,vD.z*97.)),.62),tall=.05*h2(vec2(k,vD.z*53.+s)); vec2 q=vec2(vL.z-(k+.5)*.86+.10*(h2(vec2(k*3.,vD.z*11.+s))-.5),vL.y-1.98-tall);
    float hd=smoothstep(e,-e,length(q*vec2(1.18,.92))-.105),bd=max(smoothstep(e,-e,length(max(abs(q+vec2(0.,.15))-vec2(.0,.05),0.))-.052),smoothstep(e,-e,length(max(abs(q+vec2(.015,.44))-vec2(.030,.12),0.))-.155)),man=max(hd,bd)*here, back_=smoothstep(e,-e,length(max(abs(q+vec2(.24,.38))-vec2(.030,.26),0.))-.03), rail=smoothstep(.014+e,.014-e,abs(vL.y-2.42))*.6+smoothstep(.014+e,.014-e,abs(q.x-.40))*.45;
    float shade_=(.30+.70*smoothstep(1.45,2.5,vL.y))*(1.-.55*exp(-pow((vL.y-1.6)*3.,2.))); vec3 in_=mix(vec3(.62,.70,.66),vec3(.86,.95,.90),smoothstep(2.3,2.6,vL.y))*shade_*.55; vec3 cloth=.10*(.4+hsv(h2(vec2(k,vD.z*7.+s)),.5,.8)); in_=mix(in_,vec3(.05,.07,.10),back_*.9); in_=mix(in_,in_*.35,rail); in_=mix(in_,mix(cloth*(.75+.5*smoothstep(-.12,.12,q.x)),vec3(.060,.040,.032)*(1.-.6*smoothstep(.02,.05,q.y-.25*q.x)),max(hd,step(-.17,q.y))),man*.94); xtra+=in_; lens=0.; alb=vec3(.02); }
  float red=step(.5,vC.r)*step(vC.g,.2)*step(vC.b,.3); float glass=step(.9,vC.b)*step(.9,vC.r); vec3 emi=xtra+lens*vC.rgb*vC.a*mix(.45+.3*glass,.85+2.*vD.x,red); bool soul=vX.z<.05&&vD.w>.5;
  float ao=.35+.65*smoothstep(-.1,.75,vL.y)+.0;
  vec3 c=night(alb*(1.-vC.a)*lightAt(vP,n,vAux)*ao,.85)+emi+sheen(vP,n,vAux)*gls*.75; 
  vec3 vv=normalize(v); float rim=pow(clamp(1.-dot(-vv,n),0.,1.),3.); c+=rim*(vec3(.030,.034,.040)+.10*mix(stripL(vP.z),stripR(vP.z),step(0.,n.x)))*ao;
  // whoever is out here with you is not quite solid: they smoulder off into dots at the shoulders
  float tear=.06,amt=smoothstep(26.,110.,dist); if(soul){ float up=smoothstep(.95,1.85,vL.y+.55*(vn(vec2(vL.x*7.+vL.z*5.,vL.y*6.-uTime*1.1))-.5)); amt=max(amt,up*.7*smoothstep(12.,30.,dist)); tear=.10+.30*up; }
  if(b>0.) c+=vec3(.75,.82,.9)*b*.9;
  float fog=1.-exp(-dist*dist*.000032); c=mix(c,uHaze,fog);
  o=vec4(ink(c,vL,normalize(vLN),dist,keep,b>0.?1.:amt,tear),1.);
}`;

// ---------------------------------------------------------------- the rider's own hands and bars, in camera space
// ---------------------------------------------------------------- wires, cables and strings of bulbs' cord
export const WIRE_VS = HEAD + BEND + `
layout(location=0) in vec2 aP; layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC; // from+sag, to+width, colour+glow
out vec3 vP; out vec4 vAux; out float vA; flat out vec4 vC; uniform vec2 uRes; uniform float uFar;
vec3 at(float t){ vec3 p=mix(iA.xyz,iB.xyz,t); p.y-=iA.w*4.*t*(1.-t); return p; }
void main(){ vec4 aux,x; vec3 p=at(aP.x),q=at(aP.x+(aP.x<.99?.02:-.02)); vec4 a=uVP*vec4(bend(p,aux),1.),b=uVP*vec4(bend(q,x),1.); vP=p; vAux=aux; vC=iC;
  vec2 d=(b.xy/max(b.w,.05)-a.xy/max(a.w,.05))*uRes*(aP.x<.99?1.:-1.); d=length(d)<1e-5?vec2(1,0):normalize(d); float w=iB.w*uRes.y*.75/max(a.w,.2),m=max(w,1.1); vA=min(1.,w/1.1)*smoothstep(uFar,uFar*.6,a.w)*step(.3,a.w); a.xy+=vec2(-d.y,d.x)*aP.y*m/uRes*a.w; gl_Position=a; }`;
export const WIRE_FS = HEAD + NOISE + LIGHT + `
in vec3 vP; in vec4 vAux; in float vA; flat in vec4 vC; out vec4 o; uniform float uPitch;
void main(){ vec3 L=lightAt(vP,vec3(0.,1.,0.),vAux)+lightAt(vP,vec3(0.,-1.,0.),vAux)*.6; vec3 c=vC.rgb*mix(L,vec3(1.),vC.a); o=vec4(c,vA*(vC.a>.5?.9:.85)); }`;

// ---------------------------------------------------------------- points of light
export const GLOW_VS = HEAD + BEND + `
layout(location=0) in vec2 aP; layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; out vec2 vQ; flat out vec4 vC; uniform vec2 uRes; uniform float uFar; uniform float uStar;
void main(){ vec4 aux; vec3 w=bend(iA.xyz,aux); vec4 c=uVP*vec4(w,1.); float k=iB.w>=1.?uStar:1.; c.z-=.35*c.z/max(c.w,.1)*.02; float s=iA.w*k; vec2 px=vec2(s*uRes.y*.75/max(c.w,.3)); px=max(px,vec2(1.6)); px=min(px,vec2(uRes.y*.8)); if(c.w<.4) px*=0.; c.xy+=aP*px/uRes*2.*c.w; vQ=aP; vC=vec4(iB.rgb*smoothstep(uFar*1.15,uFar*.7,c.w),iB.w); gl_Position=c; }`;
export const GLOW_FS = HEAD + `
in vec2 vQ; flat in vec4 vC; out vec4 o; uniform float uMirror;
float ray(vec2 q,float a,float w){ vec2 d=vec2(cos(a),sin(a)); float t=abs(dot(q,d)),s=abs(dot(q,vec2(-d.y,d.x))); return exp(-s*s/(w*w*(1.02-t)*(1.02-t)))*pow(max(0.,1.-t),2.6); }
void main(){ float r=length(vQ); if(r>1.) discard; float k; if(vC.a<-.5){ k=exp(-r*r*4.2)*.6*smoothstep(1.,.45,r); /* steam: no bright middle */ } else if(vC.a<1.){ k=exp(-r*r*7.)*.55+exp(-r*r*90.)*1.8; k*=smoothstep(1.,.6,r); }
  else { k=exp(-r*r*700.)*4.2+(exp(-r*r*44.)*.16+exp(-r*r*7.)*.05)*smoothstep(1.,.5,r); if(uMirror>0.){ k+=ray(vQ,-.42,.0045)*.62+ray(vQ,2.45,.0035)*.26+ray(vQ,1.2,.003)*.10; } }
  o=vec4(vC.rgb*k,0.); }`;

// ---------------------------------------------------------------- rain and dust, stretched by your speed
export const RAIN_VS = HEAD + NOISE + `
layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec3 uMove; uniform vec3 uRight; uniform vec3 uFwd; uniform vec3 uAt; uniform vec2 uRes; uniform float uStreak; uniform float uWet; out float vA; out vec2 vQ;
void main(){ float i=float(gl_InstanceID); vec3 b=vec3(26.,15.,34.); vec3 p=vec3(h1(i*1.37),h1(i*2.91+4.),h1(i*3.77+9.))*b; p=mod(p-uAt,b)-vec3(b.x*.5,b.y*.42,2.); // world axes, camera at 0
  vec3 q=p+uMove*uStreak; vec4 a=uVP*vec4(p,1.),c=uVP*vec4(q,1.); float ok=step(.5,a.w)*step(.5,c.w); vec2 s0=a.xy/a.w,s1=c.xy/c.w,d=(s1-s0)*uRes; float l=length(d); d=l<.01?vec2(0,1):d/l; vec4 e=aP.y>0.?c:a; float w=(1.+.012*uRes.y*.1/max(a.w,.8)); e.xy+=vec2(-d.y,d.x)*aP.x*w/uRes*e.w; if(l<2.) e.xy+=d*aP.y*1.2/uRes*e.w;
  vA=ok*(.10+.5*h1(i*9.1))*smoothstep(0.,3.,a.w)*uWet/(1.+l*.012); vQ=aP; gl_Position=e; }`;
export const RAIN_FS = HEAD + `in float vA; in vec2 vQ; out vec4 o; uniform vec3 uTint; void main(){ o=vec4(uTint*vA*(1.-abs(vQ.x))*(.45+.55*vQ.y*.5+.25),0.); }`;

// ---------------------------------------------------------------- sky, far towers, river
/** the light of a big city in damp air, seen from inside it: a low warm dimness along the skyline, more of it in some places than in others, gone by the time you look up. The far buildings stand dark in front of it, and further ones paler */
const GLOW_AIR = `
vec3 air(vec3 d,vec3 haze){ float e=max(d.y,0.),u=.62+.76*vn(d.xz*2.3+7.); return vec3(1.,.70,.47)*(.0190*exp(-e*8.)+.0100*exp(-e*2.6))*u+haze*.42*exp(-e*5.); }`;
export const SKY_VS = HEAD + `layout(location=0) in vec2 aP; out vec2 vQ; void main(){ vQ=aP; gl_Position=vec4(aP,.99999,1.); }`;
export const SKY_FS = HEAD + NOISE + GLOW_AIR + `in vec2 vQ; out vec4 o; uniform vec3 uR,uU,uF; uniform vec2 uTan; uniform vec3 uHaze; uniform float uTime; uniform float uOpen;
void main(){ vec3 d=normalize(uF+uR*vQ.x*uTan.x+uU*vQ.y*uTan.y); float e=max(d.y,0.); vec2 q=d.xz/(e+.16); float cl=fbm(q*1.1+uTime*.012); float cl2=fbm(q*2.6-uTime*.018+cl);
  vec3 c=vec3(.0021,.0021,.0024)+air(d,uHaze)*(.72+.75*smoothstep(.25,.8,cl)*(.6+.8*cl2))+vec3(.0040,.0028,.0020)*smoothstep(.34,.85,cl)*exp(-e*.9); /* thin cloud, lit from underneath */
  vec3 M=normalize(vec3(-.42,.50,.76)); float m=dot(d,M); float disc=smoothstep(.99935,.99955,m); c+=uOpen*(disc*vec3(1.,.93,.78)*(1.1+.5*fbm(d.xy*90.))*smoothstep(.72,.4,cl2)+vec3(.35,.36,.42)*pow(max(m,0.),420.)*.35+vec3(.10,.11,.16)*pow(max(m,0.),24.)*.22);
  o=vec4(c,1.); }`;

export const FAR_VS = HEAD + NOISE + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; uniform mat4 uVP; uniform vec3 uOff; uniform float uFlip; out vec3 vL,vN,vW; flat out vec4 vB; flat out vec3 vS;
void main(){ vec3 s=vec3(iA.z,iB.x,iA.w),q=aP*s; float c=cos(iB.y),k=sin(iB.y); vec3 p=vec3(q.x*c+q.z*k,q.y,-q.x*k+q.z*c)+vec3(iA.x,0.,iA.y); p-=uOff; if(uFlip>0.) p.y=-p.y-uOff.y*2.; vL=q; vN=aN; vB=iB; vS=s; vW=p; gl_Position=uVP*vec4(p,1.); gl_Position.z=min(gl_Position.z,gl_Position.w*.9999); }`;
export const FAR_FS = HEAD + NOISE + GLOW_AIR + `
in vec3 vL,vN,vW; flat in vec4 vB; flat in vec3 vS; out vec4 o; uniform vec3 uHaze; uniform float uTime; uniform float uFlip; uniform float uSee;
void main(){ float seed=vB.w; float dist=length(vW); vec2 m=abs(vN.x)>.5?vL.zy:vL.xy; vec3 c=vec3(.0030,.0031,.0036)*(1.+vN.x*.3);
  if(vN.y<.5){ vec2 cell=vec2(1.7+1.3*h1(seed*3.),3.1),g=m/cell,i=floor(g),f=fract(g)-.5; vec2 w=fwidth(g); float aa=clamp(max(w.x,w.y),0.,1.); float on=h2(i+seed*91.); float dens=mix(.97,.86,h1(seed*7.)); dens+=.14*step(h1(i.y*3.7+seed*13.),.34)+.10*(1.-smoothstep(.38,.62,vn(i*vec2(.33,.21)+seed*17.))); /* whole floors asleep, and lit ones in twos and threes */ vec3 lit=mix(vec3(1.,.70,.40),vec3(.80,.90,1.),step(.62,h1(seed))); vec2 bx=smoothstep(vec2(.36,.30)+max(vec2(.05),w*.7),vec2(.36,.30)-max(vec2(.05),w*.7),abs(f)); float d=bx.x*bx.y; float fine=smoothstep(1.3,.55,aa),k=step(dens,on)*(.35+1.1*h2(i*1.7+seed)); c+=lit*mix(max(0.,1.-dens)*.34,k*mix(d,.40,smoothstep(.5,1.2,aa)),fine)*.5; /* too small to be seen one by one: an even dimness, that does not twinkle */
    float top=smoothstep(4.,1.,vS.y-vL.y); c+=vec3(1.,.70,.42)*top*step(.86,h1(seed*41.))*.35; 
    float edge=min(abs(m.x-(-.5)*(abs(vN.x)>.5?vS.z:vS.x)),abs(m.x-.5*(abs(vN.x)>.5?vS.z:vS.x))); c+=vec3(.10,.22,1.)*smoothstep(1.2,.2,edge)*step(.93,h1(seed*61.))*1.6; }
  float fog=1.-exp(-dist*.00105); vec3 hz=air(vW/dist,uHaze)*.80+vec3(.0016); c=mix(c,hz,fog);
  if(uFlip>0.){ float dep=vL.y; float rp=vn(vec2(vW.x*.10+vW.z*.07,vW.y*.55+uTime*1.6)); c*=smoothstep(.30,.75,rp)*exp(-dep*.013)*.85; c+=uHaze*.25; }
  o=vec4(c*uSee+(1.-uSee)*uHaze*.8,1.); }`;
export const GOLD_FS = HEAD + NOISE + `
in vec3 vL,vN,vW; flat in vec4 vB; flat in vec3 vS; out vec4 o; uniform vec3 uHaze; uniform float uTime; uniform float uFlip; uniform float uSee;
void main(){ float h=vL.y/vS.y; vec3 n=normalize(vN+vec3(0.,1e-5,0.)); float a=atan(vL.z,vL.x); float orn=vn(vec2(a*14.,vL.y*1.5))*.6+vn(vec2(a*34.,vL.y*4.))*.4; float up=smoothstep(.8,-.5,n.y); float tier=.5+.5*sin(vL.y*2.6); vec3 c=vec3(1.,.62,.26)*(.03+.95*orn*orn*(.45+.55*tier))*(.35+.8*up)*(1.15-.55*h); c+=vec3(1.,.85,.5)*step(.93,vn(vec2(a*20.,vL.y*2.2)))*1.4; float fog=1.-exp(-length(vW)*.0011); c=mix(c,uHaze,fog);
  if(uFlip>0.) c*=smoothstep(.3,.75,vn(vec2(vW.x*.12+vW.z*.07,vW.y*.6+uTime*1.6)))*exp(-vL.y*.016)*.8; o=vec4(c*uSee,1.); }`;

// ---------------------------------------------------------------- after: glow, speed, colour
export const QUAD_VS = HEAD + `layout(location=0) in vec2 aP; out vec2 vQ; void main(){ vQ=aP*.5+.5; gl_Position=vec4(aP,0.,1.); }`;
export const DOWN_FS = HEAD + `in vec2 vQ; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uCut;
void main(){ vec3 c=texture(uT,vQ).rgb*4.; c+=texture(uT,vQ+uPx*vec2(-1,-1)).rgb+texture(uT,vQ+uPx*vec2(1,-1)).rgb+texture(uT,vQ+uPx*vec2(-1,1)).rgb+texture(uT,vQ+uPx*vec2(1,1)).rgb; c/=8.; c=min(c,vec3(9.)); if(uCut>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uCut*.35,uCut*1.7,l); } o=vec4(c,1.); }`;
export const UP_FS = HEAD + `in vec2 vQ; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uK;
void main(){ vec3 c=vec3(0.); c+=texture(uT,vQ+uPx*vec2(-2,0)).rgb+texture(uT,vQ+uPx*vec2(2,0)).rgb+texture(uT,vQ+uPx*vec2(0,2)).rgb+texture(uT,vQ+uPx*vec2(0,-2)).rgb; c+=2.*(texture(uT,vQ+uPx*vec2(-1,1)).rgb+texture(uT,vQ+uPx*vec2(1,1)).rgb+texture(uT,vQ+uPx*vec2(1,-1)).rgb+texture(uT,vQ+uPx*vec2(-1,-1)).rgb); o=vec4(c/12.*uK,1.); }`;
export const LAST_FS = HEAD + NOISE + `in vec2 vQ; out vec4 o; uniform sampler2D uT,uB,uB2; uniform vec2 uMid; uniform float uRush; uniform float uFade; uniform vec2 uRes; uniform float uHit; uniform float uSeed;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){ vec2 d=vQ-uMid; float r=length(d*vec2(uRes.x/uRes.y,1.)); float k=uRush*smoothstep(.16,.95,r)*.055; vec3 c=vec3(0.); float j=h2(gl_FragCoord.xy)*.0;
  if(k>.0012){ for(int i=0;i<7;i++){ float t=(float(i)+j)/7.; c+=texture(uT,vQ-d*k*t).rgb; } c/=7.; } else c=texture(uT,vQ).rgb;
  float ca=(.0010+.0035*uRush+.02*uHit)*r; c.r=mix(c.r,texture(uT,vQ+d*ca-d*k*.4).r,.6); c.b=mix(c.b,texture(uT,vQ-d*ca-d*k*.4).b,.6);
  c+=(texture(uB,vQ).rgb+texture(uB2,vQ).rgb*.78)*.40; c*=1.-.62*smoothstep(.38,1.10,length(d*vec2(uRes.x/uRes.y*1.25,.95))); c=aces(c*1.30); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,.95); c+=vec3(-.001,.0015,-.0005)*(1.-l); c=pow(c,vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.32); c=.0196+c*.98; float gr=h2(floor(gl_FragCoord.xy/max(1.,uRes.y/900.))+fract(uSeed)*431.)-.5; c+=gr*(.030+.035*sqrt(l))*(1.-.6*l); o=vec4(c*uFade,1.); }`;
