/** Where the picture is lightest: the way the bike points, as a point in the picture (0..1, up is more). It is only that while
 *  you look roughly that way. As you turn from it the point slides back to the middle, so nothing jumps when it goes out of view.
 *  yaw: where the bike points; pitch: the camera's; F, R, U: the way the eye looks, its right and its up; fx, fy: how wide it sees */
export function middle(yaw: number, pitch: number, F: ArrayLike<number>, R: ArrayLike<number>, U: ArrayLike<number>, fx: number, fy: number): [number, number] {
  const d = [Math.sin(yaw) * 70, Math.sin(pitch) * 20, Math.cos(yaw) * 70], w = d[0] * F[0] + d[1] * F[1] + d[2] * F[2]; if (!(w > 8)) return [0.5, 0.5]; const t = Math.min(1, (w - 8) / 22), k = t * t * (3 - 2 * t);
  const at = (A: ArrayLike<number>, f: number) => { const q = 0.5 + ((d[0] * A[0] + d[1] * A[1] + d[2] * A[2]) * f) / w / 2; return 0.5 + ((Number.isFinite(q) ? Math.max(0.1, Math.min(0.9, q)) : 0.5) - 0.5) * k; }; return [at(R, fx), at(U, fy)];
}
