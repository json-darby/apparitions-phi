// What an ordinary walk is made of, so ours cannot drift back into a parade.
//
// Measured on 15 whole strides (left heel to left heel, or right to right) of the six walks we have from the Carnegie Mellon recordings
// (mocap.cs.cmu.edu, free to use): 16_17, 12_01, 16_15, 02_01, 07_01, 08_01, five people, one recording each but for subject 16. Straight stretches only.
// `mid` is where the middle person of the city has to be, `all` is how far anybody may be from it. Degrees, and shares of a leg in %.
// Three things are NOT the recordings alone:
//   upper arm: the recordings run from 10 degrees (slow) to 57 (fast). A published study of 20 men has 25 to 30, sd 8 to 10, at 1.0 to 2.0 m/s
//     (Applied Sciences 2025, 15(12):6593). The middle here lies between the two.
//   head: the recorded head turns up to 10 degrees because people look about. Only the small part that goes with the step is meant here.
//   knee and foot: people in flip-flops and over 60 land flatter than anybody recorded, so `all` is wider for them.
// Speed is in legs a second: a short person at 1.1 m/s is walking faster than a tall one.
export type Band = 'slow' | 'easy' | 'brisk';
export const band = (legs: number): Band | null => (legs < 0.95 ? null : legs < 1.25 ? 'slow' : legs < 1.6 ? 'easy' : legs < 2.1 ? 'brisk' : null);
export const LIMITS: Record<string, Record<Band, { was: [number, number]; mid: [number, number]; all: [number, number] }>> = {
  'upper arm swing': { slow: { was: [10, 17], mid: [12, 25], all: [8, 32] }, easy: { was: [14, 30], mid: [16, 29], all: [10, 40] }, brisk: { was: [42, 57], mid: [24, 45], all: [14, 57] } },
  'elbow, change': { slow: { was: [15, 20], mid: [12, 20], all: [6, 28] }, easy: { was: [13, 50], mid: [14, 32], all: [8, 50] }, brisk: { was: [40, 51], mid: [20, 45], all: [12, 51] } },
  'hips up and down %': { slow: { was: [2, 3.3], mid: [2, 3.3], all: [1.6, 4.2] }, easy: { was: [2.9, 4], mid: [2.9, 4.2], all: [2.3, 5.2] }, brisk: { was: [4.4, 5.9], mid: [4.2, 5.9], all: [3.3, 7] } },
  'hips side to side %': { slow: { was: [5.1, 8.1], mid: [3.5, 8.1], all: [3, 8.1] }, easy: { was: [3.2, 5.1], mid: [3.2, 5.1], all: [3, 6.8] }, brisk: { was: [2.2, 5.1], mid: [2.2, 5.1], all: [2.2, 6.8] } },
  'hips, drop of the free side': { slow: { was: [9.4, 13.7], mid: [6.3, 13.7], all: [4, 13.8] }, easy: { was: [6.3, 11], mid: [6.3, 11], all: [4.5, 13.8] }, brisk: { was: [12.2, 13.8], mid: [7, 13.8], all: [5, 13.8] } },
  'hips, turn': { slow: { was: [5.4, 6.5], mid: [5.4, 9], all: [4, 11] }, easy: { was: [7, 15.7], mid: [7, 12], all: [5, 15.7] }, brisk: { was: [12.2, 18], mid: [10, 18], all: [6, 18] } },
  'shoulders, turn': { slow: { was: [8.8, 9.4], mid: [4, 9.4], all: [2.5, 10] }, easy: { was: [3.3, 9.5], mid: [4, 9.5], all: [3, 11] }, brisk: { was: [5.1, 10.7], mid: [5.1, 10.7], all: [3.3, 13] } },
  'shoulders against hips': { slow: { was: [8, 12.3], mid: [8, 14.5], all: [7, 17] }, easy: { was: [13.6, 15.2], mid: [12, 18], all: [9, 21] }, brisk: { was: [18.2, 20], mid: [16, 22], all: [12, 25] } },
  'head up and down %': { slow: { was: [2, 3.4], mid: [2, 3.4], all: [1.7, 4.4] }, easy: { was: [3.1, 4], mid: [2.9, 4.4], all: [2.4, 5.4] }, brisk: { was: [4.4, 6], mid: [4.2, 6], all: [3.4, 7.2] } },
  'head, nod': { slow: { was: [2.4, 3], mid: [1.5, 4], all: [0.8, 7] }, easy: { was: [3.1, 7.9], mid: [1.5, 5], all: [0.8, 7.9] }, brisk: { was: [5.9, 6.7], mid: [1.5, 6], all: [0.8, 7.9] } },
  'stride, legs': { slow: { was: [1.3, 1.5], mid: [1.25, 1.5], all: [1.05, 1.65] }, easy: { was: [1.55, 1.56], mid: [1.4, 1.6], all: [1.2, 1.85] /* 07_01, just above this band, has 1.85; long legs swing slower and step further */ }, brisk: { was: [1.8, 2.04], mid: [1.6, 2], all: [1.35, 2.04] } },
  'step width %': { slow: { was: [7.1, 17.4], mid: [7.1, 17.4], all: [6.6, 18] }, easy: { was: [6.6, 12.7], mid: [6.6, 12.7], all: [6.6, 18] }, brisk: { was: [9.3, 10.9], mid: [7, 12.7], all: [6.6, 18] } },
  'heel up at the push': { slow: { was: [59, 78], mid: [57, 70], all: [42, 72] }, easy: { was: [63, 71], mid: [57, 71], all: [42, 72] }, brisk: { was: [65, 73], mid: [57, 73], all: [42, 73] } },
  'knee as the heel lands': { slow: { was: [20, 25], mid: [16, 27], all: [14, 34] }, easy: { was: [16, 24], mid: [16, 27], all: [14, 36] }, brisk: { was: [18, 22], mid: [16, 30], all: [14, 38] } },
};
