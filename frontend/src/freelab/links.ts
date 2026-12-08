/*
This file puts the threads and springs of a free lab into the physics when an experiment starts (FreeScene.run), and says
where they are tied: to the top of an object (its middle at its full height), to the high end of an incline, or under the
end of the arm of a stand. A stand is fixed to the table, so a thread from it is tied to "the stand" of the engine; a body
hanging alone on such a thread is swung by the exact model of the engine (`precise`), which hands it over to the engine as
soon as it touches something or the thread goes slack.
A thread over a pulley is the ideal pulley of the engine (`pulley`): its wheel is where the pulley object stands, its axle
along the z axis of it. A hinge pins an object near its top under the top of another (the end of the arm of a stand), with
an axle along the z axis of that other object: the top of the object hangs 10 mm under the arm, the axle goes through it
5 mm under its top, so it turns without rubbing on the arm. On a stand the exact model swings it.
Edit this file when a new kind of link comes to the free lab, or when the points they are tied to change.
*/

import * as THREE from "three";
import { PULLEY_WHEEL, pulleyCentre, standHook } from "../lab3d/catalog";
import { hinge, type Link, precise, pulley, spring, thread } from "../lab3d/joints";
import { type LabBody, MM } from "../lab3d/LabBody";
import type { LabWorld } from "../lab3d/LabWorld";
import type { FreeLink, FreeObject } from "./layout";

/** Where a link is tied to the object, in the frame of its body (m). */
export function hookLocal(object: FreeObject, body: LabBody): THREE.Vector3 {
  if (object.kind === "stand") return new THREE.Vector3(...standHook(object.size[0])).multiplyScalar(MM);
  if (object.kind === "incline") return new THREE.Vector3((object.size[1] / 2) * MM, body.spec.height * MM, 0);
  return new THREE.Vector3(0, body.spec.height * MM, 0);
}

/** The wheel of a pulley object now: its centre (m), radius (m) and axle (unit vector) in the scene. */
export function wheelOf(object: FreeObject, body: LabBody): { centre: THREE.Vector3; radius: number; axis: THREE.Vector3 } {
  return {
    centre: body.toWorld(new THREE.Vector3(...pulleyCentre(object.size[0])).multiplyScalar(MM)),
    radius: PULLEY_WHEEL.radius * MM,
    axis: new THREE.Vector3(0, 0, 1).applyQuaternion(body.quaternion),
  };
}

/** How a hinge hangs an object: its top this far under the top of the other, the axle this far under its own top (m). */
export const HINGE = { gap: 0.01, pin: 0.005 };

/** Where the axle of a hinge to this object is, in the scene (m). */
export function hingePin(object: FreeObject, body: LabBody): THREE.Vector3 {
  return hookWorld(object, body).add(new THREE.Vector3(0, -(HINGE.gap + HINGE.pin), 0));
}

/** The axle of a hinge at the top of this object: its z axis in the scene. */
export function hingeAxis(body: LabBody): THREE.Vector3 {
  return new THREE.Vector3(0, 0, 1).applyQuaternion(body.quaternion);
}

/** Where a link is tied to the object now, in the scene (m). */
export function hookWorld(object: FreeObject, body: LabBody): THREE.Vector3 {
  return body.toWorld(hookLocal(object, body));
}

/**
Puts the links into the world. `find` gives the object and its body by id. Returns what was added, to take it out again
when the experiment is brought back to the start. Links between two fixed objects (two stands) do nothing and are skipped.
*/
export function addLinks(lab: LabWorld, links: FreeLink[], find: (id: string) => { object: FreeObject; body: LabBody } | null): Link[] {
  const added: Link[] = [];
  for (const link of links) {
    let one = find(link.a);
    let two = find(link.b);
    if (!one || !two) continue;
    if (one.body.spec.fixed && two.body.spec.fixed) continue;
    if (link.kind === "pulley") {
      const wheel = link.via ? find(link.via) : null;
      if (!wheel) continue;
      const { centre, radius, axis } = wheelOf(wheel.object, wheel.body);
      added.push(pulley(lab, centre, radius, axis, one.body, hookWorld(one.object, one.body), two.body, hookWorld(two.object, two.body), link.length * MM));
      continue;
    }
    if (link.kind === "hinge") {
      // a swings, pinned by its top to the top of b (b may be a stand: then it is "the stand" of the engine).
      if (one.body.spec.fixed) continue;
      const at = hingePin(two.object, two.body);
      const other = two.body.spec.fixed ? null : two.body;
      const joint = hinge(lab, one.body, at, hingeAxis(two.body), other);
      added.push(joint);
      if (other === null) added.push(precise(lab, joint));
      continue;
    }
    // The engine moves the first body: a fixed one goes second, as "the stand".
    if (one.body.spec.fixed) [one, two] = [two, one];
    const at = hookWorld(one.object, one.body);
    const to = hookWorld(two.object, two.body);
    const other = two.body.spec.fixed ? null : two.body;
    if (link.kind === "thread") {
      const joint = thread(lab, one.body, at, other, to, link.length * MM);
      added.push(joint);
      if (other === null) added.push(precise(lab, joint));
    } else {
      added.push(spring(lab, one.body, at, other, to, link.k, { rest: link.length * MM }));
    }
  }
  return added;
}

/** Takes the links added by addLinks out of the world again. */
export function removeLinks(lab: LabWorld, added: Link[]): void {
  for (const link of added) {
    if ("remove" in link && typeof link.remove === "function") link.remove();
    else lab.unlink(link);
  }
}
