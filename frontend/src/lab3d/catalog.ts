/*
This file is the catalogue of the objects of the free lab: a ball, a block, a cylinder, a slotted weight and an incline,
each of a real material. A material gives the density (the mass is density × volume, nothing is typed by hand), the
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
import { hullVolume, LabBody, MM, NO_DAMPING, SURFACES, type Part, type Surface, type V3 } from "./LabBody";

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
  else if (part.kind === "cylinder") geometry = new THREE.CylinderGeometry(part.radius * MM, part.radius * MM, part.height * MM, 48);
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

/** A solid cylinder of the diameter and height (mm), standing. */
export function cylinder(material: MaterialId, diameter: number, height: number): LabBody {
  const m = MATERIALS[material];
  const r = diameter / 2;
  const mass = Math.PI * r * r * height * perMm3(m);
  return make(`cylinder-${material}-${diameter}x${height}`, [{ kind: "cylinder", radius: r, height, at: [0, height / 2, 0], mass }], m, {
    height,
    surface: 2 * Math.PI * r * (r + height),
    drag: DRAG.cylinder,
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
  const volume = hullVolume(points);
  const height = size.length * Math.tan((size.angle * Math.PI) / 180);
  const slope = size.length / Math.cos((size.angle * Math.PI) / 180);
  const surface = size.length * size.width + slope * size.width + height * size.width + size.length * height;
  return make(`incline-${size.angle}`, [{ kind: "hull", points, mass: volume * perMm3(m) }], m, {
    height,
    surface,
    drag: DRAG.wedge,
    fixed: options.fixed ?? true,
  });
}
