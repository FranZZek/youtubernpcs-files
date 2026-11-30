// ============================================================================
// YouTuber NPCs (yt5) - teams.js (factions: look only)
// The NPC's name decides its faction (name -> roster, or via the skin's canonical name; unknown names are "others").
// A faction is NOT a role: it adds no entity family, no targeting and no friendly-fire rules. It only sets the
// property yt5:faction, which the resource pack uses to draw any armor the NPC wears in the faction's color design
// + armor trim (see tools/build_trims.py). Fighting is decided only by the stance tags and the zombie rule.
// ============================================================================
import { DEFAULT_TEAM, PROPS, TEAM_IDS } from "./config.js";
import { TEAM_ROSTERS } from "./teamData.js";
import { debug, getName, getProp, isValidEntity, isYouTuber, lookupSkin, normalizeKey, setProp, triggerEvent } from "./utils.js";

const KEY_TO_TEAM = new Map();
for (const [team, keys] of Object.entries(TEAM_ROSTERS)) {
  if (!TEAM_IDS.includes(team)) continue;
  for (const k of keys) KEY_TO_TEAM.set(k, team);
}

export function teamIdForName(name) {
  const key = normalizeKey(name);
  if (key && KEY_TO_TEAM.has(key)) return KEY_TO_TEAM.get(key);
  const skin = lookupSkin(name);
  if (skin) {
    const k2 = normalizeKey(skin.name);
    if (KEY_TO_TEAM.has(k2)) return KEY_TO_TEAM.get(k2);
  }
  return DEFAULT_TEAM;
}

export function getTeam(npc) {
  const v = getProp(npc, PROPS.team);
  return typeof v === "string" ? v : DEFAULT_TEAM;
}

/** Put the NPC on a faction (triggers the entity-JSON event that only sets yt5:faction (armor look)). */
export function setTeam(npc, id, force = false) {
  if (!isValidEntity(npc)) return false;
  const next = TEAM_IDS.includes(id) ? id : DEFAULT_TEAM;
  if (!force && getProp(npc, PROPS.team) === next) return false;
  setProp(npc, PROPS.team, next);
  triggerEvent(npc, `yt5:team_${next}`);
  debug("team", getName(npc), "->", next);
  return true;
}

export function applyTeamForName(npc) {
  const prev = getProp(npc, PROPS.team);
  return setTeam(npc, teamIdForName(getName(npc)), typeof prev !== "string");
}
