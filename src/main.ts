// Gust spin: while Link's spin attack plays he moves with the left stick, fast, like a gust of wind: a burst at the
// start that eases to a cruise, until his body stops turning. His own controls root him and set his velocity every frame,
// so the mod moves him itself (player.setPosition). That move is not swept, so each step is checked first with rays:
// one ahead at waist height for walls, one down at the new point for the ground he stands on there. A wall he meets at
// an angle he slides along, as he does walking: it is kept as a line his steps may not cross, with a ray to follow it.

import { animation } from "longshot/actors";
import camera from "longshot/camera";
import { flags, frame } from "longshot/game";
import { pad } from "longshot/input";
import log from "longshot/log";
import player from "longshot/player";
import { get } from "longshot/settings";
import { ray } from "longshot/world";
import type { RayHit, Vec3 } from "longshot";
import { blow, pickUp } from "./wind.ts";

// Link's body-slot state in every spin (quick, charged, fully charged), by the game's own name, read in a run: the
// other way round (Reverse) when the sword is on his other side, as after one attack or three
const SPINS: readonly (string | null)[] = ["ChargeAttack", "ChargeAttackReverse"];
// The Gift of Improved Spin, from the Great Fairy at Hyrule Castle: with it his spins are the magic ones
const GIFT = "IsGet.Item_FairyBless_MP";
// Only his voice's state tells the fully charged spin from the others
const FULL_VOICE = "VoiceChargeAttackFull";
// Seconds his body turns, from his spine's bone in a run; the animation goes on 0.7 s after, where he stands
const TURNS = 0.44;
const TURNS_FULL = 0.72;
const BURST = 14; // m/s as the spin starts (his run is 4.5 child, 5.4 adult)
const CRUISE = 9; // m/s it eases to
const EASE = 0.35; // seconds from burst to cruise
// The distance setting's options, in mod.toml's order: they scale his speed, so he still stops with his turns
const DISTANCES = [1, 1.25, 1.5, 2];
const BRAKE = 0.12; // seconds from cruise to a stop, the last of the turns
const DEADZONE = 0.2;
// state() shows a move some frames late, so the mod steps its own point; past this from where he is (and what he
// covers in LAG_FRAMES), something held him and the point starts again from him
const RESYNC = 0.4;
const LAG_FRAMES = 5;
const WAIST = 0.8; // m above his feet, for the wall ray
const RADIUS = 0.4; // m kept from a wall
const LOOK = 3; // steps ahead a wall is seen: two are under way before a ray's answer can turn him
const FEEL = 0.3; // m a wall he slides along may fall back before he is off it
const STEP_UP = 0.6; // m the ground may rise in a step
const DROP = 1.5; // m it may fall; below that he walks off a ledge and falls himself
const WALKABLE = 0.6; // the ground's normal.y at its steepest

let spinTime = -1; // seconds into the spin now; -1 outside one
let full = false; // this spin is the fully charged one
let scale = 0; // of his speed in this spin; 0 leaves the spin as the game has it
let at: Vec3 | null = null; // the last point he was moved to
// Where the newest step ends, its rays still out. A ray answers a frame later, and a step a frame is what keeps him
// from jittering, so each step starts from the last one's end before that one is known to be clear
let planned: Vec3 | null = null;
let chain = 0; // steps of an older chain are dropped
let walls: Wall[] = []; // what he slides along: one wall, or two in a corner

type Flat = { x: number; z: number };
// The way a wall faces (level, unit length), and how far along that he must stay
type Wall = Flat & { min: number };
type Slots = ReturnType<typeof animation>;
const playing = (slots: Slots, label: string) => slots?.find((s) => s.label === label)?.name ?? null;

// The left stick as a direction on the ground, along the camera's view; null at rest
function stickDirection(): Flat | null {
  const { x: sx, y: sy } = pad.state().left;
  const tilt = Math.hypot(sx, sy);
  const cam = camera.state();
  if (tilt < DEADZONE || !cam)
    return null;
  let fx = cam.target.x - cam.position.x;
  let fz = cam.target.z - cam.position.z;
  const flen = Math.hypot(fx, fz) || 1;
  fx /= flen;
  fz /= flen;
  // right of forward, y up
  const rx = -fz;
  const rz = fx;
  const k = Math.min(tilt, 1) / tilt;
  return { x: (fx * sy + rx * sx) * k, z: (fz * sy + rz * sx) * k };
}

const dot = (a: Flat, b: Flat) => a.x * b.x + a.z * b.z;
const lift = (v: Vec3, dy: number): Vec3 => ({ x: v.x, y: v.y + dy, z: v.z });

// Drops the steps still out; the next starts from `from`
function restart(from: Vec3 | null): void {
  chain++;
  at = planned = from;
}

function wallAt(hit: RayHit | null): Wall | null {
  const n = hit?.normal;
  const size = n ? Math.hypot(n.x, n.z) : 0;
  if (!hit?.hit || hit.inside || !n || size < 0.1)
    return null;
  const out = { x: n.x / size, z: n.z / size };
  return { ...out, min: dot(out, hit.position) + RADIUS };
}

