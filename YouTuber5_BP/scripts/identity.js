// ============================================================================
// YouTuber NPCs (yt5) - identity.js
// Renaming with a name tag: the name decides the skin (skinData.js). A name without a skin resets the NPC to its default Steve / Alex skin.
// ============================================================================
import { system, world } from "@minecraft/server";
import { applyTeamForName } from "./teams.js";
import { CONFIG } from "./config.js";
import { gearPass } from "./gear.js";
import { applySkinForName, debug, getName, isValidEntity, isYouTuber, lookupSkin, setProp } from "./utils.js";
import { PROPS } from "./config.js";

function cleanName(raw) {
  return String(raw ?? "")
    .replace(/§./g, "")
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, CONFIG.maxNameLength);
}

/** Re-apply everything that follows from the NPC's stored name. Safe to call any number of times. */
export function applyIdentity(npc) {
  if (!isYouTuber(npc)) return;
  const name = getName(npc);
  applySkinForName(npc, name);
  if (typeof name === "string" && name.length > 0) {
    try {
      if (npc.nameTag !== name) npc.nameTag = name;
    } catch (e) {
      debug("nameTag failed", e);
    }
  }
  applyTeamForName(npc);
}

/** Rename an NPC. Returns { name, skin } (skin = whether a skin matched). */
export function setName(npc, raw) {
  const clean = cleanName(raw);
  const hit = lookupSkin(clean);
  const finalName = hit && hit.name ? hit.name : clean; // canonical casing for known names
  setProp(npc, PROPS.name, finalName);
  applyIdentity(npc);
  try {
    gearPass(npc);
  } catch {
    /* no gear yet */
  }
  return { name: finalName, skin: !!hit };
}

function consumeNameTag(player) {
  try {
    if (String(player.getGameMode?.()).toLowerCase() === "creative") return;
  } catch {
    /* unknown game mode: consume */
  }
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  const idx = player.selectedSlotIndex;
  const item = inv.getItem(idx);
  if (!item || item.typeId !== "minecraft:name_tag") return;
  if (item.amount > 1) {
    item.amount -= 1;
    inv.setItem(idx, item);
  } else {
    inv.setItem(idx, undefined);
  }
}

/** A player used a name tag on an NPC (vanilla renaming is disabled, so this is the rename). */
export function renameFromTag(player, npc, rawTagName) {
  if (!isValidEntity(npc) || !isValidEntity(player)) return;
  const clean = cleanName(rawTagName);
  if (!clean) {
    player.sendMessage("§eRename the name tag in an anvil first, then use it on me.");
    return;
  }
  const res = setName(npc, clean);
  consumeNameTag(player);
  player.sendMessage(`§aYour YouTuber is now called §e${res.name}§a!` + (res.skin ? " §7(skin applied)" : ""));
}

let started = false;
export function initIdentity() {
  if (started) return;
  started = true;

  const onSeen = (entity) => {
    system.run(() => {
      try {
        if (!isYouTuber(entity)) return;
        // A name given at spawn (/summon yt5:steve_youtuber "Dream") becomes the NPC's name.
        if (typeof getName(entity) !== "string" && typeof entity.nameTag === "string" && cleanName(entity.nameTag)) {
          const hit = lookupSkin(cleanName(entity.nameTag));
          setProp(entity, PROPS.name, hit && hit.name ? hit.name : cleanName(entity.nameTag));
        }
        applyIdentity(entity);
      } catch (e) {
        debug("identity failed", e);
      }
    });
  };
  world.afterEvents.entitySpawn.subscribe((e) => onSeen(e.entity));
  world.afterEvents.entityLoad.subscribe((e) => onSeen(e.entity));
}
