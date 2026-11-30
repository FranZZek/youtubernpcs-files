// ============================================================================
// YouTuber NPCs (yt5) - follow.js (yt_ally only)
//   * An ally farther than 15 blocks from the nearest player walks back to them. This walking is skipped while the
//     ally is attacking a zombie variant (it resumes afterwards).
//   * An ally farther than 20 blocks from the nearest player is teleported next to them.
//   * A sitting ally never moves.
// ============================================================================
import { GameMode, system, world } from "@minecraft/server";
import { ALLY_FOLLOW, FAMILY, TAG_ALLY } from "./config.js";
import { isHuntingZombie } from "./gear.js";
import { debug, distance, findSafeSpot, getName, isSitting, isValidEntity } from "./utils.js";

// ---- Walking helpers -----------------------------------------------------------------------
function solidAt(dim, x, y, z) {
  try {
    const b = dim.getBlock({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });
    if (!b) return true;
    if (b.isAir || b.isLiquid) return false;
    return typeof b.isSolid === "boolean" ? b.isSolid : true;
  } catch {
    return true;
  }
}

/** One collision-checked step toward (tx, tz); undefined when blocked. Steps up 1-block ledges, drops <= 3. */
function stepToward(npc, tx, tz, len) {
  const dim = npc.dimension;
  const p = npc.location;
  const dx = tx - p.x;
  const dz = tz - p.z;
  const h = Math.hypot(dx, dz);
  if (h < 0.01) return undefined;
  const tries = [[dx / h, dz / h], [Math.sign(dx), 0], [0, Math.sign(dz)]];
  for (const [ux, uz] of tries) {
    if (ux === 0 && uz === 0) continue;
    const nx = p.x + ux * len;
    const nz = p.z + uz * len;
    const feet = Math.floor(p.y + 0.01);
    if (!solidAt(dim, nx, feet, nz) && !solidAt(dim, nx, feet + 1, nz)) {
      for (let drop = 0; drop <= 3; drop++) {
        if (solidAt(dim, nx, feet - 1 - drop, nz)) {
          if (drop > 0 && dim.getBlock({ x: Math.floor(nx), y: feet - drop, z: Math.floor(nz) })?.isLiquid) break;
          return { x: nx, y: feet - drop, z: nz };
        }
      }
      continue;
    }
    if (solidAt(dim, nx, feet, nz) && !solidAt(dim, nx, feet + 1, nz) && !solidAt(dim, nx, feet + 2, nz) && !solidAt(dim, p.x, feet + 2, p.z)) {
      return { x: nx, y: feet + 1, z: nz };
    }
  }
  return undefined;
}

function nearestPlayer(npc) {
  let best;
  let bestD = Infinity;
  try {
    for (const p of npc.dimension.getPlayers({ excludeGameModes: [GameMode.Spectator] })) {
      const d = distance(p.location, npc.location);
      if (d < bestD) {
        best = p;
        bestD = d;
      }
    }
  } catch {
    /* ignore */
  }
  return best ? { player: best, d: bestD } : undefined;
}

const track = new Map(); // npc id -> { walking, lastTp }

function teleportNextTo(npc, player, rec, t, why) {
  if (rec.lastTp !== undefined && t - rec.lastTp < 20) return false;
  rec.lastTp = t;
  const spot = findSafeSpot(player);
  if (!spot) return false;
  npc.teleport(spot, { dimension: player.dimension, facingLocation: { x: player.location.x, y: spot.y + 1.6, z: player.location.z } });
  debug("ally teleport:", getName(npc), why);
  rec.walking = false;
  return true;
}

function allyHandle(npc, t) {
  if (isSitting(npc)) {
    track.delete(npc.id);
    return;
  }
  const A = ALLY_FOLLOW;
  const near = nearestPlayer(npc);
  if (!near) {
    track.delete(npc.id);
    return;
  }
  const { player, d } = near;
  let rec = track.get(npc.id);
  if (!rec) track.set(npc.id, (rec = { walking: false, lastTp: undefined }));

  // more than 20 blocks away: teleport next to the nearest player
  if (d > A.teleportDistance) {
    teleportNextTo(npc, player, rec, t, `far away (${Math.round(d)})`);
    return;
  }

  // more than 15 blocks away: walk back until close again
  if (!rec.walking && d > A.walkDistance) rec.walking = true;
  if (rec.walking && d <= A.stopDistance) rec.walking = false;
  if (!rec.walking) return;
  if (isHuntingZombie(npc)) return; // attacking a zombie variant: the walking rule is ignored

  const to = player.location;
  const next = stepToward(npc, to.x, to.z, A.stepLength);
  if (next) npc.teleport(next, { facingLocation: { x: to.x, y: next.y + 1.6, z: to.z } });
}

function allyTick() {
  const t = system.currentTick;
  const seen = new Set();
  for (const dimId of ["overworld", "nether", "the_end"]) {
    let list = [];
    try {
      list = world.getDimension(dimId).getEntities({ families: [FAMILY], tags: [TAG_ALLY] });
    } catch {
      /* dimension not available */
    }
    for (const npc of list) {
      if (!isValidEntity(npc)) continue;
      seen.add(npc.id);
      try {
        allyHandle(npc, t);
      } catch (e) {
        debug("allyFollow failed", e);
      }
    }
  }
  for (const id of track.keys()) if (!seen.has(id)) track.delete(id);
}

let started = false;
export function initFollow() {
  if (started) return;
  started = true;
  system.runInterval(allyTick, ALLY_FOLLOW.interval);
}
