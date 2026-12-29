// How the built rooms are drawn: the light is already in the corners, so all that is left is the print, a shine from
// the lamps and the night air. Light enough for a phone.
import { BEND, HEAD, LIGHT, NOISE } from '../shaders';

export const ROOM_VS = HEAD + NOISE + BEND + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 aL; layout(location=7) in vec2 aT;
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC;
out vec3 vV,vP,vQ,vN,vM; out vec4 vL; out vec2 vT; out vec4 vAux; flat out vec4 vK; flat out float vS;
void main(){
  float side=iA.y; vec3 q=aP.xyz/2048.; vS=side; float w4=aP.w,sh=mod(w4,256.);
  vec3 s=q*vec3(iC.y,iC.z,1.),p=vec3(side*(iA.z-s.z),iC.x+s.y,iA.x-side*s.x); vec4 aux; vL=vec4(aL.rgb*aL.rgb*4.,aL.a); vec3 w=bend(p,aux);
  vP=p; vQ=q; vN=normalize(aN.xyz); vM=aC.rgb*aC.rgb; vT=aT/2048.; vAux=aux; vK=vec4(sh,floor(w4/256.)/15.,max(aN.w,0.)*4.,aC.a);
  vV=vec3(dot(w,gR),w.y*uMirror,dot(w,gF)); gl_Position=uVP*vec4(w,1.);
}`;

export const ROOM_FS = HEAD + NOISE + `precision highp sampler2DArray;
` + LIGHT + `
in vec3 vV,vP,vQ,vN,vM; in vec4 vL; in vec2 vT; in vec4 vAux; flat in vec4 vK; flat in float vS; out vec4 o;
uniform sampler2DArray uPrint; uniform vec4 uLamp[8]; uniform vec4 uPanel[6]; uniform float uGlass; uniform float uReach; uniform float uWet; uniform float uFog; uniform sampler2D uRefl; uniform vec2 uRes; uniform vec4 uPass; uniform vec3 uPassC; uniform float uWin[5];
/** the point of a lamp, or of the length of a tube, that lies nearest this ray */
vec3 closest(int i,vec3 o,vec3 d){ vec3 a=uLamp[i*2].xyz; float w=uLamp[i*2].w; if(w<.06) return a; float k=floor(uLamp[i*2+1].w); vec3 x=k<.5?vec3(1.,0.,0.):k<1.5?vec3(0.,1.,0.):vec3(0.,0.,1.),m=a-o; float b=dot(x,d),t=(b*dot(d,m)-dot(x,m))/max(1.-b*b,.02); return a+x*clamp(t,-w,w); }
/** a lit wall seen in something polished: its shelves, and what stands on them, blurred with distance */
vec3 panel(int i,vec3 o,vec3 r,float far){
  vec4 a=uPanel[i*3],b=uPanel[i*3+1],c=uPanel[i*3+2]; if(c.w<.05) return vec3(0.);
  if(a.w>1.5){ if(r.y<.04||o.y>a.y) return vec3(0.); float t=(a.y-o.y)/r.y,w=.022+.007*(far+t); vec2 q=o.xz+r.xz*t-a.xz; float l=length(q)+1e-3,x=length(q/b.xy),y=length(q/b.zw); x=(x-1.)/x*l/w; y=(y-1.)/y*l/w; return c.rgb*(exp(-x*x)+exp(-y*y))*min(1.,.05/w); }
  bool side=a.w>.5; float n=side?r.x:r.z,t=((side?a.x:a.z)-(side?o.x:o.z))/(abs(n)<1e-4?1e-4:n); if(t<.03) return vec3(0.);
  vec3 h=o+r*t; float m=1.; if(b.w>0.){ float k=(b.z-o.z)/(abs(r.z)<1e-4?1e-4:r.z); if(k>0.&&k<t) m=smoothstep(b.w-.03,b.w+.05,o.y+r.y*k); }
  float soft=.03+.02*(far+t); vec2 d=vec2(side?h.z-a.z:h.x-a.x,h.y-a.y),e=abs(d); if(fract(c.w)>.25){ float up=c.w<1.?e.y/b.y:max((d.y+b.y*.15)/(b.y*1.15),0.); b.x*=sqrt(max(1.-up*up,0.)); }
  m*=smoothstep(b.x+soft,b.x-soft,e.x)*smoothstep(b.y+soft,b.y-soft,e.y); if(m<.004) return vec3(0.);
  float rows=floor(c.w),s=smoothstep(rows<1.5?4.:side?.6:2.5,rows<1.5?15.:side?6.:10.,far+t); if(rows<.5) return c.rgb*m*.8; if(rows<1.5) return c.rgb*m*mix(.55+.45*sin(d.x*71.),.55,s);
  float v=(d.y/b.y*.5+.5)*rows,k=floor(v),f=fract(v),u=d.x*12.+k*3.7,n1=h2(vec2(floor(u),k+3.)),hw=mix(.38,.13,smoothstep(.48,.62,f)),there=step(f,.82)*step(.08,n1)*smoothstep(hw+.07,hw-.07,abs(fract(u)-.5)); return c.rgb*m*mix(mix(.95,.16+.5*n1,there),.62,s);
}
void main(){
  float dist=length(vV); vec3 rd=vV/dist,e=vec3(-vS*rd.z,rd.y,-vS*rd.x),n=normalize(vN); if(dot(n,e)>0.) n=-n; // as seen from inside the room's own space
  vec3 pn=vec3(-vS*n.z,n.y,-vS*n.x); float cover=1.; if(vK.w>.5){ cover=1.-smoothstep(uReach-6.,uReach,dist); if(cover<=.02) discard; cover+=(fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))-.5)*.2; } // what stands outside gathers as you come near
  if(uGlass>.5){ vec3 c=vK.y>.75&&e.z<0.?sheen(vP,pn,vAux)*.34+vec3(.004,.005,.006):vec3(.0008); /* a fridge door deep in a room does not see the street, nor does a window from inside, at night */ vec3 r=reflect(e,n); for(int i=0;i<4;i++){ vec3 l=uLamp[i*2].xyz-vQ; float h=max(dot(r,normalize(l)),0.); c+=uLamp[i*2+1].rgb*pow(h,220.)*.5; } o=vec4(c,1.); return; }
  bool wet=vK.x>63.5; if(wet&&uWet<0.) discard; /* the ground does not stand in its own mirror */ float sheet=wet?vK.x-64.:vK.x;
  vec4 t=texture(uPrint,vec3(vT,sheet)); if(sheet>12.5&&sheet<13.5&&t.a<.5) discard;
  vec3 alb=vM*t.rgb*t.rgb*1.12,L=vL.rgb; if(vK.w>.5) L+=lightAt(vP,pn,vAux)*(.25+.75*vL.a)*.9;
  if(uPass.w>.5){ vec3 l=uPass.xyz-vQ; float t=(uWin[0]-vQ.z)/(abs(l.z)<1e-3?1e-3:l.z); if(t>0.&&t<1.){ vec3 h=vQ+l*t; float d=length(l); L+=uPassC*smoothstep(uWin[1]-.03,uWin[1]+.09,h.y)*smoothstep(uWin[2]+.02,uWin[2]-.09,h.y)*smoothstep(uWin[3]-.03,uWin[3]+.15,h.x)*smoothstep(uWin[4]+.03,uWin[4]-.15,h.x)*(max(dot(n,l/d),0.)*.9+.1)/(1.+d*d*.02); } } // a street lamp going by, let in by the window
  vec3 c=alb*L; float g=vK.y;
  if(g>.06){ vec3 r=reflect(e,n); float metal=step(9.5,vK.x)*step(vK.x,10.5),fr=mix(.045+.6*pow(clamp(1.+dot(e,n),0.,1.),5.),.55,metal),lit=max(vL.r,max(vL.g,vL.b)); vec3 f=mix(vec3(1.),vM*1.7,metal),s=L*(.25+.75*smoothstep(-.5,.9,r.y))*.55; float p=mix(14.,150.,g*g);
    vec4 bar=uPanel[1]; bool hid=bar.w>0.&&uPanel[0].w<1.5&&vQ.z>bar.z;
    for(int i=0;i<4;i++){ float w=uLamp[i*2].w; vec3 l=uLamp[i*2].xyz-vQ; float near=dot(r,l),wide=w+.7*max(near,0.); if(near<-w||dot(l,l)-near*near>wide*wide) continue; /* nowhere near this ray: most are not */ l=closest(i,vQ,r)-vQ; if(hid&&vQ.z+l.z<bar.z&&vQ.y+l.y*(bar.z-vQ.z)/l.z<bar.w) continue; /* behind the counter */ float d2=dot(l,l); s+=uLamp[i*2+1].rgb*pow(max(dot(r,l/sqrt(d2)),0.),p)*(.2+p*.045)/(1.+d2*.35)*smoothstep(0.,.10,lit)*(w>.3?1.:.8); }
    if(g>.8&&metal<.5&&abs(n.y)>.6) for(int i=0;i<2;i++) s+=panel(i,vQ,r,dist)*1.6;
    c+=s*fr*f*g*1.5; if(metal>.5) c-=alb*L*.35; }
  c+=alb*vK.z*1.6;
  if(wet){ // rain on the ground: thin everywhere, deep where it has run together. The deep parts are a mirror
    vec2 wp=vec2(vP.x,mod(vP.z,512.)); // far down the road the noise loses its small change and tears along straight lines
    float low=fbm(wp*vec2(.62,.34)+3.1)+.20*(1.-smoothstep(.35,.95,vL.a)),pud=smoothstep(.485,.60,low) /* it gathers along the walls and in the drains, and thins out towards its edge */,px_=max(length(dFdx(vP.xz)),length(dFdy(vP.xz))),fine=mix(vn(wp*23.),.5,smoothstep(.25,.75,px_*23.)); vec2 rip=(vec2(vn(wp*vec2(7.,5.)),vn(wp*vec2(6.,8.)))-.5)*(1.-smoothstep(.25,.75,px_*8.)); /* it lies still, and what is finer than a dot of the screen is left out, or it would shimmer */
    float cosv=max(-rd.y,.015),fr=mix(.03,.075,pud)+.925*pow(1.-cosv,mix(4.4,3.3,pud)),near=1./(1.+dist*.05),rough=mix(.12+.05*fine,.012,pud)*near,lod=mix(3.2,.5,pud)*mix(.6,1.,near); vec2 s=gl_FragCoord.xy/uRes+rip*mix(vec2(.0024,.006),vec2(.0004,.001),pud)*near; /* hardly any: a mirror picture that is nudged by bumps in the ground wriggles when you walk */
    vec3 R=vec3(0.); float W=0.,hop=.5*exp2(lod)/float(textureSize(uRefl,0).x); /* every other look half a block to the side, or a line of light hops from block to block as you move */ for(int i=0;i<7;i++){ float k=(float(i)-3.)/3.,w=exp(-k*k*2.2); R+=min(textureLod(uRefl,clamp(s+vec2((fine-.5)*rough*.05+(i%2==0?hop:-hop),k*rough),.002,.998),lod).rgb,vec3(4.))*w; W+=w; } R/=W;
    c*=mix(1.,.58,pud); c+=R*(fr*mix(.62,.92,pud)+.018)*(.8+.35*fine*(1.-pud)); }
  float fog=1.-exp(-dist*dist*uFog); c=mix(max(c,vec3(0.)),uHaze*(.9+.5*exp(-max(vP.y,0.)*.05)),fog); o=vec4(c,cover);
}`;
