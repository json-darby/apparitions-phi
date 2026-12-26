// The ride's look. One rule holds it together: light is worked out properly (street lamps, shop glow, headlights, a wet
// road that mirrors the city), then every surface is drawn as glowing dots that stay fixed to it in 3D and keep the same
// size on screen near and far, like the faces in the rest of the app.
import { PATH_N } from './route';

export const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

/** road space to world space */
const BEND = `
uniform vec4 uPath[${PATH_N}]; uniform vec4 uAux[${PATH_N}]; uniform float uPz; uniform mat4 uVP; uniform float uMirror;
vec3 gR, gF;
vec3 bend(vec3 p, out vec4 aux){
  float u=clamp((p.z-uPz)/5.,0.6,${PATH_N - 4}.); float s=u-.5; int i=int(floor(s)); float f=s-float(i);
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
uniform sampler2D uStrip; uniform vec3 uCam; uniform vec3 uBike; uniform float uTime; uniform vec3 uHaze; uniform float uFlash;
vec3 lampCol(float k){float z=k*30.; return z>1120.&&z<1540.?vec3(1.,.74,.44):h1(k*7.13)<.26?vec3(1.,.60,.26):vec3(.86,.95,1.);}
vec3 zoneCol(float z){return z<330.?vec3(1.,.68,.36):z<640.?vec3(.70,.82,.95):z<1120.?vec3(1.,.64,.30):z<1540.?vec3(1.,.72,.36):vec3(1.,.20,.12);}
/** what light looks like on things at two in the morning: nearly no colour, and it falls away into black */
vec3 night(vec3 c,float hue){ float l=dot(c,vec3(.3,.55,.15)); vec3 g=mix(l*vec3(1.,.99,.96),c,hue); return g*smoothstep(-.015,.10,l); }
vec3 stripT(float z,float r){ vec3 c=texture(uStrip,vec2(z/2048.+.125,r)).rgb; return c*(z>640.&&z<880.?2.3:2.1); }
vec3 stripL(float z){return stripT(z,.25);}
vec3 stripR(float z){return stripT(z,.75);}
vec3 lightAt(vec3 p,vec3 n,vec4 aux){
  vec3 L=vec3(.022,.023,.027)*(1.1+.7*n.y)+uHaze*.7;
  float dl=max(p.x+aux.y,.05),dr=max(aux.y-p.x,.05),hy=3.-p.y;
  vec3 a=normalize(vec3(-dl-.6,hy,0.)),b=normalize(vec3(dr+.6,hy,0.));
  float up=exp(-max(p.y-3.4,0.)*.17);
  L+=stripL(p.z)*up*(max(dot(n,a),0.)*.95+.13)/(1.+dl*dl*.028);
  L+=stripR(p.z)*up*(max(dot(n,b),0.)*.95+.13)/(1.+dr*dr*.028);
  if(aux.z>.01){ float k0=floor(p.z/30.);
    for(float i=-1.;i<2.;i+=1.){ float k=k0+i,s=mod(k,2.)<1.?-1.:1.; vec3 q=vec3(s*(aux.x-1.3),8.3,(k+.5)*30.)-p; float d2=dot(q,q);
      L+=lampCol(k)*aux.z*max(dot(n,q/sqrt(d2)),0.)*44./(d2+7.); } }
  vec3 h=p-uBike; if(h.z>0.){ float w=.9+h.z*.16,e=exp(-(h.x*h.x)/(w*w)-pow(max(p.y-1.1,0.)*.55,2.)); L+=vec3(1.,.93,.8)*e*(max(-n.z,0.)*.34+max(n.y,0.)*.42)*1.7/(1.+h.z*h.z*.0055)*smoothstep(.2,2.5,h.z); }
  return L+uFlash*vec3(.5,.6,.9)*(max(n.y,0.)*.6+.2);
}
/** what a shiny panel mirrors: the lamps sliding over it and the shop light either side */
vec3 sheen(vec3 p,vec3 n,vec4 aux){
  vec3 v=normalize(p-uCam),r=reflect(v,n); float fr=.05+.95*pow(clamp(1.-dot(-v,n),0.,1.),4.); vec3 c=uHaze*1.6;
  if(r.y>.02){ float t=(8.3-p.y)/r.y,z=p.z+r.z*t,x=p.x+r.x*t,k=floor(z/30.),s=mod(k,2.)<1.?-1.:1.; c+=lampCol(k)*aux.z*7.*exp(-pow((z-(k+.5)*30.)*.42,2.)-pow((x-s*(aux.x-1.3))*.5,2.)); }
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
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aU; layout(location=3) in vec2 aM;
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC;
out vec3 vP,vN,vL; out vec4 vU,vAux; flat out vec4 vK; flat out vec4 vT; uniform float uTime; uniform vec3 uCam;
void main(){
  float side=iA.y; vec3 q=aP*vec3(iC.y,iC.z,iC.w); // along, up, out
  vec3 p=vec3(side*(iA.z-q.z),iC.x+q.y,iA.x-side*q.x);
  vec3 n=normalize(vec3(-side*aN.z,aN.y,-side*aN.x));
  if(aM.x>14.5&&aM.x<15.5){ p.x-=side*.05*sin(uTime*1.7+p.z*2.+p.y)*(1.-aU.y); }
  if(aM.x>21.5&&aM.x<22.5){ vec2 at=vec2(side*iA.z,iA.x),d=normalize(at-uCam.xz+vec2(0.,1e-4)); p.xz=at+vec2(d.y,-d.x)*q.x; p.x+=sin(uTime*.7+iA.x)*.012*q.y; }
  vec4 aux; vec3 w=bend(p,aux); vP=p; vN=n; vL=vec3(q.x,q.y,q.z); vU=vec4(aU.xy,aU.zw*vec2(1.)); vAux=aux; vK=vec4(aM.x,aM.y,iA.w,side); vT=iB;
  gl_Position=uVP*vec4(w,1.);
}`;

