// ============================================================================
// YouTuber NPCs (yt5) - sit.js
// Sit / stand for every Steve and Alex NPC.
//   * Right-click with an EMPTY hand: sit <-> stand.
//   * A sitting NPC plays the sit pose (property yt5:sitting, drawn by the resource pack), has movement 0 and is not
//     pushable (entity JSON group "yt5:sitting"), and is skipped by the follow / teleport / herd scripts, so it cannot move.
//   * Any hit on a sitting NPC makes it stand up at once.
//   * Dev command: /scriptevent yt5:sit  toggles the nearest NPC within 16 blocks.
// ============================================================================
import { system, world } from "@minecraft/server";
import { SIT } from "./config.js";
import { debug, getName, isSitting, isValidEntity, isYouTuber, triggerEvent } from "./utils.js";

export { isSitting };

/** May this player tell this NPC to sit / stand? */
export function canToggleSit(player, npc) {
  return SIT.enabled && isYouTuber(npc);
}

export function setSitting(npc, on) {
  if (!isValidEntity(npc) || !isYouTuber(npc)) return false;
  if (isSitting(npc) === !!on) return !!on;
  triggerEvent(npc, on ? "yt5:sit_on" : "yt5:sit_off");
  return !!on;
}

export function toggleSitting(npc) {
  return setSitting(npc, !isSitting(npc));
}

function say(player, template, npc) {
  try {
    player?.onScreenDisplay?.setActionBar(template.replace("{name}", getName(npc) ?? "NPC"));
  } catch {
    /* player gone */
  }
}

/** Called by main.js for an empty-hand right-click. Returns true when it handled the click. */
export function handleSitClick(player, npc) {
  if (!canToggleSit(player, npc)) return false;
  const now = toggleSitting(npc);
  say(player, now ? SIT.sitText : SIT.standText, npc);
  return true;
}

let started = false;
export function initSit() {
  if (started) return;
  started = true;

  // Any hit by something (player, mob, arrow) makes a sitting NPC stand up.
  world.afterEvents.entityHurt.subscribe((event) => {
    try {
      if (!SIT.standOnHit) return;
      const npc = event.hurtEntity;
      if (!isYouTuber(npc) || !isSitting(npc)) return;
      const src = event.damageSource;
      let byEntity = false;
      try {
        byEntity = isValidEntity(src?.damagingEntity) || src?.cause === "projectile";
      } catch {
        byEntity = false;
      }
      if (byEntity) setSitting(npc, false);
    } catch (e) {
      debug("sit: stand on hit failed", e);
    }
  });

  system.afterEvents.scriptEventReceive.subscribe((event) => {
    if (event.id !== "yt5:sit") return;
    const src = event.sourceEntity;
    if (!isValidEntity(src) || typeof src.sendMessage !== "function") return;
    let best;
    let bestD = Infinity;
    for (const e of src.dimension.getEntities({ families: ["yt5_youtuber"], location: src.location, maxDistance: 16 })) {
      const d = Math.hypot(e.location.x - src.location.x, e.location.y - src.location.y, e.location.z - src.location.z);
      if (d < bestD) {
        best = e;
        bestD = d;
      }
    }
    if (!best) {
      src.sendMessage("No YouTuber NPC within 16 blocks.");
      return;
    }
    const sitting = toggleSitting(best);
    src.sendMessage(`${getName(best) ?? "NPC"} is now ${sitting ? "sitting" : "standing"}.`);
  });
}
