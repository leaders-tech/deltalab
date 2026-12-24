/*
This file is the catalogue of the objects of the free lab: a ball, a block, a cylinder (standing or lying), a tube, a
cone, a triangular prism, a slotted weight, an incline and a stand (a rod with an arm to hang threads and springs from), a
pulley on a rod (a wheel to hang a thread over), a glass beaker of water (Vessel.ts: bodies in it float or sink by
Archimedes), each of a real material. A material gives the density (the mass is density × volume, nothing is typed by hand), the
friction and the bounce, and the look. Every object is a LabBody (LabBody.ts) with its picture; the engine has no damping
of its own for them (NO_DAMPING): they are slowed only by the real air drag F = ½ρC·A·v² (LabWorld.ts), friction and
water. The area A of a body is the mean area it shows to the air from all sides, a quarter of its surface (Cauchy's
formula for a convex body; πr² for a ball).
The friction coefficients and rolling lengths are typical textbook values for dry surfaces; the mean of the two surfaces
is taken.
Edit this file when a new kind of object or a new material comes to the free lab; add its test to catalog.test.ts.
Copy an entry of the catalogue for a new object.
*/

import * as THREE from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { ring } from "./fluid";
import { LabBody, latheWall, MM, NO_DAMPING, SURFACES, type Part, type Surface, type V3 } from "./LabBody";
import { glassMaterial } from "./materials";
import { Vessel } from "./Vessel";

export type Material = {
  /** kg/m³ */
  density: number;
  surface: Surface;
  color: number;
  roughness: number;
  metalness: number;
};

export const MATERIALS = {
  steel: { density: 7850, surface: { friction: 0.4, restitution: 0.6, rolling: 0.00003 }, color: 0xb8bec4, roughness: 0.25, metalness: 0.9 },
  brass: { density: 8500, surface: { friction: 0.4, restitution: 0.5, rolling: 0.00003 }, color: 0xc9a54a, roughness: 0.3, metalness: 0.9 },
  aluminium: { density: 2700, surface: { friction: 0.4, restitution: 0.45, rolling: 0.00005 }, color: 0xd5d9dd, roughness: 0.35, metalness: 0.8 },
  wood: { density: 700, surface: SURFACES.wood, color: 0xc89a62, roughness: 0.75, metalness: 0 },
  plastic: { density: 1050, surface: SURFACES.plastic, color: 0x3d7ab8, roughness: 0.5, metalness: 0 },
  rubber: { density: 1100, surface: SURFACES.rubber, color: 0x2b2b2b, roughness: 0.9, metalness: 0 },
  glass: { density: 2500, surface: SURFACES.glass, color: 0xdfeef3, roughness: 0.05, metalness: 0 },
} satisfies Record<string, Material>;

export type MaterialId = keyof typeof MATERIALS;

/** Drag coefficients at the speeds of a lab table (Reynolds numbers 10³–10⁵). */
const DRAG = { ball: 0.47, cylinder: 0.9, block: 1.05, wedge: 1.0 };

/** The density of a material, kg/mm³ (sizes are in mm). */
const perMm3 = (material: Material): number => material.density * MM * MM * MM;

function look(material: Material): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: material.color, roughness: material.roughness, metalness: material.metalness });
}