export const CITY_FS = HEAD + NOISE + LIGHT + DOTS + `
in vec3 vP,vN,vL; in vec4 vU,vAux; flat in vec4 vK; flat in vec4 vT; out vec4 o;
uniform sampler2D uSigns; uniform sampler2D uPeople; uniform sampler2D uFaces; uniform sampler2D uWord; uniform vec4 uSay; // formed, blown away, colour, size
vec3 goods(vec2 g,float k,float rnd){ // a shelf bay: rows of tins, bottles, folded cloth or fruit, each lit from above and standing on the shelf
  float w=k<.5?.30:k<1.5?.11:k<2.5?.34:k<3.5?.17:k<4.5?.10:.16; vec2 c=vec2(g.x/w,g.y/.40),i=floor(c),f=fract(c); float h=h2(i+rnd*19.),h3=h2(floor(vec2(c.x/5.,c.y))+rnd*7.);
  float tall=k<1.5?.45+.4*h3:k<2.5?.5+.1*h:.5+.35*h3; float body=smoothstep(.02,.10,f.x)*smoothstep(.98,.90,f.x)*step(.07,f.y)*step(f.y,tall)*step(h,.93);
  float round_=.45+.75*sqrt(max(0.,1.-pow(abs(f.x-.5)*2.,2.))); vec3 a=k<.5?mix(vec3(.75,.42,.16),vec3(.8,.72,.55),h):k<1.5?mix(vec3(.62,.66,.66),hsv(fract(h3*3.7),.78,.80),step(.28,h3)):k<2.5?hsv(h3,.42,.5+.35*h):k<3.5?hsv(.09+.03*h,.78,.95):k<4.5?mix(hsv(.09+.05*h,.8,.55),hsv(.32+.1*h,.6,.35),step(.55,h3)):hsv(.24+.15*h3,.45,.5);
  if(k>.5&&k<1.5||k>3.5) a=mix(a,vec3(.80),step(.34,f.y/tall)*step(f.y/tall,.56)*.45);
  float shelf=step(f.y,.07); return mix(a*body*round_*(.55+.6*f.y/tall)+vec3(.035)*(1.-body),vec3(.42,.40,.37),shelf)*(1.-.55*smoothstep(.72,1.,f.y)); }
/** a real room behind the glass: back wall, side walls, floor, ceiling tubes and somebody standing in it */
vec3 room(vec2 uv,vec2 sz,vec3 rd,float kind,float rnd,float deep){
  vec3 ro=vec3(uv*sz,0.),D=vec3(sz,deep); vec3 iv=1./(rd+vec3(1e-5)),t3=(step(0.,rd)*D-ro)*iv; float t=min(t3.x,min(t3.y,t3.z)); vec3 h=ro+rd*t; bool back=t==t3.z,sidew=t==t3.x;
  bool spa=kind>5.5&&kind<6.5,bar_=kind>6.5&&kind<7.5,mart=kind>7.5; vec3 tone=kind<.5?vec3(1.,.72,.42):kind<1.5?vec3(.84,.96,1.):kind<2.5?vec3(1.,.90,.76):kind<3.5?vec3(1.,.62,.36):kind<5.5?vec3(1.,.80,.56):spa?mix(vec3(1.,.42,.62),vec3(1.,.70,.42),step(.5,h1(rnd*3.1))):bar_?mix(vec3(1.,.10,.16),vec3(.14,.34,1.),step(.55,h1(rnd*3.1))):vec3(.94,1.,1.);
  if(spa) kind=9.; if(bar_) kind=4.; if(mart) kind=1.;
  float plain=step(kind,.5)+step(3.5,kind); if(mart) plain=0.; vec2 g=back?h.xy:h.zy; vec3 c=vec3(.30); float shelf=back?step(h.y,sz.y*.84)*(spa?0.:1.):sidew?1.-plain:0.,gain=1.;
  // the counter, in front of the shelves
  float cz=1.35+.5*h1(rnd*31.),ct=cz/max(rd.z,1e-3); vec3 q=ro+rd*ct; float cw=sz.x*(.3+.25*h1(rnd*8.)),cx=sz.x*(.15+.3*h1(rnd*3.)); bool bar=ct<t&&q.y<.98&&q.y>0.&&q.x>cx&&q.x<cx+cw;
  if(bar){ g=q.xy*1.6; shelf=step(.25,q.y)*step(q.y,.85)*step(.5,kind); gain=.75; t=ct; h=q; }
  if(spa&&back){ c=mix(vec3(.42,.10,.16),vec3(.60,.22,.24),.5+.5*sin(h.x*26.+sin(h.x*7.)*2.))*(.7+.3*h.y); vec2 lo=vec2(h.x-sz.x*.5,h.y-1.95); float a=atan(lo.y,lo.x),pet=.26+.11*abs(cos(a*2.5)); c+=vec3(1.,.72,.36)*smoothstep(.02,.0,abs(length(lo)-pet))*step(-.12,lo.y)*1.6; }
  // a row of reclining chairs down the massage shop, or stools along the bar
  if(spa||bar_){ float rz=spa?1.5:.95,rt=rz/max(rd.z,1e-3); vec3 e=ro+rd*rt; float w=spa?.92:.62,cx2=fract(e.x/w)-.5; float body=spa?step(abs(cx2),.38)*step(e.y,1.12-.5*cx2*cx2*1.6)*step(0.,e.y):max(step(abs(cx2),.05)*step(e.y,.78),step(abs(cx2),.27)*step(.74,e.y)*step(e.y,.84)); if(rt<t&&body>.5&&e.x>.12&&e.x<sz.x-.12){ t=rt; h=e; back=false; sidew=false; vec3 cc=spa?vec3(.52,.40,.30)*(.55+.5*e.y)*(.75+.25*sin(e.y*22.)):vec3(.09); if(spa&&e.y>.80) cc=vec3(.80,.78,.74)*(.7+.3*cos(cx2*8.)); return cc*tone*1.05; } }
  vec3 stock=goods(g,kind,rnd);
  if(bar) c=q.y>.9?vec3(.6):vec3(.18,.15,.13)*(.6+.7*vn(vec2(q.x*2.,q.y*30.)));
  else if(sidew&&!back){ c=vec3(.34,.31,.27)*(.75+.35*vn(h.zy*3.)); if(kind<.5&&h.y<1.3) c*=vec3(.55,.75,.72); float fr=step(abs(h.y-1.85),.28)*step(abs(mod(h.z,1.3)-.65),.24)*plain; { float hz2=smoothstep(-.02,.02,h.y-1.80-.05*sin(h.z*9.+rnd*20.)); c=mix(c,mix(vec3(.10,.20,.17),hsv(.06+.07*h1(floor(h.z/1.3)+rnd),.55,.75),hz2),fr); } }
  else if(!back){ if(rd.y>0.){ float tube=smoothstep(.07,.03,abs(mod(h.x,1.6)-.8))*step(abs(mod(h.z,1.7)-.85),.62); c=vec3(.35)+tube*vec3(5.); } else { vec2 f=floor(h.xz/.4); c=vec3(.28+.16*mod(f.x+f.y,2.)); } }
  c=mix(c,stock*gain,shelf); if(back||sidew) c*=.55+.6*smoothstep(0.,sz.y,h.y);
  c=mix(vec3(dot(c,vec3(.33))),c,mart?.85:.62); c*=tone*(.40+.60*smoothstep(deep*1.25,0.,h.z))*(mart?1.25:bar_?.85:1.05);
  if(bar_) c+=tone*.9*smoothstep(.05,.0,abs(h.y-.98))*step(1.2,h.z)+tone*.5*smoothstep(.06,.0,abs(h.y-2.4))*(back?1.:0.);
  float who=8.+floor(h1(rnd*91.7)*8.),pd=.8+h1(rnd*13.)*1.3,pt=pd/max(rd.z,1e-3); q=ro+rd*pt; // the keeper
  float px=(q.x-sz.x*(.25+.5*h1(rnd*5.)))/.95+.5,py=q.y/1.78; vec4 pb=textureLod(uPeople,vec2((who+clamp(px,0.,1.))/16.,1.-py),1.); float in1=step(0.,px)*step(px,1.)*step(0.,py)*step(py,1.)*step(pt,t); c=mix(c,pb.rgb*pb.rgb*tone*1.5,smoothstep(.4,.6,pb.a)*in1);
  return c;
}
void main(){
  vec3 n=normalize(vN+vec3(0.,1e-5,0.)),v=vP-uCam; float dist=length(v); vec3 rd=v/dist; if(dot(n,v)>0.) n=-n;
  float m=floor(vK.x+.5),r=vK.y,seed=vK.z,side=vK.w,amount=smoothstep(26.,120.,dist),tear=.38*smoothstep(20.,110.,dist),hue=.80; vec3 zc=zoneCol(vP.z); vec2 uv=vU.xy,sz=max(vU.zw,vec2(.01)); vec2 M=uv*sz;
  float keep=form(vP,dist); if(uDots>.5&&keep<=.001&&dist>uFar) discard;
  vec3 alb=vT.rgb,emi=vec3(0.); float gloss=0.; vec3 lrd=vec3(-side*rd.z,rd.y,side*rd.x);
  if(m<.5){ // old plaster: rain streaks, patches, damp at the foot
    float s=fbm(vec2(vP.z*.9+vP.x,vP.y*.35)+seed*9.),st=smoothstep(.45,.85,vn(vec2((vP.z+vP.x)*5.,vP.y*.22)+seed*31.)); alb*=.55+.75*s; alb*=1.-.55*st*smoothstep(.2,1.,uv.y); alb=mix(alb,alb*vec3(.55,.62,.5),smoothstep(.62,.8,fbm(vP.zy*1.7+seed)));
  } else if(m<1.5){ // a window: frame, bars, a room or a curtain
    float cols=max(1.,floor(sz.x/.62+.5)); vec2 g=vec2(uv.x*cols,uv.y*2.); vec2 f=abs(fract(g)-.5); float bar=max(smoothstep(.5-.05*cols/sz.x,.5-.03*cols/sz.x,f.x),smoothstep(.5-.05/sz.y*2.,.5-.03/sz.y*2.,f.y)*step(.35,h1(seed*3.+r)));
    float on=h1(seed*57.3+r*13.1+floor(uv.x*1.)); vec3 lit=on>.95?vec3(.7,.86,1.):vec3(1.,.70,.38);
    vec3 c=vec3(.004,.005,.007);
    if(on>.70){ float cur=step(.45,h1(r*7.+seed*3.)); float pleat=.6+.4*sin(M.x*38.+seed*9.); c=lit*mix((.35+.9*uv.y)*pleat*.55,.3+.9*smoothstep(0.,1.,uv.y+lrd.y*.8),1.-cur)*(on>.86?1.:.45); if(on>.97) c*=.55+.45*vn(vec2(uTime*3.,seed*40.)); }
    alb=vec3(.42,.42,.4)*.6; emi=c*(1.-bar)*.8; alb*=bar; gloss=(1.-bar)*.9;
  } else if(m<2.5){ { float kd=floor(r+.01),shut=kd>5.5?1.:h1(seed*91.); emi=room(uv,sz,lrd,kd,seed,3.6)*(shut<.16?.06:shut<.45?.42:.88); amount*=.8; } float gl=step(.62,fract(r)); gloss=gl*.8; alb*=0.; if(gl>.5){ float f=min(min(uv.x*sz.x,(1.-uv.x)*sz.x),min(abs(uv.x-.5)*sz.x,min(uv.y,1.-uv.y)*sz.y)); float b=smoothstep(.05,.035,f); emi*=1.-b; alb=vec3(.5)*b; }
  } else if(m<3.5){ float rib=.5+.5*sin(M.y*52.); alb*=(.35+.65*rib)*(.7+.5*fbm(M*1.4+seed*7.)); gloss=.12; float tag=smoothstep(.62,.68,fbm(M*vec2(2.2,3.)+seed*50.))*step(.6,h1(seed*5.)); alb=mix(alb,vec3(.5),tag*step(uv.y,.7)*.5);
  } else if(m<4.5){ // a lit sign with Thai on it
    vec2 q=uv; if(abs(vN.x)<.5&&side*n.z<0.) q.x=1.-q.x; float cell=floor(r+.01),tall=step(32.,cell); cell=mod(cell,32.);
    vec2 cs=tall>.5?vec2(1./16.,.25):vec2(.25,1./16.); vec2 at=tall>.5?vec2(mod(cell,16.),2.+floor(cell/16.)):vec2(mod(cell,4.),floor(cell/4.));
    vec3 tx=texture(uSigns,(at+vec2(q.x,1.-q.y))*cs).rgb; tx*=tx; float live=h1(seed*61.+cell),pw=live<.16?.05:live<.42?.55:1.15; float fl=h1(seed*71.)>.88?step(.35,vn(vec2(uTime*9.,seed*9.)))*.8+.2:1.; float tubes=.80+.30*exp(-pow((fract(uv.y*max(1.,floor(sz.y/.45)))-.5)*2.2,2.));
    emi=tx*2.1/(1.+3.2*dot(tx,vec3(.3,.55,.15)))*tubes*pw*fl; alb=vec3(.05)+tx*.25; amount*=.6; tear*=.4;
  } else if(m<5.5){ float s=step(.5,fract(M.x*1.6)); alb=mix(vT.rgb*1.2,vec3(.62,.60,.55),s)*.8; alb*=.75+.3*sin(M.x*20.); 
  } else if(m<6.5){ alb=vec3(.10,.105,.12)*(.7+.6*vn(M*6.+seed)); gloss=.35;
  } else if(m<7.5){ { float hh=fract(r),hs=h1(seed*37.); if(hh>.8) hh=hs<.36?.985:hs<.56?.075:hs<.74?.53:hs<.86?.90:.80; emi=hsv(hh,.86,1.)*1.35; if(r>=1.) emi=vec3(1.,.80,.52)*1.3; if(r>=2.) emi=vec3(.80,.92,1.)*1.2; amount*=.2; tear=0.; } if(r>=3.) emi=vec3(1.,.05,.03)*2.6*(.4+.6*step(.5,fract(uTime*.7+seed)));
  } else if(m<8.5){ vec2 q=M-vec2(sz.y*.5,sz.y*.5); float d=length(q)/(sz.y*.42); alb=vec3(.55,.56,.54)*(.6+.4*fbm(M*4.+seed)); if(d<1.) alb*=.16+.5*smoothstep(.06,.0,abs(fract(d*4.)-.5)-.12)*.5+.3*step(.72,cos(atan(q.y,q.x)*3.+uTime*(6.+9.*seed)))*step(d,.8);
  } else if(m<9.5){ float l=fbm(vP.zy*7.+vP.x*5.); alb=mix(vec3(.02,.07,.03),vec3(.10,.26,.07),l*1.3); 
  } else if(m<10.5){ // the giant screen: somebody from the course, watching you go by
    vec2 g=vec2(uv.x,1.-uv.y); float who=floor(mod(uTime*.14+seed*4.,4.)),ph=fract(uTime*.14+seed*4.); vec2 q=(g-.5)*vec2(sz.x/sz.y,1.)*.98+.5; float line=1.-.9*smoothstep(.04,0.,ph)-.9*smoothstep(.96,1.,ph);
    float j=step(.985,vn(vec2(uTime*7.,floor(g.y*18.))))*.06; float f=(q.x>0.&&q.x<1.)?texture(uFaces,vec2((who+clamp(q.x+j,0.,1.))/4.,q.y)).r:0.; vec3 A=vec3(.92,.96,1.);
    emi=A*pow(f,1.25)*1.25*line*smoothstep(0.,.12,min(min(g.x,1.-g.x),min(g.y,1.-g.y))); tear=.26;  alb*=0.;
  } else if(m<11.5){ // glass tower
    vec2 g=vec2(M.x/1.5,M.y/3.2),i=floor(g),f=fract(g); float on=h2(i+seed*77.); float w=step(.1,f.x)*step(.22,f.y); emi=(on>.72?mix(vec3(1.,.75,.42),vec3(.6,.85,1.),step(.88,on))*(.25+.9*h2(i*3.1+seed)):vec3(0.))*w; alb=vec3(.05,.07,.1)*w+.05; gloss=w*.8;
  } else if(m<12.5){ alb=mix(vec3(.34,.035,.03),vec3(.50),step(.5,fract(vP.z*.5)))*(.5+.6*vn(vP.zx*5.)); hue=.5;
  } else if(m<13.5){ float k=vn(vP.zy*vec2(9.,14.)+vP.x*7.); alb=vec3(.95,.60,.16)*(.45+.8*k); emi=vec3(1.,.60,.22)*(.05+.50*pow(k,3.))*(.35+.65*smoothstep(1.,-.4,n.y)); gloss=.3; hue=.9;
  } else if(m<14.5){ float s=.5+.5*sin(M.y*26.),t=step(.5,fract(M.x*2.5+.5*floor(M.y*4.))); alb=mix(vec3(.46,.10,.04),vec3(.55,.24,.04),t)*(.45+.7*s); emi=alb*.12;
  } else if(m<15.5){ alb=hsv(h1(r*17.+seed*3.),.35+.5*h1(r*3.),.75)*(.7+.35*sin(M.x*14.+seed*8.));
  } else if(m<16.5){ vec2 g=M/.105,i=floor(g),f=fract(g)-.5; float d=length(f); float k=floor(h1(r*5.3+seed*9.+floor(M.x/.9))*5.); vec3 c=k<1.?vec3(.95,.45,.05):k<2.?vec3(.85,.08,.10):k<3.?vec3(.95,.8,.12):k<4.?vec3(.35,.65,.1):vec3(.5,.06,.3); alb=c*(.5+.7*h2(i))*smoothstep(.52,.36,d)*(1.1-d); emi=alb*.05; hue=.45;
  } else if(m<17.5){ alb=vec3(.40,.40,.41)*(.55+.6*fbm(vP.zy*vec2(.5,1.3)+vP.x)); float j=smoothstep(.03,.0,abs(fract(vP.z/3.)-.5)*3.-.0)*.0; alb*=1.-.35*smoothstep(.55,.9,vn(vec2(vP.z*3.,vP.y*.25)));
  } else if(m<18.5){ float w=fract(M.x/2.6),in1=step(.13,w)*step(w,.87)*step(.42,uv.y)*step(uv.y,.8); alb=vec3(.6,.62,.66); vec3 c=vec3(.8,.95,1.)*1.7*(.75+.35*step(.5,vn(vec2(M.x*2.2,3.)))*step(uv.y,.62)); emi=c*in1; alb*=1.-in1; if(uv.y>.2&&uv.y<.27) emi+=vec3(.1,.4,1.)*.9; gloss=.6*(1.-in1);
  } else if(m<19.5){ alb=vec3(.26,.14,.07)*(.6+.6*vn(vec2(M.x*2.,M.y*22.)+seed)); 
  } else if(m<20.5){ emi=vec3(1.,.60,.26)*1.5; if(r>.5) emi=vec3(.80,.92,1.)*1.3; amount=0.;                                   // tunnel strip
  } else if(m<21.5){ float b=.62+.38*sin(uv.x*6.283*6.); alb=vec3(.7,.05,.04); emi=vec3(1.,.11,.045)*(.05+.85*pow(max(0.,1.-abs(uv.y-.42)*1.9),2.2))*b*(.35+.65*h1(seed*7.)); amount=max(amount,.25); hue=1.; // paper lantern
  } else if(m>22.5){ vec2 N=vec2(168.,63.),g=uv*N,i=floor(g),f=fract(g)-.5; float h=h2(i),in1=smoothstep(h*.72,h*.72+.28,uSay.x),out1=smoothstep(h*.6,h*.6+.4,uSay.y); vec2 drift=vec2(sin(h*40.+uTime*1.3),cos(h*31.+uTime*1.1))*(.10+1.6*(1.-in1)); f-=drift*.32; vec4 w=textureLod(uWord,vec2(i.x+.5,N.y-i.y-.5)/N,1.6);
    float on=w.r*in1*(1.-out1),r0=.47*sqrt(on)*(.86+.14*sin(uTime*2.+h*6.)); float d=length(f*vec2(1.,1.)); float aa=clamp(fwidth(g.x),.02,.5); float k=smoothstep(r0+aa*.6,r0-aa*.6,d)*step(.03,on); if(k<.02) discard; vec3 A=uSay.z<.5?vec3(.96,.98,1.):uSay.z<1.5?vec3(1.,.80,.50):vec3(1.,.30,.22); o=vec4(A*k*(.80+.85*w.g),1.); return;
  } else { vec4 b=texture(uPeople,vec2((floor(seed)+uv.x)/16.,1.-uv.y)); if(b.a<.5) discard; alb=b.rgb*b.rgb*1.5; float skin=smoothstep(.10,.22,b.r-b.b)*step(b.b,b.g+.02)*step(b.g,b.r); alb=mix(alb*vT.rgb,alb,skin); emi=alb*.05; tear=.30*smoothstep(8.,60.,dist);
    if(vT.w>.5){ float lm=dot(b.rgb,vec3(.3,.55,.15)),go=smoothstep(9.,24.,dist); alb=vec3(0.); emi=vec3(.86,.93,1.)*(.16+1.25*lm*lm)*go; amount=1.; tear=mix(1.05,.22,go)*(.75+.5*vn(uv*vec2(5.,9.)-uTime*vec2(0.,.8))); if(go<.02) discard; } n=normalize(vec3(-side*.75+(uv.x-.5)*1.2,.3,-.6)); }
  vec3 c=night(alb*lightAt(vP,n,vAux),hue)+emi; if(gloss>.01) c+=sheen(vP,n,vAux)*gloss*.6;
  float fog=1.-exp(-dist*dist*.000032); c=mix(c,uHaze*(.9+.5*exp(-max(vP.y,0.)*.05)),fog);
  o=vec4(ink(c,vP,n,dist,keep,amount,tear*(.6+.4*smoothstep(2.,16.,vP.y))),1.);
}`;

