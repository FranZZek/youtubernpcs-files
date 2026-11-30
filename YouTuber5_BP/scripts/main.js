// ============================================================================
// YouTuber NPCs (yt5) - main.js
// Features: name-tag skins, dispenser gear, diamond / netherite kits (hold the block + right-click),
// faction armor look (color design + trim, no combat role), yt_ally / yt_enemy / yt_neutral stances, zombie variants attacked first (entity JSON), permanent attack speed 2
// with a longer reach against zombies, ally follow (walk back at 15 blocks, teleport at 20), enemy herding, sitting.
// ============================================================================
import { system, world } from "@minecraft/server";
import { TYPE_IDS } from "./config.js";
import { debug, getAllYouTubers, isYouTuber } from "./utils.js";
import { applyIdentity, initIdentity, renameFromTag } from "./identity.js";
import { initStances } from "./stances.js";
import { initDispense } from "./dispense.js";
import { initFollow } from "./follow.js";
import { initReach } from "./reach.js";
import { initHerd } from "./herd.js";
import { handleSitClick, initSit } from "./sit.js";
import { equipKitFromPlayer, kitTierForItem } from "./kit.js";

let initialized = false;

function init() {
  if (initialized) return;
  initialized = true;

  initStances();
  initIdentity();
  initDispense();
  initFollow();
  initReach();
  initHerd();
  initSit();

  // Right-click on an NPC: empty hand = sit / stand, name tag = rename (skin), diamond / netherite block = battle kit.
  world.beforeEvents.playerInteractWithEntity.subscribe((event) => {
    try {
      const { player, target, itemStack } = event;
      if (!isYouTuber(target)) return;
      if (!itemStack) {
        event.cancel = true;
        system.run(() => handleSitClick(player, target));
        return;
      }
      if (itemStack.typeId === "minecraft:name_tag") {
        event.cancel = true;
        const raw = itemStack.nameTag ?? "";
        system.run(() => renameFromTag(player, target, raw));
        return;
      }
      const tier = kitTierForItem(itemStack.typeId);
      if (tier) {
        event.cancel = true; // no block placing
        system.run(() => equipKitFromPlayer(player, target, tier));
      }
    } catch (e) {
      debug("interact failed", e);
    }
  });

  let count = 0;
  for (const npc of getAllYouTubers()) {
    applyIdentity(npc);
    count++;
  }
  console.warn(`[YouTuber NPCs yt5] Loaded. ${count} NPC(s) already in the world. Types: ${TYPE_IDS.join(", ")}`);
}

world.afterEvents.worldLoad.subscribe(init);
