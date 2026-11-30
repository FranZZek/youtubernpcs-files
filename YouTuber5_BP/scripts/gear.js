// ============================================================================
// YouTuber NPCs (yt5) - gear.js
// Wearing and holding gear. One gear pass = wear the best armor per slot, hold the best weapon.
//   * enchanted gear outranks plain gear, then the tier decides (netherite > diamond > ...)
//   * everyone holds swords, axes and spears
//   * the armor models and the damage group follow what is really in the slots
// ============================================================================
import { ARMOR_TIERS, ENCHANTED_BONUS, PROPS, WEAPONS, WEAPON_MODELS, WEAPON_PROP } from "./config.js";
import { debug, getProp, setProp, triggerEvent } from "./utils.js";

const ARMOR_RE = /^minecraft:(leather|chainmail|iron|golden|diamond|netherite)_(helmet|chestplate|leggings|boots)$/;
const SLOT_BY_PIECE = { helmet: "Head", chestplate: "Chest", leggings: "Legs", boots: "Feet" };
const PROP_BY_SLOT = { Head: "yt5:armor_head", Chest: "yt5:armor_chest", Legs: "yt5:armor_legs", Feet: "yt5:armor_feet" };
export const ARMOR_SLOTS = ["Head", "Chest", "Legs", "Feet"];

// ---- Item classification ----------------------------------------------------------
export function armorInfo(typeId) {
  const m = ARMOR_RE.exec(typeId ?? "");
  if (!m) return undefined;
  const t = ARMOR_TIERS[m[1]];
  return t ? { slot: SLOT_BY_PIECE[m[2]], tier: m[1], score: t.score, tex: t.tex } : undefined;
}

export function weaponInfo(typeId) {
  return WEAPONS[String(typeId ?? "").replace(/^minecraft:/, "")];
}

export function isGearItem(typeId) {
  return !!(armorInfo(typeId) || weaponInfo(typeId));
}

export function isEnchanted(stack) {
  try {
    const list = stack?.getComponent("minecraft:enchantable")?.getEnchantments();
    if (!list) return false;
    for (const _ of list) return true;
    return false;
  } catch {
    return false;
  }
}

const bonus = (stack) => (isEnchanted(stack) ? ENCHANTED_BONUS : 0);

export function armorScoreOf(stack) {
  const info = stack ? armorInfo(stack.typeId) : undefined;
  return info ? info.score + bonus(stack) : 0;
}

// ---- Component access ---------------------------------------------------------------
export function equippable(npc) {
  try {
    return npc.getComponent("minecraft:equippable");
  } catch {
    return undefined;
  }
}

export function inventory(npc) {
  try {
    return npc.getComponent("minecraft:inventory")?.container;
  } catch {
    return undefined;
  }
}

function weaponScore(stack) {
  const w = stack ? weaponInfo(stack.typeId) : undefined;
  if (!w) return -1;
  return w.score + bonus(stack);
}

// ---- Visuals + damage group -----------------------------------------------------------
export function setArmorProps(npc) {
  const eq = equippable(npc);
  if (!eq) return;
  for (const slot of ARMOR_SLOTS) {
    let tex = 0;
    try {
      const it = eq.getEquipment(slot);
      const info = it ? armorInfo(it.typeId) : undefined;
      tex = info ? info.tex : 0;
    } catch {
      tex = 0;
    }
    try {
      const key = PROP_BY_SLOT[slot];
      if (npc.getProperty(key) !== tex) npc.setProperty(key, tex);
    } catch (e) {
      debug("armor property failed", e);
    }
  }
}

/** Model number of a weapon for the resource pack (0 = not a weapon, nothing is drawn). */
export function weaponModelIndex(typeId) {
  const i = WEAPON_MODELS.indexOf(String(typeId ?? "").replace(/^minecraft:/, ""));
  return i + 1;
}

/** Show (or hide) the held-weapon model. */
export function setWeaponProp(npc, value) {
  try {
    if (npc.getProperty(WEAPON_PROP) !== value) npc.setProperty(WEAPON_PROP, value);
  } catch (e) {
    debug("weapon property failed", e);
  }
}

const ZOMBIE_TYPES = /^minecraft:(zombie|husk|drowned|zombie_villager|zombified_piglin)$/;

/** True while the NPC's current attack target is a zombie (zombie, husk, drowned, zombie villager, zombified piglin). */
export function isHuntingZombie(npc) {
  try {
    const t = npc.target;
    if (!t || !t.isValid) return false;
    return ZOMBIE_TYPES.test(t.typeId) || t.matches({ families: ["zombie"] });
  } catch {
    return false;
  }
}

/** Switch the entity JSON's weapon group (melee damage) to match the main hand. */
export function refreshWeaponClass(npc) {
  const eq = equippable(npc);
  if (eq) {
    // The weapon model follows what is really in the main hand (only when the slot can be read).
    try {
      setWeaponProp(npc, weaponModelIndex(eq.getEquipment("Mainhand")?.typeId));
    } catch {
      /* unreadable slot: leave the model as it is */
    }
  }
  let cls = "fists";
  try {
    const held = equippable(npc)?.getEquipment("Mainhand");
    const w = held ? weaponInfo(held.typeId) : undefined;
    if (w) {
      if (w.dmg === "high" && isEnchanted(held)) cls = "max";
      else cls = w.dmg;
    }
  } catch {
    cls = "fists";
  }
  if (getProp(npc, PROPS.cls) === cls) return;
  if (triggerEvent(npc, `yt5:wpn_${cls}`)) setProp(npc, PROPS.cls, cls);
}

// ---- Gear pass --------------------------------------------------------------------------
export function gearPass(npc) {
  const eq = equippable(npc);
  const inv = inventory(npc);
  if (!eq || !inv) return;

  // Armor: best per slot (the replaced piece goes back into the inventory slot it came from).
  for (const slot of ARMOR_SLOTS) {
    const cur = eq.getEquipment(slot);
    let bestIdx = -1;
    let bestScore = armorScoreOf(cur);
    for (let i = 0; i < inv.size; i++) {
      const it = inv.getItem(i);
      const info = it ? armorInfo(it.typeId) : undefined;
      if (info && info.slot === slot) {
        const sc = armorScoreOf(it);
        if (sc > bestScore) {
          bestIdx = i;
          bestScore = sc;
        }
      }
    }
    if (bestIdx >= 0) {
      const next = inv.getItem(bestIdx);
      eq.setEquipment(slot, next);
      inv.setItem(bestIdx, cur);
    }
  }

  // Weapon: best score wins.
  const cur = eq.getEquipment("Mainhand");
  let bestIdx = -1;
  let bestScore = weaponScore(cur);
  for (let i = 0; i < inv.size; i++) {
    const s = weaponScore(inv.getItem(i));
    if (s > bestScore) {
      bestIdx = i;
      bestScore = s;
    }
  }
  if (bestIdx >= 0) {
    const next = inv.getItem(bestIdx);
    const curIsWeapon = cur && weaponInfo(cur.typeId);
    eq.setEquipment("Mainhand", next);
    inv.setItem(bestIdx, curIsWeapon ? cur : undefined);
  }

  setArmorProps(npc);
  refreshWeaponClass(npc);
}
