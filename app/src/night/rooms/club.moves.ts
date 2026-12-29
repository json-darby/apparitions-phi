// How the crowd's movement is kept (club.crowd.ts makes it, club.glsl.ts reads it).
/** bones that move by themselves: 23 of the body and the glass. After them the fingers, 15 a hand */ export const LIMBS = 24, DIGITS = 30;
/** which of the limbs are the hands */ export const HANDS = [8, 12] as const;
/** where a joint can be, metres: x and y to either side, z from the floor */ export const REACH = 1.1, HIGH = 2.2;
/** the little pictures of the faces, seen straight on: dots across and up */ export const FACE_W = 64, FACE_H = 80;
/** bytes a corner */ export const CORNER = 20;
