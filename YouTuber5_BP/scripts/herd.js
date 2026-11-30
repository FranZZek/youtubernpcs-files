// ============================================================================
// YouTuber NPCs (yt5) - herd.js (yt_enemy herding)
// Same idea as the Zombie Apocalypse horde system (no leaders, only numbers):
//   * every yt_enemy NPC counts how many yt_enemy NPCs are around it (its "crowd size")
//   * it looks for the BIGGEST crowd within rallyRange (its own crowd included)
//   * it walks / swims toward the CENTRE OF MASS of that crowd, not toward any one NPC
//   * smaller crowds flow into bigger ones and merge; an NPC that drifts further than stayRadius from the centre is
//     pulled back, so random strolling can't pull a group apart
//   * an enemy that has an attack target keeps its normal AI (hunts are never slowed down); as soon as it has no
//     target any more it goes back to the herd
//   * a sitting enemy never moves
// Enemies never attack each other (entity JSON targeting + the damage guard in stances.js).
// ============================================================================
import { system, world } from "@minecraft/server";
import { FAMILY, HERD, TAG_ENEMY } from "./config.js";
import { debug, isSitting } from "./utils.js";

const DIMENSIONS = ["overworld", "nether", "the_end"];
const HAZARD = /fire|cactus|magma|campfire|sweet_berry|wither_rose|powder_snow|cobweb|web|lava/;

function blockAt(dim, x, y, z) {
  try {
    return dim.getBlock({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });
  } catch {
    return undefined;
  }
}

function open(b) {
  if (!b) return false;
  if (b.isAir) return true;
  try {
    return !b.isLiquid && !b.isSolid && !HAZARD.test(b.typeId);
  } catch {
    return false;
  }
}

/** One step forward is safe for a walker: room to walk, solid ground, no lava, fire, cactus or magma. */
function safeStep(dim, loc, dx, dz) {
  const ax = loc.x + dx * 1.3;
  const az = loc.z + dz * 1.3;
  const fy = Math.floor(loc.y + 0.01);
  if (!open(blockAt(dim, ax, fy, az)) || !open(blockAt(dim, ax, fy + 1, az))) return false;
  const g = blockAt(dim, ax, fy - 1, az);
  if (!g || g.isAir) return false;
  try {
    return !g.isLiquid && !HAZARD.test(g.typeId);
  } catch {
    return false;
  }
}

function hasTarget(e) {
  try {
    const t = e.target;
    return !!t && t.isValid;
  } catch {
    return false;
  }
}

function inWater(e) {
  try {
    return e.isInWater || e.isSwimming;
  } catch {
    return false;
  }
}

function processDimension(dim) {
  let list;
  try {
    list = dim.getEntities({ families: [FAMILY], tags: [TAG_ENEMY] });
  } catch {
    return;
  }

  // 1) collect enemies into a spatial grid (cell = groupRadius)
  const R = HERD.groupRadius;
  const R2 = R * R;
  const grid = new Map();
  const zs = [];
  for (const e of list) {
    if (zs.length >= HERD.maxPerDim) break;
    try {
      if (!e.isValid || isSitting(e)) continue;
      const l = e.location;
      const z = { e, id: e.id, x: l.x, y: l.y, z: l.z, size: 0, cx: 0, cy: 0, cz: 0 };
      zs.push(z);
      const k = Math.floor(z.x / R) + "," + Math.floor(z.z / R);
      const c = grid.get(k);
      if (c) c.push(z);
      else grid.set(k, [z]);
    } catch {
      /* chunk unloaded etc. */
    }
  }
  if (zs.length < 2) return;

  // 2) crowd size + centre of mass of every enemy's surroundings (itself included)
  for (const a of zs) {
    const cx = Math.floor(a.x / R);
    const cz = Math.floor(a.z / R);
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let n = 0;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const c = grid.get(cx + i + "," + (cz + j));
        if (!c) continue;
        for (const b of c) {
          const dx = a.x - b.x;
          const dz = a.z - b.z;
          if (dx * dx + dz * dz <= R2 && Math.abs(a.y - b.y) <= HERD.maxDy) {
            n++;
            sx += b.x;
            sy += b.y;
            sz += b.z;
          }
        }
      }
    }
    a.size = n;
    a.cx = sx / n;
    a.cy = sy / n;
    a.cz = sz / n;
  }

  // 3) herding
  const span = Math.ceil(HERD.rallyRange / R);
  const rally2 = HERD.rallyRange * HERD.rallyRange;
  for (const a of zs) {
    try {
      if (!a.e.isValid || isSitting(a.e)) continue;
      if (a.size >= HERD.maxGroup) continue; // already part of a huge crowd
      if (hasTarget(a.e)) continue; // hunting: normal AI

      // the biggest crowd in range (own crowd counts); equal size: lower id wins, so equal crowds merge
      let best = a;
      const gx = Math.floor(a.x / R);
      const gz = Math.floor(a.z / R);
      for (let i = -span; i <= span; i++) {
        for (let j = -span; j <= span; j++) {
          const c = grid.get(gx + i + "," + (gz + j));
          if (!c) continue;
          for (const b of c) {
            if (b === a || b.size >= HERD.maxGroup) continue;
            if (!(b.size > best.size || (b.size === best.size && b.id < best.id))) continue;
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            if (dx * dx + dz * dz > rally2 || Math.abs(b.y - a.y) > HERD.maxDy * 2) continue;
            best = b;
          }
        }
      }
      if (best.size < 2 && best === a) continue; // alone and nobody in range

      // go to the CENTRE OF MASS of that crowd (not to an NPC)
      const tx = best.cx - a.x;
      const tz = best.cz - a.z;
      const dist = Math.hypot(tx, tz);
      if (dist <= HERD.stayRadius) continue; // already in the middle of the crowd
      const dx = tx / dist;
      const dz = tz / dist;

      if (inWater(a.e)) {
        const dy = Math.max(-1, Math.min(1, (best.cy - a.y) / 6));
        a.e.applyImpulse({ x: dx * HERD.pushWater, y: dy * HERD.pushWater * 0.4, z: dz * HERD.pushWater });
      } else if (a.e.isOnGround) {
        if (safeStep(dim, a.e.location, dx, dz)) a.e.applyImpulse({ x: dx * HERD.pushGround, y: 0, z: dz * HERD.pushGround });
      }
    } catch {
      /* entity removed mid-cycle */
    }
  }
}

let started = false;
export function initHerd() {
  if (started) return;
  started = true;
  system.runInterval(() => {
    try {
      for (const dimId of DIMENSIONS) {
        let dim;
        try {
          dim = world.getDimension(dimId);
        } catch {
          continue;
        }
        processDimension(dim);
      }
    } catch (e) {
      debug("herd tick failed", e);
    }
  }, HERD.cycle);
}
