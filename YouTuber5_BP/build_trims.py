#!/usr/bin/env python3
"""
YouTuber NPCs 1.5.1 - build_trims.py
Pre-generates the faction armor look (color design + vanilla armor trim) and wires it into the resource pack.

What it does
  1. For every faction x armor tier x armor layer it takes the VANILLA armor texture (leather, chainmail, iron, gold,
     diamond, netherite), tints it to the faction color, then lays the VANILLA trim pattern on top, colored with the
     VANILLA trim-material palette (exactly the way the game colors a trim: pattern gray level -> palette slot).
     Result: textures/entity/yt5/armor/f<faction>_<tier>_<layer>.png   (6 factions x 6 tiers x 2 layers = 72 files)
  2. Patches both client entity files + the render controllers so the armor picks its texture from the NPC's faction.
  3. Writes faction_designs.json (a readable summary of every design).
Weapons are NOT generated: the client entity points at the vanilla item textures (textures/items/...).
Enchantments are never touched: this only changes what the armor model looks like, not the items.

Usage:  python3 build_trims.py <vanilla resource_pack/textures dir> <YouTuber RP dir>
        (vanilla assets: https://github.com/Mojang/bedrock-samples -> resource_pack/textures)
"""
import json, sys, os
from PIL import Image

VANILLA = sys.argv[1] if len(sys.argv) > 1 else "bedrock-samples/resource_pack/textures"
RP = sys.argv[2] if len(sys.argv) > 2 else "YouTuber5_RP"

TIERS = ["leather", "chain", "iron", "gold", "diamond", "netherite"]        # property yt5:armor_* = 1..6
TIER_MATERIAL = {"iron": "iron", "gold": "gold", "diamond": "diamond", "netherite": "netherite"}  # trim uses the *_darker palette on same-material armor

# faction index = value of the entity property yt5:faction.  0 = no trim, plain vanilla armor.
FACTIONS = [
    dict(id="others",      tint=None,            pattern=None,       material=None,
         why="Unaffiliated NPCs keep plain vanilla armor."),
    dict(id="squad",       tint=(30, 140, 150),  pattern="sentry",   material="copper",
         why="Sentry = the lookout / guard pattern. Teal armor with copper trim: a disciplined crew."),
    dict(id="pelites",     tint=(45, 90, 205),   pattern="bolt",     material="gold",
         why="PVP elites. Bolt = speed and reflexes, gold trim = the elite rank, on royal-blue armor."),
    dict(id="popularmmos", tint=(120, 70, 200),  pattern="vex",      material="diamond",
         why="Vex = the ghostly whisperer. Violet armor with a cold diamond-cyan trim."),
    dict(id="dream",       tint=(40, 150, 60),   pattern="eye",      material="quartz",
         why="Psychological. Eye = always watching, mind games. Green armor with a pale white trim, like a mask."),
    dict(id="lifesteal",   tint=(92, 5, 12) ,    pattern="rib",      material="redstone",
         why="Physically brutal and cruel. Rib = bone and ribcage. Blood-red armor with bright redstone-red trim."),
    dict(id="rich",        tint=(212, 168, 38),  pattern="dune",     material="emerald",
         why="Dune = desert-temple treasure. Golden armor with emerald (money-green) trim."),
]
TINT_STRENGTH = 0.78   # 0 = vanilla colors, 1 = pure faction color (light/dark detail of the armor is always kept)
LUM_REF = 150.0


def load(path):
    return Image.open(path).convert("RGBA")


def armor_base(tier, layer):
    base = os.path.join(VANILLA, "models/armor", f"{tier}_{layer}")
    for ext in (".png", ".tga"):                      # leather is a .tga in the vanilla pack
        if os.path.exists(base + ext):
            return load(base + ext)
    raise FileNotFoundError(base)


def palette(material, darker):
    name = material + ("_darker" if darker and os.path.exists(os.path.join(VANILLA, f"trims/color_palettes/{material}_darker.png")) else "")
    im = Image.open(os.path.join(VANILLA, f"trims/color_palettes/{name}.png")).convert("RGB")
    return [im.getpixel((x, 0)) for x in range(8)]


