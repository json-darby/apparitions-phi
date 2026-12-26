// One whole person for the dot renderer: the street model's body and bones, with her own portraits on her head. Draws her as
// plain light and depth into a small picture, one texel a dot, and gl/draw.ts turns that into dots like any other picture.
//
//   r light 0..1   g depth 0..1 (1 near)   b nothing   a how much of the dot is her
//
// The head is one closed surface shaped by four portraits (front, a little turned, three quarters, side). Whichever portrait was
// taken from nearest to where the camera now is gives the light, so at every angle she is the woman in the pictures.
// Built by pipeline/nok_dots (steps at the top of build.py there). Not used by the app yet.
import type { Bone, Rig } from '../../night/people/move';
import type { Person } from '../../night/people/style';

export interface Shot { name: string; /** picture x and y of a place on the resting head: three factors and an offset */ u: number[]; v: number[]; /** from the head towards that camera */ d: number[]; yaw: number }
export interface FigureHead { nv: number; ni: number; bones: Bone[]; person: Person; head: number[]; tall: number; cams: Shot[]; cen: number[] }
/** where the camera is (metres, z up), which way it looks (0 looks along +y), and the window: how far up the picture's middle is, and half its height, both a metre away */
export interface Eye { x: number; y: number; z: number; yaw: number; mid: number; half: number; side?: number }
export interface Pose { bones: Float32Array; x: number; y: number; z: number; yaw: number; /** 0..1 */ smile: number; shut: number; /** the ends of the apron's bow: across and back, metres at their tips */ tail: [number, number]; /** the apron's hem: across and forward */ hem: [number, number]; /** which way the chest is turned against the hips, for the folds of the shirt */ twist: number; /** the middle of depth, metres from the camera */ far: number }

const VS = `#version 300 es
precision highp float; precision highp sampler2D;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec2 aK; layout(location=4) in vec4 aB; layout(location=5) in vec4 aW;
uniform sampler2D uBones; uniform vec4 uAt,uCam,uWin; uniform vec2 uTail,uHem; uniform float uFar; uniform int uPass;
out vec3 vN,vR,vQ,vV; out vec2 vU; flat out int vK; out float vA,vD;
vec4 b(int i,int r){ return texelFetch(uBones,ivec2(i*3+r,0),0); }
void main(){
  vec4 x=vec4(0.),y=x,z=x; for(int i=0;i<4;i++){ int j=int(aB[i]*255.+.5); x+=b(j,0)*aW[i]; y+=b(j,1)*aW[i]; z+=b(j,2)*aW[i]; }
  vec3 p=vec3(dot(x,vec4(aP,1.)),dot(y,vec4(aP,1.)),dot(z,vec4(aP,1.))),n=vec3(dot(x.xyz,aN),dot(y.xyz,aN),dot(z.xyz,aN)); int k=int(aK.x+.5);
  if(k==7){ float l=aU.y*aU.y*.6+aU.y*.4; p+=vec3(uTail,0.)*l; p.z+=dot(uTail,uTail)*l*2.; }
  if(k==5){ float l=smoothstep(.98,.54,aP.z); p.xy+=uHem*l; }
  float c=cos(uAt.w),s=sin(uAt.w); vec3 w=vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z)+uAt.xyz; n=vec3(n.x*c-n.y*s,n.x*s+n.y*c,n.z);
  vec3 d=w-uCam.xyz; float cy=cos(uCam.w),sy=sin(uCam.w); vec3 e=vec3(d.x*cy+d.y*sy,d.z,-d.x*sy+d.y*cy); /* right, up, away */
  vN=vec3(n.x*cy+n.y*sy,n.z,n.x*sy-n.y*cy); vV=vec3(-e.xy,e.z); vR=aP; vQ=aN; vU=aU; vK=k; vA=aK.y; vD=e.z-uFar;
  float under=uPass==3?max(.045,max(.22*smoothstep(.05,.45,-aN.y),.11*smoothstep(.50,.80,aN.x*sign(aP.x))*smoothstep(.75,.45,aN.y)))*smoothstep(.55,.60,aP.z)*smoothstep(1.09,1.05,aP.z):0.; /* where the apron is what shows, the front and the outside of her legs stay behind it, however high a knee comes */
  gl_Position=vec4((e.x-uWin.x*e.z)/uWin.z,(e.y-uWin.y*e.z)/uWin.w,((e.z+under)*.1-1.)*e.z,e.z); int turn=k==5?1:(k==8||k==2)?2:0; if(turn!=min(uPass,2)) gl_Position=vec4(2.,2.,2.,1.); // depth in even steps, 0 to 20 m
}`;

