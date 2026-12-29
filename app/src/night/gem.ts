// The lotus at the door: a bud cut like a stone, in the colour of the building it hangs before. Where one hangs, you can go in.
import { BEND, HEAD, NOISE } from './shaders';
import type { Street } from './world';

export interface Gem { on: Street; x: number; y: number; z: number; size: number; spin: number; c: [number, number, number]; /** 0..1: you are near enough, and it knows */ near: number }
type V = [number, number, number];
/** place 3, facing 3, how far up it is 1: every facet flat */
export function lotus(): Float32Array {
  const out: number[] = [], tri = (a: V, b: V, c: V, u: V) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let n: V = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1; n = n.map((q) => q / l) as V; if (n[0] * a[0] + n[2] * a[2] + n[1] * 0.2 < 0) n = n.map((q) => -q) as V; [a, b, c].forEach((p, i) => out.push(...p, ...n, u[i])); };
  /** a petal: a ridge up its middle, folded back on both sides. ring: [how far out, how high, half its width, how far the sides fall back] */
  const petal = (turn: number, ring: [number, number, number, number][]) => { const at = (q: [number, number, number, number], s: number): V => { const r = q[0] - (s ? q[3] : 0), x = s * q[2]; return [Math.sin(turn) * r + Math.cos(turn) * x, q[1], Math.cos(turn) * r - Math.sin(turn) * x]; }, up = (q: [number, number, number, number]) => Math.min(1, Math.max(0, (q[1] + 0.5) / 1.1)); for (let k = 1; k < ring.length; k++) { const p = ring[k - 1], q = ring[k]; for (const s of [-1, 1]) { tri(at(p, 0), at(q, 0), at(q, s), [up(p), up(q), up(q)]); if (p[2] > 0) tri(at(p, 0), at(q, s), at(p, s), [up(p), up(q), up(p)]); } } };
  const P2 = Math.PI * 2; for (let q = 0; q < 5; q++) petal((q / 5) * P2, [[0.02, -0.46, 0.01, 0], [0.2, -0.2, 0.15, 0.05], [0.235, 0.02, 0.17, 0.07], [0.13, 0.34, 0.09, 0.03], [0.0, 0.6, 0, 0]]);
  for (let q = 0; q < 5; q++) petal(((q + 0.5) / 5) * P2, [[0.03, -0.47, 0.01, 0], [0.25, -0.24, 0.14, 0.05], [0.32, -0.03, 0.14, 0.06], [0.33, 0.13, 0.08, 0.03], [0.38, 0.27, 0, 0]]);
  for (let q = 0; q < 5; q++) petal((q / 5) * P2, [[0.03, -0.48, 0.01, 0], [0.27, -0.34, 0.12, 0.04], [0.4, -0.2, 0.11, 0.04], [0.5, -0.05, 0, 0]]); return new Float32Array(out);
}
export const GEM_VS = HEAD + NOISE + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in float aU; uniform vec4 uG; uniform float uSpin;
out vec3 vV,vN; out float vU;
void main(){ float c=cos(uSpin),s=sin(uSpin); mat3 R=mat3(c,0.,-s, 0.,1.,0., s,0.,c); vec3 q=R*aP*uG.w,n=R*aN; vec4 aux; vec3 w=bend(uG.xyz+q,aux);
  vV=vec3(dot(w,gR),w.y,dot(w,gF)); vN=n; vU=aU; gl_Position=uVP*vec4(w,1.); }`;
export const GEM_FS = HEAD + `
in vec3 vV,vN; in float vU; out vec4 o; uniform vec3 uCol; uniform float uNear; uniform float uSpin;
void main(){ vec3 e=normalize(vV),n=normalize(vN); if(dot(n,e)>0.) n=-n; float f=clamp(1.+dot(n,e),0.,1.),k=max(dot(n,normalize(vec3(-.4,.8,-.5))),0.);
  vec3 r=reflect(e,n); float deep=.5+.5*sin(dot(refract(e,n,.68),vec3(7.,11.,5.))+vU*5.); // light turning over inside the stone
  vec3 c=uCol*uCol*(.16+.5*k+.34*deep)*(.65+.75*vU); c+=uCol*(.55*pow(vU,3.)+.12); c+=mix(uCol,vec3(1.),.6)*(pow(f,3.)*.55+pow(max(dot(r,normalize(vec3(.3,.7,-.65))),0.),40.)*1.4);
  c*=1.+uNear*.45; o=vec4(c,1.); }`;
