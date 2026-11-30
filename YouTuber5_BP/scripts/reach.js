// ============================================================================
// YouTuber NPCs (yt5) - reach.js
// Attack speed 2 is permanent (entity JSON). This file only raises the melee REACH while an NPC's attack target is a
// zombie variant, so it can hit from about the distance a Bedrock player can. The reach itself lives in the entity
// JSON group "yt5:reach_zombie"; this file switches the group on / off when the target changes.
// ============================================================================
import { system } from "@minecraft/server";
import { REACH } from "./config.js";
import { debug, getAllYouTubers, triggerEvent } from "./utils.js";
import { isHuntingZombie } from "./gear.js";

const state = new Map(); // npc id -> reach group currently on

let started = false;
export function initReach() {
  if (started) return;
  started = true;
  system.runInterval(() => {
    try {
      const seen = new Set();
      for (const npc of getAllYouTubers()) {
        seen.add(npc.id);
        const hunting = isHuntingZombie(npc);
        if (state.get(npc.id) === hunting) continue;
        if (triggerEvent(npc, hunting ? "yt5:reach_zombie_on" : "yt5:reach_zombie_off")) state.set(npc.id, hunting);
      }
      for (const id of state.keys()) if (!seen.has(id)) state.delete(id);
    } catch (e) {
      debug("reach tick failed", e);
    }
  }, REACH.interval);
}