const FS = `#version 300 es
precision highp float; precision highp sampler2DArray; precision highp int;
in vec3 vN,vR,vQ,vV; in vec2 vU; flat in int vK; in float vA,vD; out vec4 o;
uniform sampler2DArray uPics; uniform vec4 uPU[4],uPV[4]; uniform vec3 uPD[4]; uniform vec4 uSee; uniform vec3 uCen,uKey; uniform float uSmile,uShut,uTwist; uniform vec2 uFlip; uniform float uTurn;
float h1(vec2 p){ uvec2 q=uvec2(ivec2(p)+4096); uint x=q.x*1597334677u^q.y*3812015801u; x=(x^(x>>15))*2246822519u; x^=x>>13; return float(x>>8)/16777215.; }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float pic(int i,vec3 p,vec2 o){ vec2 q=o+vec2(dot(uPU[i].xyz,p)+uPU[i].w,dot(uPV[i].xyz,p)+uPV[i].w); return texture(uPics,vec3(q/vec2(1024.,1536.),float(i))).r; }
/** the front picture, with a smile and a blink moved in by where each point of the face goes */
float face(vec3 p,vec2 o){ vec2 q=(o+vec2(dot(uPU[0].xyz,p)+uPU[0].w,dot(uPV[0].xyz,p)+uPV[0].w))/vec2(1024.,1536.); vec2 f=(texture(uPics,vec3(q,6.)).rg-.50196)*vec2(80./1024.,80./1536.);
  float a=texture(uPics,vec3(q-f*uSmile,0.)).r,b=texture(uPics,vec3(q+f*(1.-uSmile),4.)).r,l=mix(a,b,uSmile); float e=texture(uPics,vec3(q,6.)).b; return mix(l,texture(uPics,vec3(q,5.)).r,e*uShut); }
/** the folds of worn cotton: a height, metres, from where it is on her at rest */
float folds(vec3 p,float back){
  float s=p.x*14.,t=p.z*9.; float a=vn(vec2(s*.55+t*.9,t*.35-s*.18+3.)),b=vn(vec2(s*.9-t*1.15+uTwist*1.2,t*.5+s*.12+11.)),c=vn(vec2(p.x*46.,p.z*9.+7.));
  float waist=exp(-pow((p.z-1.0)/.055,2.)),drape=smoothstep(1.33,1.12,p.z),sleeve=smoothstep(.17,.21,abs(p.x)); return (.0070*(a-.5)+.0095*(b-.5))*(.40+.60*drape)*(1.-.35*sleeve)+.0060*(c-.5)*waist; }
/** trousers: long soft folds down the leg, breaking over the knee and the foot */
float pleats(vec3 p){ float x=p.x*11.+p.y*8.; return .010*(vn(vec2(x,p.z*2.2+1.))-.5)+.006*(vn(vec2(x*1.7+p.z*6.,p.z*7.+5.))-.5)*(exp(-pow((p.z-.46)/.10,2.))+1.2*exp(-pow((p.z-.10)/.07,2.))+.25); }
void main(){
  vec3 N=normalize(vN),V=normalize(vV); bool shell=vK==5||vK==6||vK==7||vK==2||vK==8; float nv=dot(N,V); if(nv<0.){ if(vK==5||vK==6||vK==7) N=-N; else N=normalize(N-V*nv*1.02); }
  float l=0.;
  vec3 K=normalize(uKey),R=normalize(vec3(.85,.35,-.55)); float nl=dot(N,K),dif=clamp((nl+.30)/1.30,0.,1.); dif=mix(dif,dif*dif*(3.-2.*dif),.35); float ao=mix(.55,1.,vA),fr=1.-max(dot(N,V),.30),rim=pow(fr/.7,2.5)*smoothstep(.05,.75,dot(N,R))*.7;
  bool head=vK==1; float neck=vK==0?smoothstep(1.300,1.345,vR.z):0.;
  if(head||neck>0.){
    float sum=0.,x=0.; vec3 Q=normalize(vQ),M=vec3(1.); if(vR.x<0.&&abs(uTurn)>1.75) M.x=-1.; /* her other side, seen from behind: the same picture, the other way round */ // from one portrait to the next: what they share moves across instead of showing twice
    int pr=uSee.w>0.?2:uSee.z>0.?1:0; float tb=pr==2?uSee.w:pr==1?uSee.z:uSee.y; vec2 oa=vec2(0.),ob=oa; if(head&&vR.y<.03&&M.x>0.&&tb<1.){ vec4 e=(texture(uPics,vec3(vU.y/6.2831853+.5,vU.x/3.14159265,float(7+pr)))-.50196)*96.; oa=e.xy*tb; ob=e.zw*(1.-tb); }
    for(int i=0;i<4;i++){ vec3 m=i==3?M:vec3(1.); float w=(uSee[i]+.004)*smoothstep(-.02,.30,dot(Q*m,uPD[i])); vec2 of=i==pr?oa:i==pr+1?ob:vec2(0.); float v=i==0?face(vR,of):pic(i,vR*m,of); x+=w*v; sum+=w; }
    float have=smoothstep(.002,.06,sum); if(head){ float f=dot(Q*M,uPD[3]); have*=mix(1.,smoothstep(.18,.50,dot(Q,uSee.x*uPD[0]+uSee.y*uPD[1]+uSee.z*uPD[2]+uSee.w*uPD[3]*M)),smoothstep(-.30,-.65,Q.z)*smoothstep(1.45,1.42,vR.z)); float behind=max(smoothstep(-.030,.012,vR.y),smoothstep(1.50,1.54,vR.z)*smoothstep(-.11,-.05,vR.y))*step(0.,vR.x*M.x+.03); have=mix(have,min(have,smoothstep(.10,.80,f)),behind*smoothstep(1.15,1.75,abs(uTurn))); }
    x/=max(sum,1e-5);
    // where no picture reaches: the back of her hair, falling from the crown
    vec3 d=normalize(vR-uCen),C=normalize(vec3(.05,.42,.90)),A=normalize(cross(C,vec3(0.,1.,0.))),B=cross(C,A); float az=atan(dot(d,B),dot(d,A)),po=acos(clamp(dot(d,C),-1.,1.)); float wv=az+.05*sin(po*3.+az*2.);
    float s1=vn(vec2(wv*17.,po*1.3)),s2=vn(vec2(wv*47.+3.,po*2.1)),s3=vn(vec2(wv*120.+9.,po*3.)),st=.42*s1+.34*s2+.24*s3; vec3 T=normalize(cross(cross(d,C),d)+1e-5); 
    float c=cos(uFlip.x),s=sin(uFlip.x); vec3 Te=vec3(T.x*c-T.y*s,T.x*s+T.y*c,T.z); Te=normalize(vec3(Te.x,Te.z,-Te.y)); vec3 H=normalize(K+V); float th=dot(Te+N*(st-.5)*.30,H),sh=pow(max(0.,1.-th*th),26.)*smoothstep(-.1,.6,nl);
    float hair=(.055+.085*dif)*(.45+1.1*st)+.20*sh*(.25+1.5*st*st)+.10*rim; hair*=mix(1.,.55,smoothstep(1.41,1.36,vR.z));
    if(head){ float skin=smoothstep(-.035,-.060,vR.y)*smoothstep(1.475,1.445,vR.z); l=mix(mix(hair,mix(.46,.17,smoothstep(0.,-.4,Q.z))*(.16+.84*dif),skin),x,have); } else l=x;
    if(neck>0.) { have*=smoothstep(-.030,-.060,vR.y)*smoothstep(.066,.050,abs(vR.x));  float f=.52*(.20+.80*dif)*ao*mix(1.,.62,smoothstep(1.31,1.36,vR.z)); l=mix(f,mix(f,l,have),neck); }
  }
  else if(vK==0){ l=.60*(.24+.76*dif)*ao+.14*rim+.05*pow(max(dot(N,normalize(K+V)),0.),18.); }
  else if(vK==2){ // the shirt: worn navy cotton, a light seam shade at the collar and hem, folds that move with her
    float e=.004; vec3 p=vR; float h0=folds(p,0.),hx=folds(p+vec3(e,0,0),0.),hz=folds(p+vec3(0,0,e),0.); vec2 g=vec2(hx-h0,hz-h0)/e; vec3 side=normalize(cross(vec3(0,1,0),N)+1e-4); side*=vQ.y>0.?-1.:1.; N=normalize(N-side*g.x*1.1-vec3(0,1,0)*g.y*1.1);
    nl=dot(N,K); dif=clamp((nl+.12)/1.12,0.,1.); l=.33*(.24+.76*dif)*ao*(1.+12.*h0)+.16*rim; }
  else if(vK==8){ float e=.005; vec3 p=vR; float h0=pleats(p); vec2 g=vec2(pleats(p+vec3(e,0,0))-h0,pleats(p+vec3(0,0,e))-h0)/e; vec3 side=normalize(cross(vec3(0,1,0),N)+1e-4)*(vQ.y>0.?-1.:1.); N=normalize(N-side*g.x*1.2-vec3(0,1,0)*g.y*1.2); nl=dot(N,K); dif=clamp((nl+.12)/1.12,0.,1.); l=.215*(.26+.74*dif)*ao+.14*rim+.015; }
  else if(vK==3){ l=.34*(.2+.8*dif)+.06*rim; }
  else if(vK==5||vK==6||vK==7){ float w; if(vK==5){ float q=abs(fract(vU.x/.021)-.5)*2.; w=smoothstep(.70,.86,q); float hem=smoothstep(.006,.003,abs(vU.y-1.232)); w=max(w,hem*.5); } else w=smoothstep(.34,.18,abs(vU.x))*.9; l=mix(.33,.68,w)*(.26+.74*dif)*mix(.8,1.,vA)+.10*rim; }
  if(vK==2||vK==8||vK==5) l=mix(l,.08,smoothstep(-.03,-.20,nv)); /* the inside of her clothes, at a hem: shadow */ if(head) l=mix(l,.07,smoothstep(-.02,-.15,nv)); /* up under the jaw, into the open neck of the head: shadow */ float z=clamp(.5-vD/1.6,0.,1.)*255.; o=vec4(clamp(l,0.,1.),floor(z)/255.,fract(z),1.);
}`;

