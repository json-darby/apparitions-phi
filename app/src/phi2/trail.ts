// The footprint trail (Phi 2 path): fog, dot footprints that come alive with strength, rings for scenes.
// Ported from the approved canvas design (board Path.dc.html). Drawing only: no text, no layout decisions (those are in
// trailmap.ts). One person's prints: one shape, one size, soft dots inside the sole and toes and no outline. What differs is only
// the light: a ghost where nobody has been yet, soft white where they have, more of it with strength, coming apart when it
// fades, and warm for the next one.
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
    for (let n = 0; n < 60; n++) {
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
  // Every dot is a small picture of a dot, and every glow a small picture of a glow, stamped at the size and strength it needs:
  // thousands a frame cost next to nothing that way, where a path each did not.
  function stamp(size: any, draw: any) {
    let c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size / 2); return c;
  }
  let made: any = {};
  function dotOf(c: any) {
    let k = 'd' + c;
    return made[k] || (made[k] = stamp(32, function (g: any, h: any) { g.fillStyle = 'rgb(' + c + ')'; g.beginPath(); g.arc(h, h, h - 1, 0, Math.PI * 2); g.fill(); }));
  }
  function glowOf(c: any) {
    let k = 'g' + c;
    return made[k] || (made[k] = stamp(256, function (g: any, h: any) {
      let q = g.createRadialGradient(h, h, 0, h, h, h);
      q.addColorStop(0, 'rgba(' + c + ',1)'); q.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = q; g.fillRect(0, 0, h * 2, h * 2);
    }));
  }
  function put(ctx: any, p: any, lx: any, ly: any, ox: any, oy: any, s: any, c: any, a: any) {
    let cos = Math.cos(p.ang), sin = Math.sin(p.ang), q = s * 16 / 15;
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.drawImage(dotOf(c), p.x + lx * cos - ly * sin + ox - q, p.y + lx * sin + ly * cos + oy - q, q * 2, q * 2);
  }
  function glow(ctx: any, c: any, x: any, y: any, r: any, a: any) { ctx.globalAlpha = a; ctx.drawImage(glowOf(c), x - r, y - r, r * 2, r * 2); }
  // p: {x, y, ang, left, mode: 'ghost' | 'walked' | 'fading' | 'current', energy (strength 0..1), scale}
  function print(ctx: any, p: any, t: any) {
    let m = p.left ? -1 : 1, sc = p.scale, E = p.energy || 0, now = p.mode === 'current', ghost = p.mode === 'ghost';
    let col = now ? [242, 186, 120] : [226, 231, 242];
    if (now) glow(ctx, [242, 179, 107], p.x, p.y, 70, 0.15 + 0.025 * Math.sin(t * 1.3));
    // the dots are drawn once and kept, in two halves: with strength the second half slowly comes and goes, and the print breathes
    let R = 42 * sc, k = ctx.getTransform().a;
    if (!p.still) p.still = [0, 1].map(function (half) {
      let c = document.createElement('canvas'); c.width = c.height = Math.ceil(R * 2 * k);
      let g = c.getContext('2d'); g!.setTransform(k, 0, 0, k, 0, 0);
      CLOUD.forEach(function (d: any, i: number) {
        if (i % 2 !== half) return;
        if (p.mode === 'fading' && (d.e ? d.j < 0.62 : d.k < 0.4)) return; // gaps, most of them along the edge
        let a = ghost ? 0.08 + 0.2 * d.j * d.j : now ? 0.34 + 0.34 * d.j : p.mode === 'fading' ? 0.16 + 0.2 * d.j : 0.2 + 0.2 * d.j + 0.26 * E;
        put(g, { x: R, y: R, ang: p.ang }, d.x * m * sc, d.y * sc, 0, 0, k < 1.5 ? 0.86 : 0.74, col, a * (d.e ? 1.12 : 1));
      });
      return c;
    });
    for (let half = 0; half < 2; half++) {
      let c = p.still[half];
      ctx.globalAlpha = half && !ghost ? 1 - 0.3 * Math.max(E, now ? 0.6 : 0) * (0.5 - 0.5 * Math.sin(t * 0.9 + p.y)) : 1;
      // on whole screen pixels, so the kept dots stay crisp
      ctx.drawImage(c, Math.round((p.x - R) * k) / k, Math.round((p.y - R) * k) / k, c.width / k, c.height / k);
    }
  }
  function fog(ctx: any, t: any, blobs: any[]) {
    blobs.forEach(function (b: any) {
      let x = b.x + Math.sin(t * b.s + b.p) * 30, y = b.y + Math.cos(t * b.s * 0.7 + b.p) * 14;
      glow(ctx, [170, 180, 200], x, y, b.r, b.a);
    });
  }
  /** S: {W, H, up (how far the drawing reaches above the trail, so that a glow is never cut), prints, rings, mist} */
  function start(canvas: any, S0: any, still: any) {
    let dpr = window.devicePixelRatio || 1, up = S0.up || 0, down = function (p: any) { return { ...p, y: p.y + up }; };
    let S = { ...S0, H: S0.H + up, prints: S0.prints.map(down), rings: (S0.rings || []).map(down), mist: S0.mist && S0.mist.map(function (y: any) { return y + up; }) };
    S.prints.forEach(function (p: any) { p.still = null; });
    canvas.width = Math.round(S.W * dpr); canvas.height = Math.round(S.H * dpr);
    let ctx = canvas.getContext('2d');
    let r = rng(7), blobs: any[] = [];
    for (let i = 0; i < Math.round(S.H / 90); i++) blobs.push({ x: r() * S.W, y: r() * S.H, r: 90 + r() * 140, a: 0.025 + r() * 0.03, s: 0.05 + r() * 0.08, p: r() * 6 });
    let stop = false, t0 = performance.now(), fogAt = 0;
    let haze = document.createElement('canvas'), hc: any = haze.getContext('2d'); haze.width = Math.ceil(S.W / 4); haze.height = Math.ceil(S.H / 4);
    function mist(t: any) {
      let ctx = hc;
      ctx.setTransform(haze.width / S.W, 0, 0, haze.height / S.H, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, S.W, S.H);
      fog(ctx, t, blobs); ctx.globalAlpha = 1;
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
    }
    function frame(now: any) {
      if (stop) return;
      let t = still ? 0 : (now - t0) / 1000;
      if (!still) requestAnimationFrame(frame);
      // only what is on the screen, and a little beyond it, is drawn
      let box = canvas.getBoundingClientRect(), k = box.height ? S.H / box.height : 1;
      let top = still ? 0 : Math.max(0, -box.top * k - 160), end = still ? S.H : Math.min(S.H, (innerHeight - box.top) * k + 160);
      if (end <= top) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.save(); ctx.beginPath(); ctx.rect(0, top, S.W, end - top); ctx.clip();
      ctx.clearRect(0, top, S.W, end - top); // see-through: the page's own background shows
      // the fog is all softness: drawn small, and a few times a second, then spread over the page
      if (now - fogAt > 90 || !fogAt) { fogAt = now; mist(t); }
      ctx.globalAlpha = 1; ctx.drawImage(haze, 0, 0, S.W, S.H);
      (S.rings || []).forEach(function (rg: any) {
        let n = 46;
        for (let i = 0; i < n; i++) { let a = i / n * Math.PI * 2; put(ctx, { x: rg.x, y: rg.y, ang: 0 }, Math.cos(a) * rg.r, Math.sin(a) * rg.r, 0, 0, 0.9, rg.c, rg.a * (0.6 + 0.4 * Math.sin(t * 0.9 + i))); }
      });
      S.prints.forEach(function (p: any) { if (p.y > top - 110 && p.y < end + 110) print(ctx, p, t); });
      ctx.globalAlpha = 1;
      // mist swallows what's ahead
      if (S.mist) {
        let g = ctx.createLinearGradient(0, S.mist[0], 0, S.mist[1]);
        g.addColorStop(0, 'rgba(5,5,5,0)'); g.addColorStop(1, 'rgba(5,5,5,0.5)');
        ctx.fillStyle = g; ctx.fillRect(0, S.mist[0], S.W, S.mist[1] - S.mist[0]);
      }
      ctx.restore();
    }
    requestAnimationFrame(frame);
    return function () { stop = true; };
  }
export const trail = { start };
