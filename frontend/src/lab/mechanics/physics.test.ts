/* Analytical checks for mechanics forces and integration. Edit with physics.ts; copy for a new model. */
import { describe, expect, it } from "vitest";
import { MechanicsMotion, SpringLoad, PulleyMotion, PulleySystem, CartMotion, BallMotion, RubberLoad, LeverMotion, pullStringTension, drivingForce, leverTorque, pulleyAcceleration, STANDARD_GRAVITY } from "./physics";

const base = { mass: 1, angle: 0, staticFriction: 0, kineticFriction: 0 };
describe("mechanics physics", () => {
  it("integrates constant acceleration and is independent of frame partition", () => {
    const a = new MechanicsMotion({ ...base, appliedForce: 2 });
    const b = new MechanicsMotion({ ...base, appliedForce: 2 });
    for (let i = 0; i < 60; i++) a.step(1 / 60);
    for (let i = 0; i < 100; i++) b.step(0.01);
    expect(a.state.velocity).toBeCloseTo(2, 8);
    expect(a.state.position).toBeCloseTo(1, 2);
    expect(a.state.position).toBeCloseTo(b.state.position, 10);
  });
  it("holds under static friction and slides under gravity on a steep incline", () => {
    const held = new MechanicsMotion({ ...base, angle: 0.2, staticFriction: 0.3, kineticFriction: 0.2 });
    held.step(1);
    expect(held.state.position).toBe(0);
    const sliding = new MechanicsMotion({ ...base, angle: 0.5, staticFriction: 0.3, kineticFriction: 0.2 });
    sliding.step(1);
    expect(sliding.state.velocity).toBeCloseTo(-STANDARD_GRAVITY * (Math.sin(0.5) - 0.2 * Math.cos(0.5)), 8);
  });
  it("stops without friction reversing a sliding body", () => {
    const motion = new MechanicsMotion({ ...base, staticFriction: 0.5, kineticFriction: 0.4 }, { velocity: 1 });
    motion.step(2);
    expect(motion.state.velocity).toBe(0);
    expect(motion.state.position).toBeGreaterThan(0);
  });
  it("uses Hooke's law and damping and approaches spring equilibrium", () => {
    const c = { ...base, appliedForce: 2, spring: { stiffness: 10, restPosition: 0, damping: 2 } };
    expect(drivingForce(c, 0.2, 0)).toBeCloseTo(0, 10);
    const motion = new MechanicsMotion(c);
    motion.step(10);
    expect(motion.state.position).toBeCloseTo(0.2, 3);
  });
  it("approximately conserves spring energy without damping", () => {
    const motion = new MechanicsMotion({ ...base, spring: { stiffness: 4, restPosition: 0, damping: 0 } }, { position: 0.3 });
    const initialEnergy = 0.5 * 4 * 0.3 ** 2;
    motion.step(20);
    const { position, velocity } = motion.state;
    const energy = 0.5 * velocity ** 2 + 0.5 * 4 * position ** 2;
    expect(Math.abs(energy - initialEnergy) / initialEnergy).toBeLessThan(0.01);
  });
  it("converges toward the analytical spring solution at a fixed simulation step", () => {
    const motion = new MechanicsMotion({ ...base, spring: { stiffness: 4, restPosition: 0, damping: 0 } }, { position: 0.3 });
    motion.step(1);
    expect(motion.state.position).toBeCloseTo(0.3 * Math.cos(2), 2);
    expect(motion.state.velocity).toBeCloseTo(-0.6 * Math.sin(2), 2);
  });
  it("matches ideal pulley and lever formulas", () => {
    expect(pulleyAcceleration(1, 2)).toBeCloseTo(STANDARD_GRAVITY / 3, 10);
    expect(pulleyAcceleration(2, 1)).toBeCloseTo(-STANDARD_GRAVITY / 3, 10);
    expect(leverTorque(5, 2)).toBeCloseTo(10, 10);
    expect(leverTorque(5, 2, 0)).toBe(0);
  });
  it("simulates a hanging spring approaching its static extension", () => {
    const spring = new SpringLoad(1, 20, 5);
    spring.step(10);
    expect(spring.state.position).toBeCloseTo(STANDARD_GRAVITY / 20, 3);
  });
  it("simulates pulley rotational inertia and balanced masses", () => {
    const pulley = new PulleyMotion({ mass1: 1, mass2: 2, radius: 0.1, inertia: 0.01, damping: 0 });
    pulley.step(1);
    expect(pulley.state.velocity).toBeCloseTo(STANDARD_GRAVITY / 4, 8);
    const balanced = new PulleyMotion({ mass1: 1, mass2: 1, radius: 0.1, inertia: 0, damping: 0 });
    balanced.step(1);
    expect(balanced.state.position).toBe(0);
  });
  it("balances equal lever moments and responds to unequal arms", () => {
    const balanced = new LeverMotion({ mass1: 2, mass2: 1, arm1: 0.5, arm2: 1, inertia: 0.1, damping: 0 });
    balanced.step(1);
    expect(balanced.state.position).toBe(0);
    const unbalanced = new LeverMotion({ mass1: 1, mass2: 2, arm1: 1, arm2: 1, inertia: 0, damping: 0 });
    unbalanced.step(0.1);
    expect(unbalanced.state.velocity).toBeLessThan(0);
  });
  it("keeps a block within declared hard stops and prevents motion into them", () => {
    const body = new MechanicsMotion({ ...base, appliedForce: 4, minPosition: 0, maxPosition: 0.5 });
    body.step(2);
    expect(body.state.position).toBe(0.5);
    expect(body.state.velocity).toBe(0);
    body.step(1);
    expect(body.state.position).toBe(0.5);
  });
  it("approximately conserves pulley and lever energy without damping", () => {
    const p = new PulleyMotion({ mass1: 1, mass2: 2, radius: 0.1, inertia: 0.01, damping: 0 });
    p.step(1);
    const kinetic = 0.5 * (3 + 0.01 / 0.1 ** 2) * p.state.velocity ** 2;
    const potentialLost = STANDARD_GRAVITY * p.state.position;
    expect(Math.abs(kinetic - potentialLost) / potentialLost).toBeLessThan(0.01);
    const l = new LeverMotion({ mass1: 1, mass2: 2, arm1: 1, arm2: 1, inertia: 0.2, damping: 0 });
    l.step(1);
    const leverEnergy = 0.5 * 3.2 * l.state.velocity ** 2 + STANDARD_GRAVITY * Math.sin(l.state.position);
    expect(Math.abs(leverEnergy)).toBeLessThan(0.05);
  });
  it("models fixed and movable pulley mass and rope displacement ratios", () => {
    const fixed = new PulleySystem({ counterweight: 2, load: 1, ratio: 1, radius: .1, inertia: 0, damping: 0 });
    fixed.step(1);
    expect(fixed.state.velocity).toBeCloseTo(STANDARD_GRAVITY / 3, 8);
    const balanced = new PulleySystem({ counterweight: 1, load: 2, ratio: 2, radius: .1, inertia: 0, damping: 0 });
    balanced.step(1);
    expect(balanced.state.position).toBe(0);
    const moving = new PulleySystem({ counterweight: 2, load: 2, ratio: 2, radius: .1, inertia: 0, damping: 0 });
    moving.step(1);
    expect(moving.state.velocity).toBeCloseTo(STANDARD_GRAVITY / 2.5, 8);
  });
  it("accounts for wheel rotational inertia on an incline", () => {
    const cart = new CartMotion({ mass: 1, wheelInertia: .001, wheelRadius: .1, wheels: 4, angle: .2, rollingResistance: 0, drag: 0, appliedForce: 0, trackLength: 100 });
    cart.step(1);
    expect(cart.state.velocity).toBeCloseTo(-STANDARD_GRAVITY * Math.sin(.2) / 1.4, 8);
  });
  it("holds a cart against rolling resistance and stops at track ends", () => {
    const config = { mass: 1, wheelInertia: 0, wheelRadius: .1, wheels: 4, angle: 0, rollingResistance: .1, drag: 0, appliedForce: .5, trackLength: 1 };
    const held = new CartMotion(config);
    held.step(1);
    expect(held.state.position).toBe(0);
    const pushed = new CartMotion({ ...config, appliedForce: 5 });
    pushed.step(2);
    expect(pushed.state.position).toBe(.5);
    expect(pushed.state.velocity).toBe(0);
  });
  it("lets a slack rubber cord fall without pushing and pulls only when stretched", () => {
    const rubber = new RubberLoad(1, 20, 1, { position: -.1 });
    expect(rubber.tension()).toBe(0);
    rubber.step(.05);
    expect(rubber.state.velocity).toBeCloseTo(STANDARD_GRAVITY * .05, 8);
    const stretched = new RubberLoad(1, 20, 1, { position: .2 });
    expect(stretched.tension()).toBeCloseTo(4);
    const retracting = new RubberLoad(1, 20, 10, { position: .1, velocity: -1 });
    expect(retracting.tension()).toBe(0);
  });
  it("rolls a solid sphere at 5/7 of the frictionless sliding acceleration", () => {
    const ball = new BallMotion({ mass: 1, radius: .05, angle: .2, staticFriction: 1, rollingResistance: 0, drag: 0, trackLength: 100 });
    ball.step(1);
    expect(ball.state.velocity).toBeCloseTo(-5 / 7 * STANDARD_GRAVITY * Math.sin(.2), 8);
    expect(() => new BallMotion({ mass: 1, radius: .05, angle: .2, staticFriction: 0, rollingResistance: 0, drag: 0, trackLength: 1 })).toThrow();
  });
  it("reports tension only for a connected, pulled ideal string", () => {
    expect(pullStringTension(3, true)).toBe(3);
    expect(pullStringTension(3, false)).toBe(0);
    expect(pullStringTension(-3, true)).toBe(0);
  });
  it("rejects invalid physical parameters and time", () => {
    expect(() => new MechanicsMotion({ ...base, mass: 0 })).toThrow();
    expect(() => new MechanicsMotion(base).step(Infinity)).toThrow();
  });
});
