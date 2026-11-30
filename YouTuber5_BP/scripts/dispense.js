// ============================================================================
// YouTuber NPCs (yt5) - dispense.js
// Armor / weapons shot out of a dispenser (or dropper) at an NPC are equipped.
// How: a new item entity that appears right next to a dispenser is remembered; a few ticks later (it flies a
// little first) the nearest YouTuber NPC takes it into its inventory and runs the gear pass, which wears the best
// armor per slot and holds the best weapon. Items that would not improve the NPC stay in its inventory.
// If the game itself equips the item (vanilla dispenser armor), no item entity appears and nothing is needed.
// ============================================================================
import { world, system } from "@minecraft/server";
import { DISPENSE } from "./config.js";
import { isGearItem, gearPass, inventory } from "./gear.js";
import { debug, distance, isValidEntity, isYouTuber } from "./utils.js";
import { FAMILY } from "./config.js";

function nearDispenser(item) {
  const dim = item.dimension;
  const loc = item.location;
  const r = Math.ceil(DISPENSE.blockSearch);
  for (let dx = -r; dx <= r; dx++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dz = -r; dz <= r; dz++) {
        try {
          const b = dim.getBlock({ x: Math.floor(loc.x) + dx, y: Math.floor(loc.y) + dy, z: Math.floor(loc.z) + dz });
          if (b && DISPENSE.blocks.includes(b.typeId)) return true;
        } catch {
          /* unloaded */
        }
      }
    }
  }
  return false;
}

function nearestNpc(item) {
  let best;
  let bestD = DISPENSE.npcRange;
  try {
    for (const e of item.dimension.getEntities({ families: [FAMILY], location: item.location, maxDistance: bestD })) {
      if (!isYouTuber(e)) continue;
      const d = distance(e.location, item.location);
      if (d <= bestD) {
        best = e;
        bestD = d;
      }
    }
  } catch {
    /* ignore */
  }
  return best;
}

/** Hand a dispensed item entity to a nearby NPC. Returns true once it is handled. */
function tryTake(item) {
  if (!isValidEntity(item)) return true;
  const stack = item.getComponent("minecraft:item")?.itemStack;
  if (!stack || !isGearItem(stack.typeId)) return true;
  const npc = nearestNpc(item);
  if (!npc) return false;
  const inv = inventory(npc);
  if (!inv) return true;
  const left = inv.addItem(stack);
  if (left && left.amount >= stack.amount) return false; // inventory full: leave it on the ground
  const where = item.location;
  const dim = item.dimension;
  item.remove();
  if (left) dim.spawnItem(left, where);
  try {
    gearPass(npc);
  } catch (e) {
    debug("dispense: gear pass failed", e);
  }
  return true;
}

let started = false;
export function initDispense() {
  if (started) return;
  started = true;
  world.afterEvents.entitySpawn.subscribe((event) => {
    try {
      const item = event.entity;
      if (!isValidEntity(item) || item.typeId !== "minecraft:item") return;
      const stack = item.getComponent("minecraft:item")?.itemStack;
      if (!stack || !isGearItem(stack.typeId)) return;
      if (!nearDispenser(item)) return;
      for (const delay of DISPENSE.checkDelays) {
        system.runTimeout(() => {
          try {
            if (isValidEntity(item) && item.getComponent("minecraft:item")) tryTake(item);
          } catch (e) {
            debug("dispense: check failed", e);
          }
        }, delay);
      }
    } catch (e) {
      debug("dispense: spawn hook failed", e);
    }
  });
}