def tint(img, color):
    px = img.load()
    out = img.copy(); op = out.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            k = lum / LUM_REF
            t = tuple(min(255, int(c * k)) for c in color)
            op[x, y] = tuple(int(o * (1 - TINT_STRENGTH) + n * TINT_STRENGTH) for o, n in zip((r, g, b), t)) + (a,)
    return out


def apply_trim(img, pattern, layer, pal):
    pat = load(os.path.join(VANILLA, "trims", pattern + ("" if layer == 1 else "_leggings") + ".png"))
    pp = pat.load(); out = img.copy(); op = out.load()
    for y in range(pat.height):
        for x in range(pat.width):
            r, g, b, a = pp[x, y]
            if a == 0:
                continue
            slot = max(0, min(7, round((224 - g) / 32)))      # trim_palette.png: gray 224,192,...,0 -> slot 0..7
            op[x, y] = pal[slot] + (255,)
    return out


def generate():
    out_dir = os.path.join(RP, "textures/entity/yt5/armor")
    os.makedirs(out_dir, exist_ok=True)
    n = 0
    for fi, f in enumerate(FACTIONS):
        if f["tint"] is None:
            continue
        for tier in TIERS:
            for layer in (1, 2):
                img = tint(armor_base(tier, layer), f["tint"])
                pal = palette(f["material"], TIER_MATERIAL.get(tier) == f["material"])
                img = apply_trim(img, f["pattern"], layer, pal)
                img.save(os.path.join(out_dir, f"f{fi}_{tier}_{layer}.png")); n += 1
    print("armor textures written:", n)


def tex_path(fi, tier, layer):
    if FACTIONS[fi]["tint"] is None:
        return f"textures/models/armor/{tier}_{layer}"        # vanilla
    return f"textures/entity/yt5/armor/f{fi}_{tier}_{layer}"


# vanilla item texture paths for the held weapons (Bedrock names: wood_*, gold_*, spears in items/spear/)
def vanilla_weapon_path(name):                                  # name like "golden_sword"
    mat, kind = name.rsplit("_", 1)
    mat = {"wooden": "wood", "golden": "gold"}.get(mat, mat)
    return f"textures/items/spear/{mat}_spear" if kind == "spear" else f"textures/items/{mat}_{kind}"


def patch_rp():
    for fn in ("steve_youtuber.entity.json", "alex_youtuber.entity.json"):
        p = os.path.join(RP, "entity", fn)
        d = json.load(open(p, encoding="utf-8"))
        tx = d["minecraft:client_entity"]["description"]["textures"]
        for k in [k for k in tx if k.startswith(("a1_", "a2_"))]:
            del tx[k]
        for fi in range(len(FACTIONS)):
            for ti, tier in enumerate(TIERS, 1):
                for layer in (1, 2):
                    tx[f"a{layer}_f{fi}_{ti}"] = tex_path(fi, tier, layer)
        for k in [k for k in tx if k.startswith("w_")]:
            tx[k] = vanilla_weapon_path(k[2:])
        json.dump(d, open(p, "w", encoding="utf-8"), indent=1)
    p = os.path.join(RP, "render_controllers/yt5_humanoid.render_controllers.json")
    d = json.load(open(p, encoding="utf-8"))
    for name, prop, layer in (("head", "armor_head", 1), ("chest", "armor_chest", 1), ("legs", "armor_legs", 2), ("feet", "armor_feet", 1)):
        rc = d["render_controllers"][f"controller.render.yt5_armor_{name}"]
        arr = f"Array.armor{layer}"
        rc["arrays"] = {"textures": {arr: [f"Texture.a{layer}_f{fi}_{ti}" for fi in range(len(FACTIONS)) for ti in range(1, 7)]}}
        rc["textures"] = [f"{arr}[query.property('yt5:faction') * 6 + Math.max(0, query.property('yt5:{prop}') - 1)]"]
    json.dump(d, open(p, "w", encoding="utf-8"), indent=1)


if __name__ == "__main__":
    generate()
    patch_rp()
    json.dump([dict(index=i, **{k: v for k, v in f.items() if k != "tint"}, tint=list(f["tint"]) if f["tint"] else None)
               for i, f in enumerate(FACTIONS)], open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "faction_designs.json"), "w"), indent=2)
    print("resource pack patched")
