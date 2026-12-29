// How the trail is walked at each width: the size of a foot, how far its way swings, the clear space round things. It goes by
// the width alone, never the height, so a phone's address bar coming and going moves nothing.
// The numbers are the approved board's (Path.dc.html, 390 wide): print 1.12, a step of 98, each foot 22 from the line.

/** `longest`: the widest single word among the names, in px. `text`: the names' own size. */
export function paceOf(W: number, longest: number, text: number) {
  const phone = W < 560, big = Math.min(1, Math.max(0, (W - 560) / 340)), fit = Math.min(1, W / 390);
  const nameWidths = (phone ? [300, W * 0.36, W * 0.28, W * 0.22, 0] : [300, 180, 130]).map((w) => Math.max(longest + 1, (w * Math.max(14, text)) / 14));
  return {
    scale: phone ? 1.12 * Math.max(0.9, fit) : 1.12 + 0.13 * big,
    swing: (phone ? [W * 0.27, W * 0.295] : [W * 0.22, Math.min(260, W * 0.28)]) as [number, number],
    step: phone ? 98 : 110 + 16 * big,
    stride: phone ? 22 * fit : 22 + 3 * big,
    gap: phone ? 22 : 28,
    edge: phone ? 14 : 24,
    most: phone ? Math.min(210, W * 0.46) : 210 + 60 * big,
    nameWidths,
  };
}
