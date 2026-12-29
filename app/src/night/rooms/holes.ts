// Looks for places where you can see out of the world. Draws the built pieces into a small depth picture, on the processor,
// from where somebody may stand, and says which rays leave the street without having met anything. For the tests: no WebGL.
export interface Solid { /** corners, three numbers each, in the place's own space */ v: Float32Array; i: Uint32Array }
export interface Look { x: number; y: number; z: number; /** 0 is further in (+z), then towards +x */ yaw: number; pitch: number; /** up and down, radians */ fov: number; w: number; h: number }
/** for each ray the distance along the view to the first thing met, or Infinity. A small z-buffer, no more */
export function depth(things: Solid[], q: Look, out = new Float32Array(q.w * q.h)): Float32Array {
  out.fill(Infinity); const { w, h } = q, cy = Math.cos(q.yaw), sy = Math.sin(q.yaw), cp = Math.cos(q.pitch), sp = Math.sin(q.pitch), f = h / 2 / Math.tan(q.fov / 2), N = 0.05;
  const X = new Float32Array(9), poly = new Float32Array(15);
  const tri = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy_: number, cz: number) => { // in view space, all in front
    const x0 = w / 2 + (ax / az) * f, y0 = h / 2 - (ay / az) * f, x1 = w / 2 + (bx / bz) * f, y1 = h / 2 - (by / bz) * f, x2 = w / 2 + (cx / cz) * f, y2 = h / 2 - (cy_ / cz) * f, A = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(A) < 1e-7) return;
    const L = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), R = Math.min(w - 1, Math.floor(Math.max(x0, x1, x2) - 0.5)), T = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), B = Math.min(h - 1, Math.floor(Math.max(y0, y1, y2) - 0.5)); if (L > R || T > B) return;
    const i0 = 1 / az, i1 = 1 / bz, i2 = 1 / cz, k = 1 / A, e = -1e-5; for (let y = T; y <= B; y++) { const py = y + 0.5; for (let x = L; x <= R; x++) { const px = x + 0.5, u = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) * k, v = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) * k; if (u < e || v < e || u + v > 1 - e) continue; const d = 1 / (i0 + (i1 - i0) * u + (i2 - i0) * v), n = y * w + x; if (d < out[n]) out[n] = d; } }
  };
  const tx = (w / 2 / f) * 1.0001, ty = (h / 2 / f) * 1.0001;
  for (const s of things) { const { v, i } = s; for (let t = 0; t < i.length; t += 3) {
    let near = 0, L = 0, R = 0, U = 0, D = 0; for (let c = 0; c < 3; c++) { const o = i[t + c] * 3, dx = v[o] - q.x, dy = v[o + 1] - q.y, dz = v[o + 2] - q.z, a = dx * cy - dz * sy, g = dx * sy + dz * cy, z = g * cp + dy * sp, b = dy * cp - g * sp; X[c * 3] = a; X[c * 3 + 1] = b; X[c * 3 + 2] = z; if (z < N) near++; if (a < -z * tx) L++; if (a > z * tx) R++; if (b > z * ty) U++; if (b < -z * ty) D++; }
    if (near === 3 || L === 3 || R === 3 || U === 3 || D === 3) continue;
    if (!near) { tri(X[0], X[1], X[2], X[3], X[4], X[5], X[6], X[7], X[8]); continue; }
    let m = 0; for (let c = 0; c < 3; c++) { const a = c * 3, b = ((c + 1) % 3) * 3, za = X[a + 2], zb = X[b + 2]; if (za >= N) { poly[m++] = X[a]; poly[m++] = X[a + 1]; poly[m++] = za; } if (za >= N !== zb >= N) { const g = (N - za) / (zb - za); poly[m++] = X[a] + (X[b] - X[a]) * g; poly[m++] = X[a + 1] + (X[b + 1] - X[a + 1]) * g; poly[m++] = N; } }
    for (let c = 1; c + 1 < m / 3; c++) tri(poly[0], poly[1], poly[2], poly[c * 3], poly[c * 3 + 1], poly[c * 3 + 2], poly[c * 3 + 3], poly[c * 3 + 4], poly[c * 3 + 5]);
  } }
  return out;
}
/** the direction of the ray through the middle of a picture point, one long along the view */
export function ray(q: Look, px: number, py: number): [number, number, number] { const f = q.h / 2 / Math.tan(q.fov / 2), a = (px + 0.5 - q.w / 2) / f, b = (q.h / 2 - py - 0.5) / f, cy = Math.cos(q.yaw), sy = Math.sin(q.yaw), cp = Math.cos(q.pitch), sp = Math.sin(q.pitch), g = cp - b * sp, dy = sp + b * cp; return [a * cy + g * sy, dy, -a * sy + g * cy]; }
