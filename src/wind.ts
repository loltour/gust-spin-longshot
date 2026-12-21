// The wind of a spin: dust and grit that a spin picks up and whirls round Link. Each piece circles a centre of
// its own, which drifts a little his way and stops, so what he picked up stays behind him as he moves on.

import game from "longshot/game";
import gfx from "longshot/gfx";
import log from "longshot/log";
import type { Model, Vec3, WorldShape } from "longshot";

type Kind = {
  rate: number; // pieces a second of the spin
  life: [number, number]; // seconds
  radius: [number, number]; // m from Link it starts at
  out: number; // m/s outward as it starts
  turn: [number, number]; // radians/s round its centre as it starts
  rise: [number, number]; // m/s up as it starts
  fall: number; // m/s2 down
  colors: readonly string[]; // #rrggbb; unlit, so a middle tone that suits both daylight and the dark
};

const DUST: Kind = {
  rate: 100, life: [0.55, 1.05], radius: [0.4, 1.4], out: 1.8, turn: [4, 7], rise: [0.3, 1.1], fall: 0,
  colors: ["#aea490", "#a69e8e", "#b8b2a6"],
};
const GRIT: Kind = {
  rate: 40, life: [0.5, 0.9], radius: [0.4, 1.1], out: 2.6, turn: [6, 11], rise: [1.5, 3.2], fall: 9,
  colors: ["#6e5c44", "#584835", "#807157"],
};
const DUST_SIZES = [0.55, 0.8, 1.05, 1.35]; // m; a billboard keeps the size it was made with
const DUST_ALPHA = 0.48;
const SLOW = 2.2; // how fast the turning, the push outward and the drift die down, 1/s
const DRIFT = 0.45; // of Link's own speed, as a piece starts
const MOST = 160; // pieces at once

type Piece = {
  shape: WorldShape; kind: Kind; color: string; age: number; life: number;
  cx: number; cz: number; vx: number; vz: number; // its centre and that one's drift
  angle: number; turn: number; radius: number; out: number;
  y: number; vy: number; ground: number;
  scale: number;
};

let pieces: Piece[] = [];
// Shapes of pieces that are gone, unseen until a new piece takes them: making one costs far more than moving it
const spare = new Map<Kind, WorldShape[]>([[DUST, []], [GRIT, []]]);
let grit: Model | null = null;
const due = new Map<Kind, number>(); // the part of a piece left over from the last frame

gfx.model("fx/grit.glb").then((g) => {
  grit = g;
}).catch((e) => log.warn(`wind: no grit: ${e instanceof Error ? e.message : String(e)}`));

const between = ([a, b]: readonly [number, number]) => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)] as T;
const alpha = (a: number) => Math.round(Math.min(Math.max(a, 0), 1) * 255).toString(16).padStart(2, "0");
const place = (p: Piece): Vec3 => ({ x: p.cx + Math.sin(p.angle) * p.radius, y: p.y, z: p.cz + Math.cos(p.angle) * p.radius });

function add(kind: Kind, at: Vec3, velocity: { x: number; z: number }, way: number): void {
  if (pieces.length >= MOST || (kind === GRIT && !grit))
    return;
  const angle = Math.random() * Math.PI * 2;
  const radius = between(kind.radius);
  const start = { x: at.x + Math.sin(angle) * radius, y: at.y + Math.random() * 0.25, z: at.z + Math.cos(angle) * radius };
  const color = pick(kind.colors);
  const scale = 0.7 + Math.random() * 0.7;
  let shape = spare.get(kind)?.pop();
  if (shape) {
    shape.moveTo(start);
    if (kind === GRIT) {
      shape.setScale(scale);
      shape.setStyle({ color });
    }
  } else {
    shape = kind === DUST || !grit
      ? gfx.world.billboard(start, { image: "fx/dust.png", size: pick(DUST_SIZES), color: `${color}00` })
      : gfx.world.model(grit, start, { scale, color, yaw: Math.random() * 360, pitch: Math.random() * 360 });
  }
  pieces.push({
    shape, kind, color, scale, angle, radius, age: 0, life: between(kind.life),
    cx: at.x, cz: at.z, vx: velocity.x * DRIFT, vz: velocity.z * DRIFT,
    turn: between(kind.turn) * way, out: kind.out * (0.6 + Math.random() * 0.8),
    y: start.y, vy: between(kind.rise), ground: at.y,
  });
}

/** A frame of a spin at `at` (Link's feet), moving at `velocity`; way: 1 as his yaw grows, -1 the other way. */
export function pickUp(at: Vec3, velocity: { x: number; z: number }, way: number, dt: number): void {
  for (const kind of [DUST, GRIT]) {
    let n = (due.get(kind) ?? 0) + kind.rate * dt;
    for (; n >= 1; n--)
      add(kind, at, velocity, way);
    due.set(kind, n);
  }
}

/** Moves what the spins picked up, every frame. */
export function blow(dt: number): void {
  if (!pieces.length || game.state().mode === "paused")
    return;
  const slow = Math.exp(-SLOW * dt);
  pieces = pieces.filter((p) => {
    p.age += dt;
    if (p.age >= p.life) {
      if (p.kind === DUST)
        p.shape.setStyle({ color: `${p.color}00` });
      else
        p.shape.setScale(0.001);
      spare.get(p.kind)?.push(p.shape);
      return false;
    }
    p.cx += p.vx * dt;
    p.cz += p.vz * dt;
    p.angle += p.turn * dt;
    p.radius += p.out * dt;
    p.y = Math.max(p.y + p.vy * dt, p.ground);
    p.vy -= p.kind.fall * dt;
    p.vx *= slow;
    p.vz *= slow;
    p.turn *= slow;
    p.out *= slow;
    p.shape.moveTo(place(p));
    const left = 1 - p.age / p.life;
    if (p.kind === DUST) {
      p.shape.setStyle({ color: p.color + alpha(DUST_ALPHA * Math.min(p.age / 0.08, 1) * left) });
    } else if (left < 0.25) {
      p.shape.setScale(Math.max(p.scale * left * 4, 0.001));
    }
    return true;
  });
}