const TRI = `#version 300 es
in vec2 a; out vec2 v; void main(){ v=a*.5+.5; gl_Position=vec4(a,0.,1.); }`;
/** many texels to one dot, weighed so that no dark from outside her gets into an edge */
const DOWN = `#version 300 es
precision highp float; in vec2 v; uniform sampler2D uT; uniform vec2 uBig,uSmall; out vec4 o;
uniform vec2 uM; uniform float uFade; float dp(vec2 q,float none){ vec4 t=texture(uT,q); return t.a<.5?none:(t.g+t.b/255.)*1.6; }
void main(){ vec2 r=uBig/uSmall; vec4 s=vec4(0.); float n=0.; for(int y=-4;y<=4;y++) for(int x=-4;x<=4;x++){ vec2 q=vec2(x,y)/4.; float w=exp(-1.9*dot(q,q)); vec4 t=texture(uT,v+q*r*.95/uBig); s+=vec4(t.rgb*t.a,t.a)*w; n+=w; } float a=s.a/n; vec3 c=s.rgb/max(s.a,1e-4); vec4 me=texelFetch(uT,ivec2(v*uBig),0); if(me.a>.5){ float z=(me.g+me.b/255.)*1.6,k=0.; for(int i=0;i<24;i++){ float g=float(i)*2.39996,q=sqrt((float(i)+.5)/24.)*.085; vec2 d=vec2(cos(g),sin(g))*q*uM; float up=dp(v+d,-9.)-z; k+=smoothstep(.006,.035,up)*(1.-smoothstep(.10,.22,up)); } c.r*=1.-.62*min(1.,k/24.*1.9); } c.r=min(1.,.045+1.44*c.r/(1.+.42*c.r*c.r)); c.r*=mix(.35,1.,smoothstep(.30,1.,a)); float f=1.-uFade*smoothstep(.20,.015,v.y); o=vec4(c.r*f,c.g,0.,a*mix(1.,smoothstep(0.,.25,f),uFade)); }`;