// ---------------------------------------------------------------- the road
export const ROAD_VS = HEAD + BEND + `
layout(location=0) in vec2 aP; out vec3 vP; out vec4 vAux; uniform float uFrom;
void main(){ vec4 aux; float z=uFrom+aP.y; vec3 q=vec3(0.,0.,z); bend(q,aux); float k=aux.x+.02; float x=abs(aP.x)<=1.?aP.x*k:sign(aP.x)*mix(k,min(aux.y+.6,aux.x+9.),(abs(aP.x)-1.)); float y=abs(aP.x)>1.?.16:0.;
  vec3 p=vec3(x,y,z); vec3 w=bend(p,aux); vP=p; vAux=aux; gl_Position=uVP*vec4(w,1.); }`;
export const ROAD_FS = HEAD + NOISE + LIGHT + DOTS + `
in vec3 vP; in vec4 vAux; out vec4 o; uniform sampler2D uRefl; uniform vec2 uRes; uniform float uSpeed;
float ln(float x,float w){return smoothstep(w,w*.6,abs(x));}
void main(){
  vec3 v=vP-uCam; float dist=length(v); vec3 rd=v/dist; float hf=vAux.x,z=vP.z,x=vP.x; bool path=vP.y>.08;
  float tex=fbm(vP.xz*vec2(3.,2.2)),fine=vn(vP.xz*22.); vec3 alb=vec3(.066,.068,.076)*(.42+.62*tex+.75*fine*vn(vP.xz*47.)); float mark=0.; vec3 mc=vec3(.95,.93,.86);
  float two=step(5.,hf);
  if(!path){
    float wear=.35+.75*smoothstep(.25,.6,fbm(vP.xz*vec2(4.,3.)+4.));
    if(two>.5){
      float tun=step(640.,z)*step(z,880.);
      mark=max(mark,ln(abs(x)-hf+.45,.07)*(1.-tun)); 
      if(tun<.5) mark=max(mark,ln(abs(x)-.16,.06)); mc=mix(mc,vec3(.95,.74,.42),step(abs(x),.4)*(1.-tun));
      float lane=hf*.5; mark=max(mark,ln(abs(x)-lane,.065)*step(fract(z/9.),.38));
      float zb=mod(z,150.)-120.; if(z<600.||z>1560.) mark=max(mark,step(abs(zb),1.7)*step(fract(x/1.+.25),.52)*step(abs(x),hf-.6));
      float az=mod(z,75.)-48.; vec2 a=vec2(abs(x)-hf*.25-.0,az); a.x=abs(x)-hf*.27; float shaft=step(abs(a.x),.08)*step(abs(a.y),1.3),head=step(abs(a.x),.36*(1.-clamp((x<0.?a.y:-a.y)-1.3,0.,1.1)/1.1))*step(1.3,(x<0.?a.y:-a.y))*step((x<0.?a.y:-a.y),2.4); if(tun<.5) mark=max(mark,max(shaft,head));
    }
    alb=mix(alb,mc*.50,mark*wear*.9); vec2 mh=vec2(x-hf*.55*sign(h1(floor(z/43.))-.5),mod(z,43.)-20.); float d=length(mh); alb*=1.-.5*ln(d-.31,.03)-.25*step(d,.29)*step(.4,fract(mh.x*14.))*step(.25,fract(mh.y*7.));
    float patchy=smoothstep(.58,.6,vn(floor(vP.xz*vec2(.45,.12))+.5)); alb*=1.-.13*patchy; float ck=abs(vn(vP.xz*vec2(1.3,.45)+3.*vn(vP.xz*2.7))-.5); alb*=1.-.6*smoothstep(.012,.0,ck)*smoothstep(.55,.7,vn(vP.xz*.09+9.)); alb*=1.-.22*exp(-pow((abs(abs(x)-hf*.5)-.85)*2.2,2.));
  } else { vec2 g=vP.xz/.45,f=fract(g); alb=vec3(.19,.18,.17)*(.55+.6*h2(floor(g)))*(.5+.5*step(.06,f.x)*step(.06,f.y))*(.7+.5*tex); if(abs(abs(x)-hf)<.32) alb=mix(vec3(.36,.035,.03),vec3(.52),step(.5,fract(z*.42)))*(.5+.5*fine); }
  float wet=vAux.w*(path?.5:1.); float pud=smoothstep(.47,.60,fbm(vP.xz*vec2(.38,.17)+31.)*.92+.10*fbm(vP.xz*2.1)+.05*wet)*wet;
  vec2 rip=vec2(vn(vP.xz*vec2(5.,2.4)+uTime*vec2(.5,-1.4)),vn(vP.xz*vec2(5.6,2.8)+19.+uTime*vec2(-.6,1.1)))-.5;
  float ring=0.; if(dist<16.&&!(z>646.&&z<872.)){ for(int k=0;k<2;k++){ vec2 rg=vP.xz*(k==0?3.1:4.3)+float(k)*5.3,ci=floor(rg),cf=fract(rg)-.5; float ph=uTime*1.5+h2(ci+3.*float(k))*7.,rt=fract(ph),id=h2(ci+floor(ph)*1.7); vec2 ofs=(vec2(h2(ci+floor(ph)),h2(ci+8.+floor(ph)))-.5)*.5; float rr=length(cf-ofs); ring+=step(.55,id)*smoothstep(.035,.0,abs(rr-rt*.24))*(1.-rt)*(1.-rt); } ring*=smoothstep(16.,5.,dist)*wet; }
  vec3 L=lightAt(vP,vec3(0.,1.,0.),vAux); vec3 c=night(alb*L*mix(1.,.38,max(pud,wet*.35)),.75);
  float gs=dist<5.?150.:75.; float grit=vn(vP.xz*gs)*vn(vP.xz*gs*.61+5.); c+=L*smoothstep(.58,.86,grit)*.05*(1.-pud)*smoothstep(22.,4.,dist);
  float cosv=max(-rd.y,.015),fr=.03+.97*pow(1.-cosv,4.6); vec2 s=gl_FragCoord.xy/uRes; float near=1./(1.+dist*.05);
  float rough=mix(.11+.05*tex,.010,pud)*near; float lod=mix(3.3,1.9,pud)*mix(.55,1.,near); vec2 wob=vec2((rip.x+ring*1.2)*mix(.010,.004,pud),(rip.y+ring)*mix(.03,.010,pud))*near;
  vec3 R=vec3(0.); float W=0.; for(int i=0;i<9;i++){ float k=(float(i)-4.)/4.; float w=exp(-k*k*2.2); vec2 q=s+wob+vec2((fine-.5)*rough*.05,k*rough); R+=min(textureLod(uRefl,clamp(q,.002,.998),lod).rgb,vec3(4.))*w; W+=w; } R/=W; R/=1.+max(R.r,max(R.g,R.b))*.38;
  c+=R*(fr*mix(.95,1.35,pud)+.022*wet)*wet*(path?.45:1.)*(.72+.5*fine*(1.-pud)+.28*pud)+ring*(L*.02+R*.22);
  float fog=1.-exp(-dist*dist*.000032); c=mix(c,uHaze*1.1,fog);
  // mist lying on the road
  float mist=smoothstep(.42,.85,fbm(vP.xz*vec2(.16,.07)+uTime*vec2(.10,.05)))*smoothstep(5.,26.,dist); c+=(uHaze*1.6+L*.012)*mist;
  o=vec4(ink(c,vP,vec3(0.,1.,0.),dist,form(vP,dist),smoothstep(30.,130.,dist)*(path?1.:.6),.2),1.);
}`;