// `to`, moved out of the walls he slides along; `from` in a corner too tight for that
function clear(from: Vec3, to: Vec3): Vec3 {
  let p = to;
  for (const w of walls) {
    const depth = Math.max(w.min - dot(w, p), 0);
    p = { x: p.x + w.x * depth, y: p.y, z: p.z + w.z * depth };
  }
  return walls.every((w) => dot(w, p) > w.min - 0.01) ? p : from;
}

// Moves him from `from` to `to` unless a wall is in the way, onto the ground there
async function step(from: Vec3, to: Vec3): Promise<void> {
  const mine = chain;
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const far = (length * LOOK + RADIUS) / length;
  const ahead = { x: from.x + (to.x - from.x) * far, y: to.y, z: from.z + (to.z - from.z) * far };
  const [front, ground, ...sides] = await Promise.all([
    ray(lift(from, WAIST), lift(ahead, WAIST), { characters: false }),
    ray(lift(to, STEP_UP), lift(to, -DROP), { characters: false }),
    ...walls.map((w) => {
      const reach = dot(w, to) - w.min + RADIUS + FEEL;
      return ray(lift(to, WAIST), { x: to.x - w.x * reach, y: to.y + WAIST, z: to.z - w.z * reach }, { characters: false });
    }),
  ]);
  if (mine !== chain)
    return;
  const met = wallAt(front);
  const beside = sides.map(wallAt).filter((w) => w !== null);
  // the wall ahead, and one beside him that is not that same wall
  walls = met ? [...beside.filter((w) => dot(w, met) < 0.95).slice(0, 1), met] : beside;
  const blocked = !front || !ground || (front.hit && front.distance < length + RADIUS)
    || (ground.hit && (ground.inside || (ground.normal?.y ?? 0) < WALKABLE));
  if (blocked) {
    restart(at);
    return;
  }
  at = { x: to.x, y: ground.hit ? ground.position.y : to.y, z: to.z };
  if (planned)
    planned = { ...planned, y: at.y };
  player.setPosition(at);
}

// Read as a spin starts. Before he has the gift a spin is the game's plain one: it stays put
function spinScale(): number {
  const magic = flags.has(GIFT) && flags.get(GIFT) === 1;
  return get("enabled") && magic ? DISTANCES[get("distance")] ?? 1 : 0;
}

function speedAt(time: number, end: number): number {
  const cruise = BURST + (CRUISE - BURST) * Math.min(time / EASE, 1);
  return cruise * scale * Math.min((end - time) / BRAKE, 1);
}

// Plans his next step, at `speed` along `dir` or what the walls leave of it, from where the last one ends; gives that
function advance(dir: Flat, speed: number, dt: number, p: Vec3): Vec3 {
  if (!at || Math.hypot(at.x - p.x, at.z - p.z) > RESYNC + BURST * scale * dt * LAG_FRAMES)
    restart(p);
  const length = speed * dt;
  const from = planned ?? p;
  const to = clear(from, { x: from.x + dir.x * length, y: from.y, z: from.z + dir.z * length });
  if (Math.hypot(to.x - from.x, to.z - from.z) > 0.001) {
    planned = to;
    step(from, to).catch((e) => log.warn(`step: ${e instanceof Error ? e.message : String(e)}`));
  }
  return from;
}

frame.on((f) => {
  blow(f.dt);
  const link = player.actor();
  const p = link?.position;
  // The pause menu hides him from the mod: a spin under way waits, and goes on after it
  if (!link || !p)
    return;
  const slots = animation(link.actor);
  const body = playing(slots, "body");
  if (!SPINS.includes(body)) {
    if (spinTime >= 0) {
      spinTime = -1;
      walls = [];
      restart(null);
    }
    return;
  }
  if (spinTime < 0) {
    spinTime = 0;
    full = false;
    scale = spinScale();
  } else {
    spinTime += f.dt;
  }
  full ||= playing(slots, "voice") === FULL_VOICE;
  const end = full ? TURNS_FULL : TURNS;
  if (!scale || spinTime >= end)
    return;
  const dir = stickDirection();
  const from = dir ? advance(dir, speedAt(spinTime, end), f.dt, p) : null;
  // his sword goes clockwise from above (his yaw falls), the other way in the Reverse spin
  const pace = from && planned && f.dt > 0 ? 1 / f.dt : 0;
  const wind = { x: ((planned?.x ?? 0) - (from?.x ?? 0)) * pace, z: ((planned?.z ?? 0) - (from?.z ?? 0)) * pace };
  pickUp(at ?? p, wind, body === "ChargeAttack" ? -1 : 1, f.dt);
  // face where the stick points (yaw 0 is +z, 90 is +x), even when a wall stops or turns the step
  if (dir && link.rotation)
    link.actor.setRotation({ ...link.rotation, yaw: (Math.atan2(dir.x, dir.z) * 180) / Math.PI });
});
