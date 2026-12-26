// Your own scooter, hands and knees, drawn in camera space.
import { DOTS, HEAD, LIGHT, NOISE } from './shaders';

export const BIKE_VS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec3 aX;
uniform mat4 uProj; uniform mat4 uBikeM; uniform float uTurn; uniform vec3 uEye; uniform float uLap; uniform float uGas; uniform float uBrake; out vec3 vL,vN,vLN,vV; out vec4 vC; out vec3 vX;
void main(){ vec3 q=aP*6.,n=aN;
  if(uLap<.5&&q.y<1.2){ // lever (uBrake) and throttle hand (uGas), both 0 at rest
    vec3 g=vec3(.27,1.0565,.370),f=vec3(.4692,0.,.8831); float sx=sign(q.x); vec3 r=vec3(abs(q.x),q.yz)-g; r-=f*uBrake*aX.y*.017;
    if(sx>0.&&aX.x>.3){ float k=dot(r,f),w=smoothstep(-.19,-.03,k)*(1.-.65*aX.y),a=-uGas*.34*w,c=cos(a),s=sin(a),h=r.y; r+=f*(k*c-h*s-k); r.y=k*s+h*c; float nk=dot(n,f),nh=n.y; n+=f*(nk*c-nh*s-nk); n.y=nk*s+nh*c; r.y-=uGas*.010*smoothstep(-.30,-.10,k)*(1.-smoothstep(-.10,-.02,k)); }
    r+=g; q=vec3(r.x*sx,r.yz); }
  vec3 pv=vec3(0.,1.,.42); float c=cos(uTurn),s=sin(uTurn); vec3 d=q-pv; float grip=uLap>.5?0.:smoothstep(-.30,.22,q.z); vec3 t=vec3(d.x*c+d.z*s,d.y,-d.x*s+d.z*c); q=mix(q,pv+t,grip); n=normalize(mix(n,vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c),grip));
  vec4 p=uBikeM*vec4(q-uEye,1.); vL=aP*6.; vLN=aN; vN=mat3(uBikeM)*n; vV=p.xyz; vC=aC; vX=aX; gl_Position=uProj*p; }`;
export const BIKE_FS = HEAD + NOISE + LIGHT + DOTS + `
in vec3 vL,vN,vLN,vV; in vec4 vC; in vec3 vX; out vec4 o; uniform vec4 uAuxHere; uniform sampler2D uRear,uSoft; uniform vec4 uLens; uniform vec3 uTilt; uniform sampler2D uPanel; uniform vec2 uRes; uniform float uLap;
/** the street that lies behind, by direction: outward from straight back, and up. A mirror turns left and right over, and so does this */
vec3 back(vec2 t,float side,float soft){ float c=cos(uTilt.x),s=sin(uTilt.x); vec2 q=vec2(-side*t.x,t.y); q=vec2(q.x*c+q.y*s,-q.x*s+q.y*c); return min(textureLod(uRear,clamp(.5+.5*q*uLens.zw,.002,.998),soft).rgb,vec3(6.)); }
/** what the paint and the glass of the dials show: the lights that really are in that direction, ahead or behind, soft because the paint is */
vec3 gleam(vec3 v,vec3 n){ vec3 r=reflect(v,n); float fr=.05+.95*pow(clamp(1.-dot(-v,n),0.,1.),4.); vec3 c=vec3(0.);
  if(r.z>.05){ vec2 q=.5+.5*r.xy*uLens.xy/r.z; vec2 e=smoothstep(vec2(-.02),vec2(.10),q)*smoothstep(vec2(1.02),vec2(.90),q); c=texture(uSoft,clamp(q,0.,1.)).rgb*e.x*e.y; }
  else if(r.z<-.05){ vec2 q=.5+.5*vec2(-r.x,r.y)*uLens.zw/-r.z; vec2 e=smoothstep(vec2(-.02),vec2(.10),q)*smoothstep(vec2(1.02),vec2(.90),q); c=textureLod(uRear,clamp(q,0.,1.),2.5).rgb*e.x*e.y; } return min(c,vec3(4.))*fr; }
vec3 plate(vec3 q,vec3 at,float tilt,vec2 hs){ float c=cos(tilt),k=sin(tilt); q-=at; return vec3(q.x/hs.x,(q.y*k+q.z*c)/hs.y,q.y*c-q.z*k); }
/** lacquer: the lights ahead or behind where it faces them, and where it faces up between the buildings, the glow of the signs on both sides of you */
vec3 lacquer(vec3 v,vec3 n){ vec3 r=reflect(v,n); float fr=.10+.90*pow(clamp(1.-dot(-v,n),0.,1.),4.); float sx=.5+.46*clamp(r.x*1.3,-1.,1.),up=smoothstep(-.15,.45,r.y); vec2 a=vec2(sx,.60+.22*up),b=vec2(1.-sx,.60+.22*up);
  vec3 f=texture(uSoft,a).rgb*.5+texture(uSoft,a+vec2(.05,-.06)).rgb*.25+texture(uSoft,a+vec2(-.05,.07)).rgb*.25,k=textureLod(uRear,b,4.).rgb; vec3 g=mix(k,f,smoothstep(-.5,.5,r.z))*(.25+.75*up); return gleam(v,n)*1.6+min(g,vec3(2.5))*fr*(1.-smoothstep(.75,1.,abs(r.z))); }
