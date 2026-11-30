// ============================================================================
// YouTuber NPCs (yt5) - config.js
// All settings in one place. Ids use the "yt5" namespace so this add-on never
// clashes with the older YouTuber NPCs add-ons.
// ============================================================================
export const CONFIG = {
  debug: false,
  maxNameLength: 24,
};

export const TYPE_IDS = ["yt5:steve_youtuber", "yt5:alex_youtuber"];
export const FAMILY = "yt5_youtuber";
export const SLIM_TYPE = "yt5:alex_youtuber"; // default arm width for names without a skin

// Dynamic properties (saved on each NPC)
export const PROPS = {
  name: "yt5:name",
  team: "yt5:team",
  cls: "yt5:cls",
};

// Factions (cosmetic only, no combat role). The ORDER is the value of the entity property yt5:faction, which the resource pack uses to pick the
// armor color design + trim (see tools/build_trims.py: same order). Index 0 (others) = plain vanilla armor.
export const TEAM_IDS = ["others", "squad", "pelites", "popularmmos", "dream", "lifesteal", "rich"];
export const DEFAULT_TEAM = "others";

// Stance tags: /tag @e[type=yt5:steve_youtuber,c=1,r=5] add yt_ally   (or yt_enemy / yt_neutral)
export const TAG_ALLY = "yt_ally";
export const TAG_ENEMY = "yt_enemy";
export const TAG_NEUTRAL = "yt_neutral";

// ---- Gear ---------------------------------------------------------------------
// tex = value of the yt5:armor_* property the resource pack draws (1 leather .. 6 netherite)
export const ARMOR_TIERS = {
  leather: { score: 1, tex: 1 },
  golden: { score: 2, tex: 4 },
  chainmail: { score: 3, tex: 2 },
  iron: { score: 4, tex: 3 },
  diamond: { score: 5, tex: 5 },
  netherite: { score: 6, tex: 6 },
};
// tier = melee damage group the weapon puts the NPC in: low 5, mid 7, high 9 (enchanted high = max 11)
export const WEAPONS = {
  wooden_sword: { score: 10, dmg: "low" }, golden_sword: { score: 11, dmg: "low" }, stone_sword: { score: 12, dmg: "low" },
  iron_sword: { score: 14, dmg: "mid" }, diamond_sword: { score: 17, dmg: "high" }, netherite_sword: { score: 20, dmg: "high" },
  wooden_axe: { score: 8, dmg: "low" }, golden_axe: { score: 9, dmg: "low" }, stone_axe: { score: 10, dmg: "low" },
  iron_axe: { score: 12, dmg: "mid" }, diamond_axe: { score: 15, dmg: "high" }, netherite_axe: { score: 18, dmg: "high" },
  wooden_spear: { score: 9, dmg: "low" }, golden_spear: { score: 10, dmg: "low" }, stone_spear: { score: 11, dmg: "low" },
  copper_spear: { score: 12, dmg: "low" }, iron_spear: { score: 13, dmg: "mid" }, diamond_spear: { score: 16, dmg: "high" },
  netherite_spear: { score: 19, dmg: "high" },
};
// Order of the held-weapon models in the resource pack: property yt5:weapon = position in this list + 1 (0 = none).
export const WEAPON_MODELS = Object.keys(WEAPONS);
export const WEAPON_PROP = "yt5:weapon";
export const ENCHANTED_BONUS = 10; // enchanted gear always outranks plain gear

// ---- Battle kits (hold a block, right-click the NPC) ---------------------------
export const KIT = {
  triggerItems: { "minecraft:diamond_block": "diamond", "minecraft:netherite_block": "netherite" },
  consumeInCreative: false,
  cost: 1,
  weaponChoices: ["sword", "axe", "spear"], // one is picked at random
  particle: "minecraft:totem_particle",
  sound: "random.anvil_use",
};
// Used ONLY by tools/build_kit_loot.py to generate loot_tables/yt5/kit/. The game script no longer enchants anything.
export const KIT_ENCHANTS = {
  helmet: [["protection", 4], ["respiration", 3], ["aqua_affinity", 1], ["unbreaking", 3], ["mending", 1]],
  chestplate: [["protection", 4], ["unbreaking", 3], ["mending", 1]],
  leggings: [["protection", 4], ["swift_sneak", 3], ["unbreaking", 3], ["mending", 1]],
  boots: [["protection", 4], ["feather_falling", 4], ["depth_strider", 3], ["soul_speed", 3], ["unbreaking", 3], ["mending", 1]],
  sword: [["sharpness", 5], ["fire_aspect", 2], ["looting", 3], ["unbreaking", 3], ["mending", 1]],
  axe: [["sharpness", 5], ["efficiency", 5], ["fortune", 3], ["unbreaking", 3], ["mending", 1]],
  spear: [["sharpness", 5], ["fire_aspect", 2], ["looting", 3], ["unbreaking", 3], ["mending", 1], ["lunge", 3]],
};

// ---- Dispensers --------------------------------------------------------------
export const DISPENSE = {
  blocks: ["minecraft:dispenser", "minecraft:dropper"],
  blockSearch: 1.6, // blocks around a spawned item searched for a dispenser
  npcRange: 3, //      NPC must be this close to the item
  checkDelays: [1, 6, 14], // ticks after the item appeared when it is looked at again
};

// ---- yt_ally following ---------------------------------------------------------------
// An ally that is farther than walkDistance from the nearest player walks back to them (not while it is attacking
// a zombie variant). Farther than teleportDistance it is teleported next to them.
export const ALLY_FOLLOW = {
  interval: 2,
  walkDistance: 15,
  teleportDistance: 20,
  stopDistance: 3, // walking ends when this close
  stepLength: 0.5,
};

// ---- yt_enemy herding (same idea as the Zombie Apocalypse horde: no leaders, only numbers) -----------------
// Every enemy NPC without a target looks for the biggest crowd of enemy NPCs within rallyRange and is pushed toward
// the centre of that crowd. Enemies that are hunting something are left to their normal AI.
export const HERD = {
  cycle: 4, //          ticks between herd updates
  groupRadius: 12, //   enemies this close count as one crowd
  maxDy: 12, //         ...and must be within this height difference
  rallyRange: 56, //    look for a bigger crowd this far away
  stayRadius: 3.5, //   inside this distance of the crowd centre no push is needed
  pushGround: 0.2, //   push per cycle, walking
  pushWater: 0.14, //   push per cycle, swimming
  maxGroup: 80, //      crowds this big stop attracting more
  maxPerDim: 600, //    safety cap per dimension per cycle
};

// ---- Attack reach against zombie variants ---------------------------------------------------
// Attack speed 2 (melee speed multiplier 2, cooldown 0.5 s) is permanent and lives in the entity JSON.
// While an NPC's target is a zombie variant its melee reach multiplier is raised to REACH.zombie (entity JSON group
// "yt5:reach_zombie") so it hits from about the distance a Bedrock player does (3 blocks). The normal reach is 1.0.
// Tune REACH.zombie here AND in the group in entities/*.json if you want it longer / shorter.
export const REACH = {
  interval: 4,
  zombie: 5.0,
};

// ---- Sitting -----------------------------------------------------------------------
// Right-click an NPC with an EMPTY hand to make it sit / stand up.
// A sitting NPC plays the sit pose and cannot move (no walking, following, teleporting or herding).
// Anyone hitting it makes it stand up. Dev command: /scriptevent yt5:sit toggles the nearest NPC.
export const SIT = {
  enabled: true,
  standOnHit: true,
  sitText: "§e{name} is sitting.",
  standText: "§e{name} stands up.",
};
