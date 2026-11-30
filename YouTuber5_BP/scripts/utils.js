// ============================================================================
// YouTuber NPCs (yt5) - utils.js
// Small helpers: validity, dynamic properties, names/skins, safe spots.
// ============================================================================
import { world } from "@minecraft/server";
import { CONFIG, FAMILY, PROPS, SLIM_TYPE, TYPE_IDS } from "./config.js";
import { SKINS } from "./skinData.js";

export function debug(...args) {
  if (CONFIG.debug) console.warn("[YouTuber NPCs]", ...args);
}

export function isValidEntity(entity) {
  try {
    return !!entity && entity.isValid;
  } catch {
    return false;
  }
}

export function isYouTuber(entity) {
  return isValidEntity(entity) && TYPE_IDS.includes(entity.typeId);
}

export function getProp(entity, key, fallback = undefined) {
  try {
    const v = entity.getDynamicProperty(key);
    return v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}

export function setProp(entity, key, value) {
  try {
    entity.setDynamicProperty(key, value);
    return true;
  } catch (e) {
    debug("setProp failed", key, e);
    return false;
  }
}

export function triggerEvent(entity, eventId) {
  try {
    entity.triggerEvent(eventId);
    return true;
  } catch (e) {
    debug("triggerEvent failed", eventId, e);
    return false;
  }
}

export function randChoice(list) {
  return list && list.length ? list[Math.floor(Math.random() * list.length)] : undefined;
}

export function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function getAllYouTubers() {
  const out = [];
  for (const dim of ["overworld", "nether", "the_end"]) {
    try {
      for (const e of world.getDimension(dim).getEntities({ families: [FAMILY] })) {
        if (isYouTuber(e)) out.push(e);
      }
    } catch {
      /* dimension not available */
    }
  }
  return out;
}

// ---- Names and skins (name tag -> skin) ----------------------------------------
// The skin is two synced entity properties: yt5:skin (texture id, 0 = default) and yt5:slim (Alex arms).
// The resource pack's render controller picks texture and model from them.

/** "Ph1LzA" / "ph1 lza" -> "ph1lza" */
export function normalizeKey(name) {
  return String(name ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** {id, slim, name} for a name, or undefined. */
export function lookupSkin(name) {
  const key = normalizeKey(name);
  if (!key || !Object.prototype.hasOwnProperty.call(SKINS, key)) return undefined;
  const e = SKINS[key];
  return { id: e[0], slim: e[1] === 1, name: e[2] };
}

export function getName(entity) {
  return getProp(entity, PROPS.name);
}

/** Set the skin from a name. No match -> default skin of this NPC type. Returns true when a skin matched. */
export function applySkinForName(entity, name) {
  if (!isValidEntity(entity)) return false;
  const hit = lookupSkin(name);
  const id = hit ? hit.id : 0;
  const slim = hit ? hit.slim : entity.typeId === SLIM_TYPE;
  try {
    if (entity.getProperty("yt5:skin") !== id) entity.setProperty("yt5:skin", id);
    if (entity.getProperty("yt5:slim") !== slim) entity.setProperty("yt5:slim", slim);
  } catch (e) {
    debug("applySkin failed", name, e);
    return false;
  }
  return !!hit;
}

// ---- Safe spot next to a player --------------------------------------------------
const PASSABLE_RE = /(^|:)(tall_)?(grass|short_grass|fern|large_fern|vine|snow_layer|.*_flower|dandelion|poppy|carpet|.*_carpet)$/;
const BAD_GROUND_RE = /(lava|fire|cactus|magma|campfire|sweet_berry_bush|wither_rose|powder_snow|cobweb|web)/;

function isOpenSpace(block) {
  if (!block) return false;
  try {
    if (block.isLiquid) return false;
    return block.isAir || PASSABLE_RE.test(block.typeId);
  } catch {
    return false;
  }
}

/** Feet + head free and solid, non-hazard ground below (within 4 blocks) next to the player, or undefined. */
export function findSafeSpot(player) {
  const o = player.location;
  const dim = player.dimension;
  const offsets = [[1.5, 1.5], [-1.5, 1.5], [1.5, -1.5], [-1.5, -1.5], [2, 0], [-2, 0], [0, 2], [0, -2], [0, 0]];
  for (const [dx, dz] of offsets) {
    const x = Math.floor(o.x + dx);
    const z = Math.floor(o.z + dz);
    for (let drop = 0; drop <= 4; drop++) {
      const y = Math.floor(o.y) - drop;
      try {
        const feet = dim.getBlock({ x, y, z });
        const head = dim.getBlock({ x, y: y + 1, z });
        const ground = dim.getBlock({ x, y: y - 1, z });
        if (!feet || !head || !ground) break;
        if (!isOpenSpace(feet) || !isOpenSpace(head)) {
          if (drop === 0) break;
          continue;
        }
        if (ground.isAir || ground.isLiquid || BAD_GROUND_RE.test(ground.typeId)) continue;
        return { x: x + 0.5, y, z: z + 0.5 };
      } catch {
        break;
      }
    }
  }
  return undefined;
}

/** True while the NPC is told to sit (entity property yt5:sitting, see sit.js). */
export function isSitting(entity) {
  try {
    return isValidEntity(entity) && entity.getProperty("yt5:sitting") === true;
  } catch {
    return false;
  }
}