void main(){
  vec3 n=normalize(vN+vec3(0.,1e-5,0.)); if(dot(n,vV)>0.) n=-n; vec3 p=uCam+vV,c,alb=vC.rgb; float ax=abs(vL.x); vec3 vv=normalize(vV); vec3 La=lightAt(p,n,uAuxHere);
  vec3 da=plate(vL,vec3(0.,1.083,.465),.62,vec2(.084,.046)),ph=plate(vL,vec3(0.,1.165,.545),.95,vec2(.076,.039)); vec2 mq=vec2((ax-.372)/.108,(vL.y-1.30)/.066);
  if(uLap<.5&&vLN.z<-.5&&length(mq)<.94&&vL.y>1.2){ // the mirror: the street you have left, stretched by the curve of the glass
    float e=length(mq),side=sign(vL.x); vec2 t=tan(vec2(.15+mq.x*.27*(1.+.30*e*e),-.015+mq.y*.165*(1.+.30*e*e))); c=back(t,side,.0)*.66*vec3(.90,.97,1.04); float edge=smoothstep(.70,.94,e); c=mix(c,back(t*1.04,side,1.5)*.5,edge*.6); /* the glass is a little hollow at its rim */
    float sl=smoothstep(.45,1.,-mq.x*.75-mq.y*.65); c=mix(c,vec3(.018,.019,.021)*(1.+La*3.),sl*.92); /* your own sleeve, in the near corner */ c*=smoothstep(.95,.90,e); c+=gleam(vv,n)*.10; }
  else if(uLap<.5&&abs(da.x)<1.&&abs(da.y)<1.&&abs(da.z)<.016){ vec2 u=da.xy*.5+.5; c=texture(uPanel,vec2(u.x,.5+(1.-u.y)*.5)).rgb; c=c*c*.85+vec3(.0035)+sheen(p,n,uAuxHere)*.25+gleam(vv,n)*.9; }
  else if(uLap<.5&&abs(ph.x)<1.&&abs(ph.y)<1.&&ph.z>.001&&ph.z<.012){ vec2 u=ph.xy*.5+.5; c=texture(uPanel,vec2(u.x,(1.-u.y)*.5)).rgb; c=c*c*1.15+vec3(.003)+sheen(p,n,uAuxHere)*.18+gleam(vv,n)*.7; }
  else { float cloth=vX.x; float gl=vX.z;
    if(cloth>.3&&cloth<.6){ float w=vn(vec2(ax*520.+vL.y*260.,vL.z*420.)); alb*=.86+.26*w; float seam=smoothstep(.0025,.0,abs(vL.y-1.0-.18*(ax-.42)+.10*vL.z))*step(vL.z,.18)*(1.-uLap); alb*=1.-.6*seam; }       // jersey
    else if(cloth>.6&&cloth<.9){ float tw=.5+.5*sin((vL.z+vL.x*.6)*1700.); alb*=.70+.45*vn(vL.xz*vec2(190.,240.))+.25*tw; alb+=vec3(.012,.016,.026)*smoothstep(.45,.8,vn(vL.xz*vec2(16.,9.)+4.)); float sd=abs(ax-(.250+.20*(vL.z-.02)))+step(.10,vL.z)*9.+step(vL.y,.84)*9.; alb*=1.-.5*smoothstep(.0030,.0008,sd); alb+=vec3(.050,.034,.018)*smoothstep(.0012,.0004,abs(sd-.0045))*step(.35,fract(vL.z*170.)); }  // denim, worn at the knee
    else if(cloth>=.9){ alb*=.85+.3*vn(vL.xz*230.); gl=.30; } else { alb*=.75; gl*=1.9; }
    vec3 lit=alb*La*1.15; float ao=uLap>.5?.35+.65*smoothstep(.45,.95,vL.y):.55+.45*smoothstep(.93,1.06,vL.y); c=(lit+(sheen(p,n,uAuxHere)*.30+gleam(vv,n)*(cloth<.3?.8:.15))*gl)*ao; if(cloth<.3&&uLap<.5){ vec3 fl=normalize(n+vec3(vn(vL.xz*34.)-.5,0.,vn(vL.zx*31.+7.)-.5)*.05); c+=lacquer(vv,fl)*(1.2+1.6*smoothstep(.2,.9,vX.z))*(.45+.55*ao); }
    float fz=pow(clamp(1.-dot(-vv,n),0.,1.),3.); c+=fz*La*(cloth>.3&&cloth<.9?.055:.02)*ao; // cloth catches light at its edge
    // the glow of the dials on your gloves
    vec3 g=vL-vec3(0.,1.12,.50); c+=alb*vec3(1.,.82,.62)*.0045/(dot(g,g)+.012); }
  o=vec4(c,1.);
}`;
