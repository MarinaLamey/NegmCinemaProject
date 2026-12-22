import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape } from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Upholstery shapes, modelled the way cushions are made: two faces of fabric sewn together
 * round the edge and stuffed, so each is full in the middle and pulls in to a seam at the rim.
 */

type PillowOptions = {
  width: number;
  height: number;
  /** Thickness at the fullest point. */
  thickness: number;
  /** Stitched vertical channels on the front face (0 for a plain cushion). */
  channels?: number;
  /** How deep the stitching pulls the front in, as a share of the thickness. */
  channelDepth?: number;
  /** Squareness of the stuffing: higher keeps it full closer to the seam. */
  fullness?: number;
  /** Squareness of the outline's corners: 2 is an ellipse, higher is boxier. */
  corners?: number;
  /** Narrows the top, for rounded shoulders on a seat back (0 to 1). */
  shoulders?: number;
  segX?: number;
  segY?: number;
};

/**
 * A stuffed cushion in the x/y plane, front face towards -z (the screen), back face towards +z.
 * Both faces share their rim, so the mesh is closed and shades smoothly into the seam.
 */
export function pillow({
  width,
  height,
  thickness,
  channels = 0,
  channelDepth = 0.35,
  fullness = 4,
  corners = 5,
  shoulders = 0,
  segX = 24,
  segY = 28,
}: PillowOptions): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const row = segX + 1;
  for (const side of [-1, 1]) {
    const start = pos.length / 3;
    for (let j = 0; j <= segY; j++) {
      for (let i = 0; i <= segX; i++) {
        const ex = (i / segX) * 2 - 1;
        const ey = (j / segY) * 2 - 1;
        // Stuffing: full in the middle, falling to nothing at the seam.
        const fx = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(ex), fullness)), 1 / fullness);
        const fy = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(ey), fullness)), 1 / fullness);
        let half = (thickness / 2) * fx * fy;
        if (side < 0 && channels > 0) {
          // Stitch lines pull the front in between plump channels.
          const c = Math.abs(Math.sin(Math.PI * channels * (i / segX)));
          half *= 1 - channelDepth * (1 - Math.pow(c, 0.45));
        }
        // Round the square's corners into a squircle outline.
        const m = Math.max(Math.abs(ex), Math.abs(ey));
        const r = m === 0 ? 1 : m / Math.pow(Math.pow(Math.abs(ex), corners) + Math.pow(Math.abs(ey), corners), 1 / corners);
        const narrow = 1 - shoulders * Math.pow(Math.max(0, ey), 3);
        pos.push(ex * r * (width / 2) * narrow, ey * r * (height / 2), side * half);
      }
    }
    for (let j = 0; j < segY; j++) {
      for (let i = 0; i < segX; i++) {
        const a = start + j * row + i, b = a + 1, c = a + row, d = c + 1;
        // Wind each face so its normals point outwards.
        if (side < 0) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
    }
  }
  const raw = new BufferGeometry();
  raw.setAttribute("position", new Float32BufferAttribute(pos, 3));
  raw.setIndex(idx);
  // Weld the two faces along the rim into one closed cushion.
  const geo = mergeVertices(raw, 1e-6);
  raw.dispose();
  const p = geo.attributes.position;
  const uv: number[] = [];
  // About ten repeats a metre: a fine weave up close, not a visible mesh.
  for (let i = 0; i < p.count; i++) uv.push(p.getX(i) * 10, p.getY(i) * 10);
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * The upholstered side panel between two seats, seen from the side: a straight back edge,
 * a flat top under the armrest, and a front edge that sweeps down and in. Extruded across x.
 */
export function sideStandard(thickness = 0.06): BufferGeometry {
  const s = new Shape();
  // Shape coordinates: x is the seat's z (front is negative), y is height.
  s.moveTo(0.27, 0.02);
  s.lineTo(0.27, 0.6);
  s.quadraticCurveTo(0.27, 0.66, 0.21, 0.66);
  s.lineTo(-0.2, 0.66);
  s.quadraticCurveTo(-0.3, 0.66, -0.31, 0.56);
  s.quadraticCurveTo(-0.34, 0.3, -0.26, 0.06);
  s.quadraticCurveTo(-0.24, 0.02, -0.19, 0.02);
  s.lineTo(0.27, 0.02);
  const geo = new ExtrudeGeometry(s, { depth: thickness, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 6 });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateY(-Math.PI / 2); // shape x becomes the seat's z; the extrusion runs across x
  return geo;
}
