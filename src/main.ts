// Gust spin: while Link's spin attack plays he moves with the left stick, fast, like a gust of wind: a burst at the
// start that eases to a cruise, until his body stops turning. His own controls root him and set his velocity every frame,
// so the mod moves him itself (player.setPosition). That move is not swept, so each step is checked first with rays:
// one ahead at waist height for walls, one down at the new point for the ground he stands on there.

import { animation } from "longshot/actors";
import camera from "longshot/camera";
import { flags, frame } from "longshot/game";
import { pad } from "longshot/input";
import log from "longshot/log";
import player from "longshot/player";
import { get } from "longshot/settings";
import { ray } from "longshot/world";
import type { Vec3 } from "longshot";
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

type Slots = ReturnType<typeof animation>;
const playing = (slots: Slots, label: string) => slots?.find((s) => s.label === label)?.name ?? null;

// The left stick as a direction on the ground, along the camera's view; null at rest
function stickDirection(): { x: number; z: number } | null {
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

const lift = (v: Vec3, dy: number): Vec3 => ({ x: v.x, y: v.y + dy, z: v.z });

// Drops the steps still out; the next starts from `from`
function restart(from: Vec3 | null): void {
  chain++;
  at = planned = from;
}

// Moves him from `from` to `to` (dir: the step's unit direction) unless a wall is in the way, onto the ground there
async function step(from: Vec3, to: Vec3, dir: { x: number; z: number }): Promise<void> {
  const mine = chain;
  const ahead = { x: to.x + dir.x * RADIUS, y: to.y, z: to.z + dir.z * RADIUS };
  const [wall, ground] = await Promise.all([
    ray(lift(from, WAIST), lift(ahead, WAIST), { characters: false }),
    ray(lift(to, STEP_UP), lift(to, -DROP), { characters: false }),
  ]);
  if (mine !== chain)
    return;
  const blocked = !wall || !ground || wall.hit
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
  const speed = dir ? speedAt(spinTime, end) : 0;
  // his sword goes clockwise from above (his yaw falls), the other way in the Reverse spin
  pickUp(at ?? p, { x: (dir?.x ?? 0) * speed, z: (dir?.z ?? 0) * speed }, body === "ChargeAttack" ? -1 : 1, f.dt);
  if (!dir || f.dt <= 0)
    return;
  // face where he goes (yaw 0 is +z, 90 is +x), even when a wall stops the step
  if (link.rotation)
    link.actor.setRotation({ ...link.rotation, yaw: (Math.atan2(dir.x, dir.z) * 180) / Math.PI });
  const length = speed * f.dt;
  if (!at || Math.hypot(at.x - p.x, at.z - p.z) > RESYNC + BURST * scale * f.dt * LAG_FRAMES)
    restart(p);
  const from = planned ?? p;
  const to = { x: from.x + dir.x * length, y: from.y, z: from.z + dir.z * length };
  planned = to;
  step(from, to, dir).catch((e) => log.warn(`step: ${e instanceof Error ? e.message : String(e)}`));
});