/** The picture of a part (metres). */
function partMesh(part: Part, material: THREE.Material): THREE.Mesh {
  let geometry: THREE.BufferGeometry;
  if (part.kind === "box") geometry = new THREE.BoxGeometry(part.size[0] * MM, part.size[1] * MM, part.size[2] * MM);
  else if (part.kind === "cylinder" && part.hollow) {
    // A tube: its wall turned about the axis.
    const [ri, ro, h] = [part.hollow * MM, part.radius * MM, (part.height / 2) * MM];
    geometry = new THREE.LatheGeometry([new THREE.Vector2(ri, -h), new THREE.Vector2(ro, -h), new THREE.Vector2(ro, h), new THREE.Vector2(ri, h), new THREE.Vector2(ri, -h)], 48);
  } else if (part.kind === "cylinder") geometry = new THREE.CylinderGeometry(part.radius * MM, part.radius * MM, part.height * MM, 48);
  else if (part.kind === "ball") geometry = new THREE.SphereGeometry(part.radius * MM, 40, 24);
  else geometry = new ConvexGeometry(part.points.map(([x, y, z]) => new THREE.Vector3(x * MM, y * MM, z * MM)));
  const mesh = new THREE.Mesh(geometry, material);
  if (part.kind !== "hull") {
    const [x, y, z] = part.at ?? [0, 0, 0];
    mesh.position.set(x * MM, y * MM, z * MM);
  }
  if ((part.kind === "box" || part.kind === "cylinder") && part.turn) mesh.rotation.set(...part.turn);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A body of the free lab from its parts: no damping by the engine, air drag by its surface, the picture built. */
function make(
  name: string,
  parts: Part[],
  material: Material,
  options: { height: number; surface: number; drag: number; fixed?: boolean; ccd?: boolean },
): LabBody {
  const body = new LabBody({
    name,
    parts,
    surface: material.surface,
    height: options.height,
    lift: 15,
    fixed: options.fixed,
    ccd: options.ccd,
    damping: NO_DAMPING,
    air: { drag: options.drag, area: options.surface / 4 },
  });
  const paint = look(material);
  for (const part of parts) body.group.add(partMesh(part, paint));
  return body;
}

/** A solid ball of the diameter (mm). */
export function ball(material: MaterialId, diameter: number): LabBody {
  const m = MATERIALS[material];
  const r = diameter / 2;
  const mass = (4 / 3) * Math.PI * r ** 3 * perMm3(m);
  return make(`ball-${material}-${diameter}`, [{ kind: "ball", radius: r, at: [0, r, 0], mass }], m, {
    height: diameter,
    surface: 4 * Math.PI * r * r,
    drag: DRAG.ball,
    ccd: diameter < 20,
  });
}

/** A rectangular block w × h × d (mm), lying on its w × d face. */
export function block(material: MaterialId, size: V3): LabBody {
  const m = MATERIALS[material];
  const [w, h, d] = size;
  const mass = w * h * d * perMm3(m);
  return make(`block-${material}-${w}x${h}x${d}`, [{ kind: "box", size, at: [0, h / 2, 0], mass }], m, {
    height: h,
    surface: 2 * (w * h + h * d + w * d),
    drag: DRAG.block,
    ccd: Math.min(w, h, d) < 8,
  });
}

/** A solid cylinder of the diameter and height (mm), standing; or lying on its side, its axis along x (it rolls). */
export function cylinder(material: MaterialId, diameter: number, height: number, lying = false): LabBody {
  const m = MATERIALS[material];
  const r = diameter / 2;
  const mass = Math.PI * r * r * height * perMm3(m);
  const part: Part = lying
    ? { kind: "cylinder", radius: r, height, at: [0, r, 0], turn: [0, 0, Math.PI / 2], mass, plain: true }
    : { kind: "cylinder", radius: r, height, at: [0, height / 2, 0], mass };
  return make(`cylinder-${material}-${diameter}x${height}${lying ? "-lying" : ""}`, [part], m, {
    height: lying ? diameter : height,
    surface: 2 * Math.PI * r * (r + height),
    drag: DRAG.cylinder,
  });
}

/** A tube (a hollow cylinder) of the outer diameter, the length and the wall (mm), standing or lying (its axis along x). */
export function tube(material: MaterialId, diameter: number, length: number, wall: number, lying = false): LabBody {
  const m = MATERIALS[material];
  const r = diameter / 2;
  const inner = Math.max(0.5, r - wall);
  const mass = Math.PI * (r * r - inner * inner) * length * perMm3(m);
  const part: Part = lying
    ? { kind: "cylinder", radius: r, height: length, at: [0, r, 0], turn: [0, 0, Math.PI / 2], mass, hollow: inner }
    : { kind: "cylinder", radius: r, height: length, at: [0, length / 2, 0], mass, hollow: inner };
  return make(`tube-${material}-${diameter}x${length}x${wall}${lying ? "-lying" : ""}`, [part], m, {
    height: lying ? diameter : length,
    surface: 2 * Math.PI * (r + inner) * length + 2 * Math.PI * (r * r - inner * inner),
    drag: DRAG.cylinder,
  });
}

/** A cone of the base diameter and the height (mm), standing on its base. */
export function cone(material: MaterialId, diameter: number, height: number): LabBody {
  const m = MATERIALS[material];
  const r = diameter / 2;
  const points: V3[] = [[0, height, 0]];
  for (let i = 0; i < 48; i += 1) points.push([r * Math.cos((i / 48) * Math.PI * 2), 0, r * Math.sin((i / 48) * Math.PI * 2)]);
  // The pyramid on the polygon of these points.
  const base = 24 * r * r * Math.sin(Math.PI / 24);
  const mass = ((base * height) / 3) * perMm3(m);
  return make(`cone-${material}-${diameter}x${height}`, [{ kind: "hull", points, mass }], m, {
    height,
    surface: Math.PI * r * (r + Math.hypot(r, height)),
    drag: DRAG.wedge,
  });
}

/** A triangular prism lying on a face: its triangle (base and height, mm) across x–y, its length along z. */
export function prism(material: MaterialId, base: number, height: number, length: number): LabBody {
  const m = MATERIALS[material];
  const [x, z] = [base / 2, length / 2];
  const points: V3[] = [
    [-x, 0, -z],
    [x, 0, -z],
    [0, height, -z],
    [-x, 0, z],
    [x, 0, z],
    [0, height, z],
  ];
  const mass = 0.5 * base * height * length * perMm3(m);
  const side = Math.hypot(x, height);
  return make(`prism-${material}-${base}x${height}x${length}`, [{ kind: "hull", points, mass }], m, {
    height,
    surface: base * height + (base + 2 * side) * length,
    drag: DRAG.wedge,
  });
}

/** The diameter of the weights of a school set, mm: a brass cylinder, its height follows from its mass. */
export const WEIGHT_DIAMETER = 25;

/** A school brass weight of the mass (g): a cylinder 25 mm across. */
export function weight(grams: number): LabBody {
  const m = MATERIALS.brass;
  const r = WEIGHT_DIAMETER / 2;
  const height = grams / 1000 / (Math.PI * r * r * perMm3(m));
  const body = cylinder("brass", WEIGHT_DIAMETER, height);
  body.group.name = `weight-${grams}`;
  return body;
}

/** The incline: a solid wedge, its slope rising along +x from the low edge at x = −length/2. Sizes in mm, angle in degrees. */
export type InclineSize = { angle: number; length: number; width: number };

/** The corners of the wedge of an incline (mm, frame of the body). */
export function wedgePoints({ angle, length, width }: InclineSize): V3[] {
  const height = length * Math.tan((angle * Math.PI) / 180);
  const [x0, x1, z] = [-length / 2, length / 2, width / 2];
  return [
    [x0, 0, -z],
    [x0, 0, z],
    [x1, 0, -z],
    [x1, 0, z],
    [x1, height, -z],
    [x1, height, z],
  ];
}

/**
An incline of the angle (5°–60°). Fixed by default: screwed to the table, it never slides away under what rolls on it;
`fixed: false` makes it a heavy wedge that can be pushed.
*/
export function incline(size: InclineSize, options: { material?: MaterialId; fixed?: boolean } = {}): LabBody {
  if (size.angle < 5 || size.angle > 60) throw new Error("An incline is from 5° to 60°");
  const m = MATERIALS[options.material ?? "wood"];
  const points = wedgePoints(size);
  const height = size.length * Math.tan((size.angle * Math.PI) / 180);
  // Exact, and at once (counting the volume of a big wedge by samples took seconds).
  const volume = (size.length * height * size.width) / 2;
  const slope = size.length / Math.cos((size.angle * Math.PI) / 180);
  const surface = size.length * size.width + slope * size.width + height * size.width + size.length * height;
  return make(`incline-${size.angle}`, [{ kind: "hull", points, mass: volume * perMm3(m) }], m, {
    height,
    surface,
    drag: DRAG.wedge,
    fixed: options.fixed ?? true,
  });
}

/** The stand: a heavy base, a rod and an arm at its top, screwed to the table. Sizes in mm. */
const STAND = { base: [200, 12, 140] as const, rod: 6, arm: 220, rodAt: -80 };

/** Where a thread or a spring is tied to the stand of this height: under the end of its arm (mm, frame of the stand). */
export function standHook(height: number): V3 {
  return [STAND.rodAt + STAND.arm - 6, height - 12, 0];
}

/** A lab stand of the height (mm, 200–900): fixed to the table, threads and springs hang from the end of its arm. */
export function stand(height: number): LabBody {
  const m = MATERIALS.steel;
  const [bw, bh, bd] = STAND.base;
  const rodHeight = height - bh;
  const parts: Part[] = [
    { kind: "box", size: [bw, bh, bd], at: [0, bh / 2, 0], mass: bw * bh * bd * perMm3(m) },
    {
      kind: "cylinder",
      radius: STAND.rod,
      height: rodHeight,
      at: [STAND.rodAt, bh + rodHeight / 2, 0],
      mass: Math.PI * STAND.rod ** 2 * rodHeight * perMm3(m),
    },
    { kind: "box", size: [STAND.arm, 12, 12], at: [STAND.rodAt + STAND.arm / 2, height - 6, 0], mass: STAND.arm * 144 * perMm3(m) },
  ];
  return make(`stand-${height}`, parts, m, {
    height,
    surface: 2 * (bw * bd + bw * bh + bh * bd) + 2 * Math.PI * STAND.rod * rodHeight,
    drag: DRAG.block,
    fixed: true,
  });
}

/** The wheel of a pulley: its radius and thickness, mm. */
export const PULLEY_WHEEL = { radius: 25, thickness: 10 };

/** Where the axle of the pulley of this height is (mm, frame of the pulley): the wheel turns about the z axis of it. */
export function pulleyCentre(height: number): V3 {
  return [0, height - PULLEY_WHEEL.radius, 0];
}

/** A pulley (a fixed block) of the height (mm, 150–900): a small base, a rod and a wheel on top, screwed to the table. */
export function pulleyStand(height: number): LabBody {
  const m = MATERIALS.aluminium;
  const centre = pulleyCentre(height);
  const rodHeight = centre[1] - 8;
  const wheel = PULLEY_WHEEL;
  const parts: Part[] = [
    { kind: "box", size: [80, 8, 80], at: [0, 4, 0], mass: 80 * 8 * 80 * perMm3(m) },
    { kind: "cylinder", radius: 5, height: rodHeight, at: [0, 8 + rodHeight / 2, -wheel.thickness], mass: Math.PI * 25 * rodHeight * perMm3(m) },
    // The wheel stands upright: a cylinder turned so its axis is z.
    { kind: "cylinder", radius: wheel.radius, height: wheel.thickness, at: centre, turn: [Math.PI / 2, 0, 0], mass: Math.PI * wheel.radius ** 2 * wheel.thickness * perMm3(m) },
  ];
  return make(`pulley-${height}`, parts, m, { height, surface: 2 * 80 * 80 + 2 * Math.PI * 5 * rodHeight + 2 * Math.PI * wheel.radius * wheel.radius, drag: DRAG.block, fixed: true });
}

/** The glass of a beaker: the wall and the bottom, mm. */
export const BEAKER_GLASS = { wall: 4, bottom: 6 };

/** How much a beaker of this inside (diameter and height, mm) holds to the brim, ml. */
export function beakerCapacity(diameter: number, height: number): number {
  return (Math.PI * (diameter / 2) ** 2 * (height - BEAKER_GLASS.bottom)) / 1000;
}

/**
A tall glass beaker of the inner diameter and the height (mm) with this much water (ml, at most 95 % of the brim). It is
held on the table (fixed): bodies dropped or hung into it are pushed up by the water (LabWorld.ts), the level rises by the
volume under it, and water that rises over the rim runs down to the table.
*/
export function beaker(diameter: number, height: number, water: number): Vessel {
  const r = diameter / 2;
  const { wall, bottom } = BEAKER_GLASS;
  const inside = height - bottom;
  const glassMass = 2500 * MM * MM * MM * (Math.PI * (r + wall) ** 2 * bottom + Math.PI * ((r + wall) ** 2 - r * r) * inside);
  const parts: Part[] = [
    { kind: "cylinder", radius: r + wall, height: bottom, at: [0, bottom / 2, 0], mass: glassMass * 0.3, plain: true },
    ...latheWall(() => r, bottom, height, { bands: 6, sectors: Math.max(16, Math.round(diameter / 8)), mass: glassMass * 0.7, thick: wall }),
  ];
  const vessel = new Vessel({
    name: `beaker-${diameter}x${height}`,
    parts,
    surface: SURFACES.glass,
    height,
    lift: 15,
    fixed: true,
    damping: NO_DAMPING,
    interior: { height: inside, radius: () => r },
    bottom,
    wall,
    lips: ring(r, inside),
  });
  vessel.volume = Math.min(Math.max(water, 0), 0.95 * beakerCapacity(diameter, height));
  // Glass: the back faces first, then the water, then the front faces, so the water is seen through the glass.
  const outline = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2((r + wall) * MM, 0),
    new THREE.Vector2((r + wall) * MM, height * MM),
    new THREE.Vector2(r * MM, height * MM),
    new THREE.Vector2(r * MM, bottom * MM),
    new THREE.Vector2(0.001, bottom * MM),
  ];
  const geometry = new THREE.LatheGeometry(outline, 96);
  const back = new THREE.Mesh(geometry, glassMaterial(THREE.BackSide));
  const front = new THREE.Mesh(geometry, glassMaterial(THREE.FrontSide));
  back.renderOrder = 1;
  front.renderOrder = 4;
  vessel.group.add(back, front);
  return vessel;
}