// ---------------------------------------------------------------- vehicles
export const CAR_VS = HEAD + NOISE + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec3 aX;
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC; layout(location=7) in vec4 iD; // place+yaw, paint A+roll, paint B+burst, brake/lift/seed/ghost
out vec3 vP,vN,vL,vLN; out vec4 vC,vAux; out vec3 vX; flat out vec4 vA; flat out vec4 vB; flat out vec4 vD;
void main(){
  vec3 q=aP*6.,n=aN; float cr=cos(iB.w),sr=sin(iB.w); q.xy=vec2(q.x*cr+q.y*sr,-q.x*sr+q.y*cr); n.xy=vec2(n.x*cr+n.y*sr,-n.x*sr+n.y*cr);
  float b=iC.w; if(b>0.){ vec3 h=vec3(h2(aP.xy*431.+aP.z*97.),h2(aP.yz*377.+aP.x*53.),h2(aP.zx*511.+aP.y*31.))-.5; q+=(h*vec3(3.6,2.6,4.)+n*.9+vec3(0.,.9*b,0.))*b*b; }
  float c=cos(iA.w),s=sin(iA.w); vec3 p=vec3(q.x*c+q.z*s,q.y+iD.y,-q.x*s+q.z*c); n=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c);
  p+=iA.xyz; vec4 aux; vec3 w=bend(p,aux); vP=p; vN=n; vL=aP*6.; vLN=aN; vC=aC; vX=aX; vAux=aux; vA=iB; vB=iC; vD=iD; gl_Position=uVP*vec4(w,1.);
}`;
export const CAR_FS = HEAD + NOISE + LIGHT + DOTS + `
in vec3 vP,vN,vL,vLN; in vec4 vC,vAux; in vec3 vX; flat in vec4 vA; flat in vec4 vB; flat in vec4 vD; out vec4 o;
void main(){
  float b=vB.w; if(b>0.&&h2(floor(vL.xy*26.)+floor(vL.z*26.)*7.)<b*1.15) discard;
  vec3 n=normalize(vN+vec3(0.,1e-5,0.)),v=vP-uCam; float dist=length(v); if(dot(n,v)>0.) n=-n;
  float keep=form(vP,dist); if(uDots>.5&&keep<=.001) discard;
  vec3 alb=vC.rgb*(1.-clamp(vX.x+vX.y,0.,1.))+vA.rgb*vX.x+vB.rgb*vX.y; if(vX.x+vX.y>.5) alb*=vX.z>.05?.55:.8;
  if(vX.z<.05&&vX.y>.5){ float w1=vn(vec2(vL.x*9.+vL.y*5.,vL.y*22.-vL.z*6.)),w2=vn(vec2(vL.x*21.,vL.y*13.+4.)); n=normalize(n+vec3(w2-.5,(w1-.5)*1.1,0.)*.75); alb*=.72+.5*w1; }
  float red=step(.5,vC.r)*step(vC.g,.2)*step(vC.b,.3); float glass=step(.9,vC.b)*step(.9,vC.r); vec3 emi=vC.rgb*vC.a*mix(.45+.3*glass,.85+2.*vD.x,red); bool soul=vX.z<.05&&vD.w>.5;
  float ao=.35+.65*smoothstep(-.1,.75,vL.y)+.0;
  vec3 c=night(alb*(1.-vC.a)*lightAt(vP,n,vAux)*ao,.85)+emi+sheen(vP,n,vAux)*vX.z*.75; 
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
void main(){ float r=length(vQ); if(r>1.) discard; float k; if(vC.a<1.){ k=exp(-r*r*7.)*.55+exp(-r*r*90.)*1.8; k*=smoothstep(1.,.6,r); }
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
export const SKY_VS = HEAD + `layout(location=0) in vec2 aP; out vec2 vQ; void main(){ vQ=aP; gl_Position=vec4(aP,.99999,1.); }`;
export const SKY_FS = HEAD + NOISE + `in vec2 vQ; out vec4 o; uniform vec3 uR,uU,uF; uniform vec2 uTan; uniform vec3 uHaze; uniform float uTime; uniform float uFlash; uniform float uOpen;
void main(){ vec3 d=normalize(uF+uR*vQ.x*uTan.x+uU*vQ.y*uTan.y); float e=max(d.y,0.); vec2 q=d.xz/(e+.16); float cl=fbm(q*1.1+uTime*.012); float cl2=fbm(q*2.6-uTime*.018+cl);
  vec3 c=vec3(.0022,.0024,.003)+uHaze*(exp(-e*5.5)*1.25+smoothstep(.35,.85,cl)*.30*exp(-e*1.4)+cl2*.10*exp(-e*2.));
  vec3 M=normalize(vec3(-.42,.50,.76)); float m=dot(d,M); float disc=smoothstep(.99935,.99955,m); c+=uOpen*(disc*vec3(1.,.93,.78)*(1.1+.5*fbm(d.xy*90.))*smoothstep(.72,.4,cl2)+vec3(.35,.36,.42)*pow(max(m,0.),420.)*.35+vec3(.10,.11,.16)*pow(max(m,0.),24.)*.22);
  c+=uFlash*vec3(.30,.36,.6)*(.3+cl2)*exp(-e*.8); o=vec4(c,1.); }`;

export const FAR_VS = HEAD + NOISE + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; uniform mat4 uVP; uniform vec3 uOff; uniform float uFlip; out vec3 vL,vN,vW; flat out vec4 vB; flat out vec3 vS;
void main(){ vec3 s=vec3(iA.z,iB.x,iA.w),q=aP*s; float c=cos(iB.y),k=sin(iB.y); vec3 p=vec3(q.x*c+q.z*k,q.y,-q.x*k+q.z*c)+vec3(iA.x,0.,iA.y); p-=uOff; if(uFlip>0.) p.y=-p.y-uOff.y*2.; vL=q; vN=aN; vB=iB; vS=s; vW=p; gl_Position=uVP*vec4(p,1.); gl_Position.z=min(gl_Position.z,gl_Position.w*.9999); }`;
export const FAR_FS = HEAD + NOISE + `
in vec3 vL,vN,vW; flat in vec4 vB; flat in vec3 vS; out vec4 o; uniform vec3 uHaze; uniform float uTime; uniform float uFlip; uniform float uSee;
void main(){ float seed=vB.w; float dist=length(vW); vec2 m=abs(vN.x)>.5?vL.zy:vL.xy; vec3 c=vec3(.006,.009,.018)*(1.+vN.x*.3);
  if(vN.y<.5){ vec2 cell=vec2(1.7+1.3*h1(seed*3.),3.1),g=m/cell,i=floor(g),f=fract(g)-.5; vec2 w=fwidth(g); float aa=clamp(max(w.x,w.y),0.,1.); float on=h2(i+seed*91.); float dens=mix(.96,.80,h1(seed*7.)); vec3 lit=mix(vec3(1.,.70,.40),vec3(.80,.90,1.),step(.62,h1(seed))); vec2 bx=smoothstep(vec2(.36,.30)+max(vec2(.05),w*.7),vec2(.36,.30)-max(vec2(.05),w*.7),abs(f)); float d=bx.x*bx.y; float k=step(dens,on)*(.35+1.1*h2(i*1.7+seed)); c+=lit*k*mix(d,.40,smoothstep(.5,1.2,aa))*.5;
    float top=smoothstep(4.,1.,vS.y-vL.y); c+=vec3(1.,.70,.42)*top*step(.86,h1(seed*41.))*.35; 
    float edge=min(abs(m.x-(-.5)*(abs(vN.x)>.5?vS.z:vS.x)),abs(m.x-.5*(abs(vN.x)>.5?vS.z:vS.x))); c+=vec3(.10,.22,1.)*smoothstep(1.2,.2,edge)*step(.93,h1(seed*61.))*1.6; }
  float fog=1.-exp(-dist*.00135); vec3 hz=uHaze*(1.2*exp(-max(vW.y,0.)*.011)+.12); c=mix(c,hz,fog);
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
export const LAST_FS = HEAD + NOISE + `in vec2 vQ; out vec4 o; uniform sampler2D uT,uB; uniform vec2 uMid; uniform float uRush; uniform float uFade; uniform vec2 uRes; uniform float uHit; uniform float uSeed;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){ vec2 d=vQ-uMid; float r=length(d*vec2(uRes.x/uRes.y,1.)); float k=uRush*smoothstep(.16,.95,r)*.055; vec3 c=vec3(0.); float j=h2(gl_FragCoord.xy)*.0;
  if(k>.0012){ for(int i=0;i<7;i++){ float t=(float(i)+j)/7.; c+=texture(uT,vQ-d*k*t).rgb; } c/=7.; } else c=texture(uT,vQ).rgb;
  float ca=(.0010+.0035*uRush+.02*uHit)*r; c.r=mix(c.r,texture(uT,vQ+d*ca-d*k*.4).r,.6); c.b=mix(c.b,texture(uT,vQ-d*ca-d*k*.4).b,.6);
  c+=texture(uB,vQ).rgb*.52; c*=1.-.62*smoothstep(.38,1.10,length(d*vec2(uRes.x/uRes.y*1.25,.95))); c=aces(c*1.30); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,.95); c+=vec3(-.001,.0015,-.0005)*(1.-l); c=pow(c,vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.32); c=.0196+c*.98; float gr=h2(floor(gl_FragCoord.xy/max(1.,uRes.y/900.))+fract(uSeed)*431.)-.5; c+=gr*(.030+.035*sqrt(l))*(1.-.6*l); o=vec4(c*uFade,1.); }`;
