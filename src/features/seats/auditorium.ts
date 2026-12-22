/**
 * A model auditorium, in metres, laid out like a modern premium cinema: a wide
 * scope screen (2.39:1) that bows gently towards you and fills the front wall,
 * and twelve long rows of plush seats climbing away from it.
 * The screen's middle is at z = 0, facing +z; its edges curve forwards.
 * Pure data and maths: the 3D scene and the 2D seat map both read from here.
 */

export const SCREEN = { width: 14.2, height: 14.2 / 2.39, bottom: 1.15 } as const;
/** Radius of the screen's curve: the edges come about 1.2 m towards the seats. */
export const SCREEN_RADIUS = 18;
export const SCREEN_CENTER_Y = SCREEN.bottom + SCREEN.height / 2;

const ROW_LETTERS = "ABCDEFGHIJKL";
/** Seats per block (left of the aisle, centre, right of the aisle), front row first. */
const ROW_BLOCKS: [number, number, number][] = [
  [2, 10, 2],
  [3, 12, 3],
  [3, 12, 3],
  [3, 12, 3],
  [3, 12, 3],
  [3, 12, 3],
  [3, 12, 3],
  [3, 12, 3],
  [3, 12, 3],
  [3, 12, 3],
  [3, 12, 3],
  [3, 12, 3],
];
const MAX_SIDE = 3;
const MAX_CENTRE = 12;

const FIRST_ROW_Z = 6;
const ROW_DEPTH = 1.2;
const ROW_RISE = 0.32;
const SEAT_PITCH = 0.66;
const AISLE = 0.95;
const CURVE_RADIUS = 30;
export const EYE_HEIGHT = 1.2;

export type Seat = {
  id: string; // "F8"
  row: string; // "F"
  rowIndex: number; // 0 = front
  number: number; // 1 = far left, facing the screen
  /** Position of the seat on its tier floor. */
  x: number;
  y: number;
  z: number;
  /** Rotation so the seat faces the middle of the screen. */
  yaw: number;
  /** Index in its row including aisle gaps, for the 2D map grid. */
  column: number;
};

export type Row = { letter: string; index: number; floorY: number; z: number; seats: Seat[] };

function buildRows(): Row[] {
  return ROW_BLOCKS.map((blocks, r) => {
    const letter = ROW_LETTERS[r];
    const floorY = r * ROW_RISE;
    const rowZ = FIRST_ROW_Z + r * ROW_DEPTH;
    const total = blocks[0] + blocks[1] + blocks[2];
    const width = (total - 1) * SEAT_PITCH + 2 * AISLE;
    // Centre the row and leave two aisles between the blocks.
    const xs: number[] = [];
    let x = -width / 2;
    blocks.forEach((count, b) => {
      for (let i = 0; i < count; i++) {
        xs.push(x);
        x += SEAT_PITCH;
      }
      if (b < 2) x += AISLE;
    });
    // Columns on the seat map's grid: side block, aisle, centre block, aisle, side block.
    // Shorter blocks hug the aisle (sides) or sit in the middle (centre).
    const starts = [MAX_SIDE - blocks[0], MAX_SIDE + 1 + Math.floor((MAX_CENTRE - blocks[1]) / 2), MAX_SIDE + 1 + MAX_CENTRE + 1];
    const columns: number[] = [];
    blocks.forEach((count, b) => {
      for (let i = 0; i < count; i++) columns.push(starts[b] + i);
    });
    const seats = xs.map((sx, i) => {
      const z = rowZ - (sx * sx) / (2 * CURVE_RADIUS);
      return {
        id: `${letter}${i + 1}`,
        row: letter,
        rowIndex: r,
        number: i + 1,
        x: sx,
        y: floorY,
        z,
        yaw: Math.atan2(sx, z),
        column: columns[i],
      };
    });
    return { letter, index: r, floorY, z: rowZ, seats };
  });
}

export const ROWS = buildRows();
export const SEATS = ROWS.flatMap((r) => r.seats);
export const SEAT_BY_ID = new Map(SEATS.map((s) => [s.id, s]));
export const GRID_COLUMNS = MAX_SIDE + 1 + MAX_CENTRE + 1 + MAX_SIDE;

/** The middle of the room: a good default to suggest. */
export const DEFAULT_SEAT_ID = "G9";

export const eyePosition = (s: Seat) => ({ x: s.x, y: s.y + EYE_HEIGHT, z: s.z });

const deg = (rad: number) => (rad * 180) / Math.PI;

export type Viewing = {
  /** How wide the screen looks from here, in degrees of your field of view. */
  screenAngle: number;
  /** How far round to the side you sit, in degrees from straight on. */
  offAxis: number;
  /** How far you look up (+) or down (-) to the middle of the screen, in degrees. */
  tilt: number;
  distance: number;
  verdict: { title: string; body: string };
};

/** What the screen looks like from a seat, in numbers and in plain words. */
export function viewingFrom(s: Seat): Viewing {
  const eye = eyePosition(s);
  const half = SCREEN.width / 2;
  const screenAngle = deg(Math.atan((half - eye.x) / eye.z) + Math.atan((half + eye.x) / eye.z));
  const offAxis = deg(Math.atan(Math.abs(eye.x) / eye.z));
  const tilt = deg(Math.atan((SCREEN_CENTER_Y - eye.y) / eye.z));
  const distance = Math.hypot(eye.x, eye.y - SCREEN_CENTER_Y, eye.z);

  let verdict: Viewing["verdict"];
  if (screenAngle > 62) {
    verdict = { title: "Right up close", body: "The screen spills past the edges of your view. You'll turn your head to follow the action." };
  } else if (screenAngle >= 38) {
    verdict = { title: "Fully immersed", body: "The screen fills most of what you see, without making you turn your head. The sweet spot for big films." };
  } else if (screenAngle >= 30) {
    verdict = { title: "Comfortable", body: "You take in the whole picture at once, with room around it. Easy on the eyes for long films." };
  } else {
    verdict = { title: "Far back", body: "The whole room is in view and the screen feels smaller, like a large TV across the room." };
  }
  if (offAxis > 16) {
    verdict = {
      title: `${verdict.title}, from the side`,
      body: `${verdict.body} You're ${Math.round(offAxis)}° off centre, so the picture looks slightly stretched towards the far edge.`,
    };
  }
  if (tilt > 14) {
    verdict = { ...verdict, body: `${verdict.body} You'll look up at the screen.` };
  }
  return { screenAngle, offAxis, tilt, distance, verdict };
}