export class Figure {
  head!: FigureHead; n = 0; private gl: WebGL2RenderingContext; private vao!: WebGLVertexArrayObject; private p: WebGLProgram; private q: WebGLProgram; private bones: WebGLTexture; private pics!: WebGLTexture; private u: Record<string, WebGLUniformLocation | null> = {};
  private big: { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number } | null = null; small: { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number } | null = null; private tri: WebGLVertexArrayObject;
  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl; const make = (v: string, f: string) => { const p = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error('figure: ' + gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('figure: ' + gl.getProgramInfoLog(p)); return p; };
    this.p = make(VS, FS); this.q = make(TRI, DOWN); const n = gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS) as number; for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(this.p, i)!.name.replace('[0]', ''); this.u[a] = gl.getUniformLocation(this.p, a); }
    this.bones = gl.createTexture()!; this.tri = gl.createVertexArray()!; gl.bindVertexArray(this.tri); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(this.q, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  }
  /** `pics`: neutral, turn, three quarters, side, smile, closed, then the map of where a smile moves each point (r, g) and where the lids are (b) */
  load(raw: ArrayBuffer, pics: TexImageSource[]) {
    const gl = this.gl, l = new Uint32Array(raw, 0, 1)[0], h = (this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, l)))), at = 4 + l; this.n = h.ni; this.verts = new Float32Array(raw, at, h.nv * 12); this.raw = new Uint8Array(raw, at, h.nv * 48);
    this.vao = gl.createVertexArray()!; gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, this.raw, gl.STATIC_DRAW); ([[0, 3, gl.FLOAT, 0], [1, 3, gl.FLOAT, 12], [2, 2, gl.FLOAT, 24], [3, 2, gl.FLOAT, 32], [4, 4, gl.UNSIGNED_BYTE, 40], [5, 4, gl.UNSIGNED_BYTE, 44]] as const).forEach(([i, n, t, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, t !== gl.FLOAT, 48, o); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(raw, at + h.nv * 48, h.ni), gl.STATIC_DRAW); gl.bindVertexArray(null);
    this.pics = gl.createTexture()!; gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pics); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 5, gl.RGBA8, 1024, 1536, pics.length); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); pics.forEach((p, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 1024, 1536, 1, gl.RGBA, gl.UNSIGNED_BYTE, p)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE); gl.activeTexture(gl.TEXTURE0);
  }
  private verts!: Float32Array; private raw!: Uint8Array;
  /** her dressed body as rows of x y z, four bones, four shares, for girth() in move.ts */
  flat() { const n = this.head.nv, o = new Float32Array(n * 11); let m = 0; for (let i = 0; i < n; i++) { const k = this.verts[i * 12 + 8]; if (k === 1 || (k > 3 && k !== 8)) continue; for (let a = 0; a < 3; a++) o[m * 11 + a] = this.verts[i * 12 + a]; for (let a = 0; a < 4; a++) { o[m * 11 + 3 + a] = this.raw[i * 48 + 40 + a]; o[m * 11 + 7 + a] = this.raw[i * 48 + 44 + a] / 255; } m++; } return o.subarray(0, m * 11); }
  private target(w: number, h: number, depth: boolean) { const gl = this.gl, tex = gl.createTexture()!, fb = gl.createFramebuffer()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, depth ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, depth ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); if (depth) { const r = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, r); } return { fb, tex, w, h }; }
  /** her, now, as a picture of nx by ny dots; `fine` big texels to a dot each way */
  draw(P: Pose, e: Eye, nx: number, ny: number, bw: number, bh: number, rig: Rig, shape = bw / bh, fade = 0) {
    const gl = this.gl, u = this.u, H = this.head; if (!this.big || this.big.w !== bw || this.big.h !== bh) this.big = this.target(bw, bh, true); if (!this.small || this.small.w !== nx || this.small.h !== ny) this.small = this.target(nx, ny, false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.big.fb); gl.viewport(0, 0, bw, bh); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.clearColor(0, 0.5, 0, 0); gl.clearDepth(1); gl.clearStencil(0); gl.stencilMask(255); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); gl.useProgram(this.p);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.bones); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, rig.n * 3, 1, 0, gl.RGBA, gl.FLOAT, P.bones); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.uniform1i(u.uBones, 4); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pics); gl.uniform1i(u.uPics, 5);
    gl.uniform4f(u.uAt, P.x, P.y, P.z, P.yaw); gl.uniform4f(u.uCam, e.x, e.y, e.z, e.yaw); gl.uniform4f(u.uWin, e.side ?? 0, e.mid, e.half * shape, e.half); gl.uniform2f(u.uTail, ...P.tail); gl.uniform2f(u.uHem, ...P.hem); gl.uniform1f(u.uFar, P.far); gl.uniform1f(u.uSmile, P.smile); gl.uniform1f(u.uShut, P.shut); gl.uniform1f(u.uTwist, P.twist); gl.uniform3f(u.uKey, -0.66, 0.55, 0.51);
    gl.uniform3f(u.uCen, H.cen[0], H.cen[1], H.cen[2]); H.cams.forEach((c, i) => { gl.uniform4f(gl.getUniformLocation(this.p, `uPU[${i}]`), c.u[0], c.u[1], c.u[2], c.u[3]); gl.uniform4f(gl.getUniformLocation(this.p, `uPV[${i}]`), c.v[0], c.v[1], c.v[2], c.v[3]); gl.uniform3f(gl.getUniformLocation(this.p, `uPD[${i}]`), c.d[0], c.d[1], c.d[2]); });
    const s = this.seen(P, e, rig); gl.uniform4f(u.uSee, s[0], s[1], s[2], s[3]); gl.uniform2f(u.uFlip, s[5], 0); gl.uniform1f(u.uTurn, s[4]);
    gl.bindVertexArray(this.vao); // first all but the clothes under the apron, then the apron, marking where it shows; then those clothes, plainly where it does not and held behind it where it does
    gl.enable(gl.STENCIL_TEST); for (const i of [0, 1, 2, 3]) { gl.uniform1i(u.uPass, i); gl.stencilFunc(i === 2 ? gl.NOTEQUAL : i === 3 ? gl.EQUAL : gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, i === 1 ? gl.REPLACE : gl.KEEP); gl.drawElements(gl.TRIANGLES, this.n, gl.UNSIGNED_INT, 0); } gl.disable(gl.STENCIL_TEST); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.small.fb); gl.viewport(0, 0, nx, ny); gl.useProgram(this.q); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.big.tex); gl.uniform1i(gl.getUniformLocation(this.q, 'uT'), 0); gl.uniform2f(gl.getUniformLocation(this.q, 'uBig'), bw, bh); gl.uniform2f(gl.getUniformLocation(this.q, 'uSmall'), nx, ny); gl.uniform1f(gl.getUniformLocation(this.q, 'uFade'), fade); gl.uniform2f(gl.getUniformLocation(this.q, 'uM'), 0.5 / (P.far * e.half * shape), 0.5 / (P.far * e.half)); gl.bindVertexArray(this.tri); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return this.small.tex;
  }
  /** how much each portrait has to say from here; then the angle of the camera round her head (0 in front, + her left), and the head's turn from the camera's axes */
  seen(P: Pose, e: Eye, rig: Rig): number[] {
    const h = rig.names.indexOf('head') * 12, b = P.bones, H = this.head.cen, at = [0, 1, 2].map((r) => b[h + r * 4] * H[0] + b[h + r * 4 + 1] * H[1] + b[h + r * 4 + 2] * H[2] + b[h + r * 4 + 3]), c = Math.cos(P.yaw), s = Math.sin(P.yaw), dx = e.x - (P.x + at[0] * c - at[1] * s), dy = e.y - (P.y + at[0] * s + at[1] * c), mx = dx * c + dy * s, my = -dx * s + dy * c, dz = e.z - P.z - at[2];
    const lx = b[h] * mx + b[h + 4] * my + b[h + 8] * dz, ly = b[h + 1] * mx + b[h + 5] * my + b[h + 9] * dz, a = Math.atan2(lx, -ly), Y = this.head.cams.map((q) => q.yaw), w = [0, 0, 0, 0], k = Math.max(0, a); if (k >= Y[3] || a < -1.6) w[3] = 1; else if (k <= Y[0]) w[0] = 1; else for (let i = 0; i < 3; i++) if (k >= Y[i] && k < Y[i + 1]) { let t = (k - Y[i]) / (Y[i + 1] - Y[i]); t = t * t * (3 - 2 * t); w[i] = 1 - t; w[i + 1] = t; }
    return [...w, a, P.yaw + Math.atan2(b[h + 4], b[h]) - e.yaw];
  }
}
