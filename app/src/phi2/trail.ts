// The footprint trail (Phi 2 path): fog, dot footprints that come alive with strength, rings for scenes.
// Ported from the approved canvas design (board Path.dc.html). Drawing only: no text, no layout decisions.
/* eslint-disable */

  function rng(seed: any) {
    let a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // A bare right footprint, toes up: one smooth sole with an inward arch, plus five solid toes.
  let SOLE_RAW = [[2, 33], [8, 31.5], [11, 27], [11.8, 20], [12.2, 11], [13.2, 2], [14.4, -6], [14.6, -12], [12.6, -17], [8.4, -20], [2.5, -21.4],
    [-4, -20.8], [-9.8, -18.2], [-13.4, -13.2], [-14, -7], [-12.2, -1.2], [-8.6, 4], [-6, 9.5], [-5.6, 15], [-7, 21], [-8, 26.5], [-5.6, 31.4], [-1.4, 33.2]];
  function chaikin(pts: any, rounds: any) {
    for (let r = 0; r < rounds; r++) {
      let out = [];
      for (let i = 0; i < pts.length; i++) {
        let p = pts[i], q = pts[(i + 1) % pts.length];
        out.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
      }
      pts = out;
    }
    return pts;
  }
  let SOLE = chaikin(SOLE_RAW, 3);
  let TOES = [[-8.2, -29.4, 4.5, 5.3], [0.9, -31.8, 2.9, 3.1], [6.8, -30.2, 2.6, 2.8], [11.8, -27.2, 2.3, 2.5], [15.5, -22.8, 2, 2.2]];
  function inSole(x: any, y: any) {
    let c = false;
    for (let i = 0, j = SOLE.length - 1; i < SOLE.length; j = i++) {
      let xi = SOLE[i][0], yi = SOLE[i][1], xj = SOLE[j][0], yj = SOLE[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c;
    }
    return c;
  }

  // One cloud of dots. Near the edge of the sole and of every toe the dots are a little denser and
  // brighter, so the shape holds without a drawn outline.
  let CLOUD = (function () {
    let r = rng(4242), pts = [];
    function nearSoleEdge(x: any, y: any) { return !inSole(x + 1.5, y) || !inSole(x - 1.5, y) || !inSole(x, y + 1.5) || !inSole(x, y - 1.5); }
    while (pts.length < 360) {
      let x = -15 + r() * 30, y = -22 + r() * 56;
      if (inSole(x, y)) pts.push({ x: x, y: y, u: (33 - y) / 66, j: r(), k: r(), e: nearSoleEdge(x, y) });
    }
    // extra dots scattered just inside the sole's edge, at random spots (never an even ring)
    let per = [];
    for (let i = 0; i < SOLE.length; i++) per.push(Math.hypot(SOLE[(i + 1) % SOLE.length][0] - SOLE[i][0], SOLE[(i + 1) % SOLE.length][1] - SOLE[i][1]));
    let total = per.reduce(function (a: any, b: any) { return a + b; }, 0);
    for (let n = 0; n < 110; n++) {
      let at = r() * total, i2 = 0; while (at > per[i2]) { at -= per[i2]; i2++; }
      let p = SOLE[i2], q = SOLE[(i2 + 1) % SOLE.length], f = at / per[i2];
      let ex = p[0] + (q[0] - p[0]) * f, ey = p[1] + (q[1] - p[1]) * f, cx = 0, cy = 4;
      let dx = cx - ex, dy = cy - ey, dl = Math.hypot(dx, dy), inw = r() * 1.6;
      pts.push({ x: ex + dx / dl * inw, y: ey + dy / dl * inw, u: (33 - ey) / 66, j: r(), k: r(), e: true });
    }
    TOES.forEach(function (t: any, ti: any) {
      let want = [46, 24, 21, 18, 15][ti];
      for (let g = 0; g < want; g++) {
        let a = r() * Math.PI * 2, d = Math.sqrt(r());
        if (g < want * 0.35) d = 0.78 + r() * 0.22; // the toe's own edge, a touch denser
        pts.push({ x: t[0] + Math.cos(a) * d * t[2], y: t[1] + Math.sin(a) * d * t[3], u: (33 - t[1]) / 66, j: r(), k: r(), toe: true, e: d > 0.75 });
      }
    });
    return pts;
  })();
  function put(ctx: any, p: any, lx: any, ly: any, ox: any, oy: any, s: any, c: any, a: any) {
    let cos = Math.cos(p.ang), sin = Math.sin(p.ang);
    let X = p.x + lx * cos - ly * sin + ox, Y = p.y + lx * sin + ly * cos + oy;
    ctx.beginPath(); ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; ctx.arc(X, Y, s, 0, Math.PI * 2); ctx.fill();
  }
  // p: {x, y, ang, left, mode, fill (how much of the print is pressed), energy (strength 0..1), scale}
  // The stronger the topic, the more alive the print: brighter outline, more shimmer, more motes rising.
  function print(ctx: any, p: any, t: any) {
    let m = p.left ? -1 : 1, sc = p.scale || 1, E = p.energy || 0;
    let amber = [242, 186, 120], white = [236, 240, 248], ghost = p.mode === 'ghost', open = p.mode === 'open' || p.mode === 'current';
    let col = p.mode === 'current' ? amber : white;
    if (p.mode === 'current') {
      let br = 0.75 + 0.25 * Math.sin(t * 2.1);
      let g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 70 * sc);
      g.addColorStop(0, 'rgba(242,179,107,' + (0.2 * br) + ')'); g.addColorStop(1, 'rgba(242,179,107,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 70 * sc, 0, Math.PI * 2); ctx.fill();
    } else if (!ghost) {
      let g2 = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 50 * sc);
      g2.addColorStop(0, 'rgba(220,228,255,' + (0.03 + 0.07 * E) + ')'); g2.addColorStop(1, 'rgba(220,228,255,0)');
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(p.x, p.y, 50 * sc, 0, Math.PI * 2); ctx.fill();
    }
    // the pressed part: fill runs from the toes back to the heel
    let pressed = function (u: any) { return p.mode === 'walked' || p.mode === 'fading' || (1 - u) <= p.fill; };
    for (let i = 0; i < CLOUD.length; i++) {
      let d = CLOUD[i], on = pressed(d.u);
      if (ghost && d.k > (on ? 0.7 : 0.4)) continue;
      if (!on && d.k > (open ? 0.8 : 0.5)) continue;
      let shim = 1 - 0.4 * E + 0.4 * E * Math.sin(t * (1.5 + 2.5 * E) + d.j * 12);
      let a = (ghost ? (on ? 0.28 : 0.08) : on ? (0.34 + 0.4 * E) * shim : open ? 0.26 : 0.12) * (d.e ? 1.45 : 1);
      if (p.mode === 'fading' && d.e && d.j < 0.35) a *= 0.4;
      put(ctx, p, d.x * m * sc, d.y * sc, 0, 0, (on && !ghost ? 0.85 : 0.7) * (d.e ? 1.1 : 1), on && p.mode === 'current' ? amber : ghost && on ? amber : white, a);
    }
    // motes rising off the print: more, faster and brighter as strength goes up
    if (!ghost) {
      let n = Math.round(4 + 22 * E);
      for (let q = 0; q < n; q++) {
        let src = CLOUD[(q * 37 + 11) % CLOUD.length];
        if (!pressed(src.u)) continue;
        let ph = (t * (0.25 + 0.55 * E) + q / n + src.j) % 1;
        let rise = ph * (10 + 34 * E) * sc, sway = Math.sin(t * 1.7 + q) * 3;
        put(ctx, p, src.x * m * sc, src.y * sc, sway, -rise, 0.6 + 0.7 * E * (1 - ph), col, (1 - ph) * (0.2 + 0.6 * E));
      }
    }
  }
  function fog(ctx: any, t: any, blobs: any[]) {
    blobs.forEach(function (b: any) {
      let x = b.x + Math.sin(t * b.s + b.p) * 30, y = b.y + Math.cos(t * b.s * 0.7 + b.p) * 14;
      let g = ctx.createRadialGradient(x, y, 0, x, y, b.r);
      g.addColorStop(0, 'rgba(170,180,200,' + b.a + ')'); g.addColorStop(1, 'rgba(170,180,200,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, b.r, 0, Math.PI * 2); ctx.fill();
    });
  }
  function start(canvas: any, S: any, still: any) {
    let dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(S.W * dpr); canvas.height = Math.round(S.H * dpr);
    let ctx = canvas.getContext('2d');
    let r = rng(7), blobs: any[] = [];
    for (let i = 0; i < Math.round(S.H / 90); i++) blobs.push({ x: r() * S.W, y: r() * S.H, r: 90 + r() * 140, a: 0.025 + r() * 0.03, s: 0.05 + r() * 0.08, p: r() * 6 });
    let stop = false, t0 = performance.now();
    function frame(now: any) {
      if (stop) return;
      let t = still ? 0 : (now - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, S.W, S.H); // see-through: the page's own background shows
      fog(ctx, t, blobs);
      // fade the fog out towards every edge, so the trail melts into the page with no visible box
      ctx.globalCompositeOperation = 'destination-in';
      const edge = 48;
      const gx = ctx.createLinearGradient(0, 0, S.W, 0);
      gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(edge / S.W, 'rgba(0,0,0,1)');
      gx.addColorStop(1 - edge / S.W, 'rgba(0,0,0,1)'); gx.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gx; ctx.fillRect(0, 0, S.W, S.H);
      const gy = ctx.createLinearGradient(0, 0, 0, S.H);
      gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(Math.min(0.2, (edge * 2) / S.H), 'rgba(0,0,0,1)');
      gy.addColorStop(Math.max(0.8, 1 - (edge * 2) / S.H), 'rgba(0,0,0,1)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gy; ctx.fillRect(0, 0, S.W, S.H);
      ctx.globalCompositeOperation = 'source-over';
      (S.rings || []).forEach(function (rg: any) {
        let n = 46;
        for (let i = 0; i < n; i++) { let a = i / n * Math.PI * 2; ctx.beginPath(); ctx.fillStyle = 'rgba(' + rg.c + ',' + (rg.a * (0.6 + 0.4 * Math.sin(t * 0.9 + i))) + ')'; ctx.arc(rg.x + Math.cos(a) * rg.r, rg.y + Math.sin(a) * rg.r, 0.9, 0, Math.PI * 2); ctx.fill(); }
      });
      S.prints.forEach(function (p: any) { print(ctx, p, t); });
      // mist swallows what's ahead
      if (S.mist) {
        let g = ctx.createLinearGradient(0, S.mist[0], 0, S.mist[1]);
        g.addColorStop(0, 'rgba(5,5,5,0)'); g.addColorStop(1, 'rgba(5,5,5,0.55)');
        ctx.fillStyle = g; ctx.fillRect(0, S.mist[0], S.W, S.mist[1] - S.mist[0]);
      }
      if (!still) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return function () { stop = true; };
  }
  // Lay a winding trail of alternating footprints down the screen.
  // line: centre-line points [x, y] for each step, plus the point after the last, for direction.
  function trailOf(line: any) {
    let out = [];
    for (let i = 0; i < line.length - 1; i++) {
      let cx = line[i][0], y = line[i][1], prev = line[Math.max(0, i - 1)], next = line[i + 1];
      let dx = next[0] - prev[0], dy = next[1] - prev[1], l = Math.hypot(dx, dy); dx /= l; dy /= l;
      // walking down the screen, the walker's left is the screen's right; big toes sit on the inside
      let ang = Math.atan2(dx, -dy), left = i % 2 === 0, side = left ? -1 : 1;
      out.push({ x: cx - dy * side * 22, y: y + dx * side * 22, ang: ang + side * 0.12, left: left, cx: cx, cy: y });
    }
    return out;
  }
  
export const trail = { start, trail: trailOf };
