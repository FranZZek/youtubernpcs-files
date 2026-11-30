// ============================================================================
// YouTuber NPCs (yt5) - stances.js (yt_ally / yt_enemy / yt_neutral)
//   /tag @e[type=yt5:steve_youtuber,c=1,r=5] add yt_ally      (or yt_enemy / yt_neutral)
//   /tag @e[...] remove yt_ally
//   yt_ally     never attacks a player or another yt_ally; fights zombie variants and yt_enemy things.
//               Follows the nearest player (follow.js).
//   yt_enemy    hunts players and yt_ally things on sight. Never attacks another yt_enemy. Herds with other
//               yt_enemy NPCs (herd.js).
//   yt_neutral  attacks zombie variants only and fights back when it is hit.
// Every stance attacks zombie variants first. The targeting itself lives in the entity JSON; this file is the
// guarantee on top (damage guard + tag clean-up: ally beats enemy beats neutral, one stance at a time).
// ============================================================================
import { system, world } from "@minecraft/server";
import { TAG_ALLY, TAG_ENEMY, TAG_NEUTRAL } from "./config.js";
import { debug, getAllYouTubers, isValidEntity, isYouTuber } from "./utils.js";

function has(entity, tag) {
  try {
    return entity.hasTag(tag);
  } catch {
    return false;
  }
}

export function stanceOf(entity) {
  if (!isValidEntity(entity)) return undefined;
  if (has(entity, TAG_ALLY)) return "ally";
  if (has(entity, TAG_ENEMY)) return "enemy";
  if (has(entity, TAG_NEUTRAL)) return "neutral";
  return undefined;
}

function isPlayer(entity) {
  try {
    return entity.typeId === "minecraft:player";
  } catch {
    return false;
  }
}

function blocksHarm(attacker, victim) {
  if (!isYouTuber(attacker) || !isValidEntity(victim)) return false;
  const sa = stanceOf(attacker);
  if (sa === "ally" && (isPlayer(victim) || stanceOf(victim) === "ally")) return true;
  if (sa === "enemy" && stanceOf(victim) === "enemy") return true;
  return false;
}

function attackerOf(source) {
  try {
    const a = source?.damagingEntity;
    return isValidEntity(a) ? a : undefined;
  } catch {
    return undefined;
  }
}

const guarded = (event) => {
  const attacker = attackerOf(event.damageSource);
  return !!attacker && blocksHarm(attacker, event.hurtEntity);
};

let started = false;
export function initStances() {
  if (started) return;
  started = true;
  let hasBefore = false;
  try {
    const be = world.beforeEvents?.entityHurt;
    if (be && typeof be.subscribe === "function") {
      be.subscribe((event) => {
        try {
          if (guarded(event)) event.cancel = true;
        } catch {
          /* never break damage handling */
        }
      });
      hasBefore = true;
    }
  } catch (e) {
    debug("stances: beforeEvents.entityHurt unavailable", e);
  }
  if (!hasBefore) {
    world.afterEvents.entityHurt.subscribe((event) => {
      try {
        if (!guarded(event)) return;
        const health = event.hurtEntity.getComponent("minecraft:health");
        if (health) health.setCurrentValue(Math.min(health.effectiveMax, health.currentValue + event.damage));
      } catch (e) {
        debug("stances: heal-back failed", e);
      }
    });
  }
  // Tag clean-up: one stance at a time. ally > enemy > neutral.
  system.runInterval(() => {
    for (const npc of getAllYouTubers()) {
      try {
        if (has(npc, TAG_ALLY)) {
          if (has(npc, TAG_ENEMY)) npc.removeTag(TAG_ENEMY);
          if (has(npc, TAG_NEUTRAL)) npc.removeTag(TAG_NEUTRAL);
        } else if (has(npc, TAG_ENEMY) && has(npc, TAG_NEUTRAL)) {
          npc.removeTag(TAG_NEUTRAL);
        }
      } catch {
        /* gone */
      }
    }
  }, 20);
}
