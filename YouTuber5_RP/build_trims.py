#!/usr/bin/env python3
"""
YouTuber NPCs - faction armor trims and combat behavior generator.

Armor keeps the original vanilla texture and color unchanged. Only the vanilla trim
pattern is composited, with faction-specific trim materials and patterns per armor
layer (layer 1: helmet/chest/boots; layer 2: leggings).

Also patches the RP texture/controller references and both BP entity target rules so
zombie-family targets must be visible and zombified piglins are included. Weapons
continue to use vanilla item textures; no item/enchantment data is changed.

Usage: python3 build_trims.py <vanilla resource_pack/textures dir> <YouTuber RP dir> [YouTuber BP dir]
"""
import json
import os
import sys
from PIL import Image

VANILLA = sys.argv[1] if len(sys.argv) > 1 else "bedrock-samples/resource_pack/textures"
RP = sys.argv[2] if len(sys.argv) > 2 else "YouTuber5_RP"
BP = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(os.path.abspath(RP)), "YouTuber5_BP")

TIERS = ["leather", "chain", "iron", "gold", "diamond", "netherite"]
TIER_MATERIAL = {"iron": "iron", "gold": "gold", "diamond": "diamond", "netherite": "netherite"}

# Pattern/material are keyed by armor texture layer. Index remains yt5:faction.
# Layer 1 is shared by helmet, chestplate and boots in the vanilla armor atlas.
FACTIONS = [
    dict(id="others", patterns={1: None, 2: None}, materials={1: None, 2: None},
         why="Unaffiliated NPCs keep plain vanilla armor."),
    dict(id="squad", patterns={1: "cross", 2: "ward"}, materials={1: "copper", 2: "iron"},
         why="Rebuilders: clean cross-bracing in copper with a sturdy iron ward on the leggings."),
    dict(id="pelites", patterns={1: "bolt", 2: "flow"}, materials={1: "gold", 2: "gold"},
         why="PVP elites: sharp gold bolt accents with flowing gold leggings trim."),
    dict(id="popularmmos", patterns={1: "vex", 2: "spire"}, materials={1: "diamond", 2: "diamond"},
         why="A ghostly violet identity finished with cool diamond-blue trim."),
    dict(id="dream", patterns={1: "eye", 2: "silence"}, materials={1: "quartz", 2: "quartz"},
         why="A watchful eye and quiet geometric accents in pale quartz."),
    dict(id="lifesteal", patterns={1: "rib", 2: "snout"}, materials={1: "redstone", 2: "redstone"},
         why="Rib-like chest detailing and a sharp redstone finish."),
    dict(id="rich", patterns={1: "dune", 2: "host"}, materials={1: "emerald", 2: "emerald"},
         why="Desert treasure motifs and rich emerald trim."),
]


def load(path):
    with Image.open(path) as image:
        return image.convert("RGBA")


def armor_base(tier, layer):
    base = os.path.join(VANILLA, "models/armor", f"{tier}_{layer}")
    for ext in (".png", ".tga"):
        if os.path.exists(base + ext):
            return load(base + ext)
    raise FileNotFoundError(base)


def palette(material, darker):
    suffix = "_darker" if darker and os.path.exists(os.path.join(VANILLA, f"trims/color_palettes/{material}_darker.png")) else ""
    path = os.path.join(VANILLA, f"trims/color_palettes/{material}{suffix}.png")
    with Image.open(path) as image:
        im = image.convert("RGB")
        return [im.getpixel((x, 0)) for x in range(8)]


def apply_trim(img, pattern, layer, pal):
    filename = pattern + ("" if layer == 1 else "_leggings") + ".png"
    with Image.open(os.path.join(VANILLA, "trims", filename)) as image:
        pat = image.convert("RGBA")
    if pat.size != img.size:
        raise ValueError(f"Trim {filename} has size {pat.size}, armor texture has size {img.size}")
    pp = pat.load()
    out = img.copy()
    op = out.load()
    for y in range(pat.height):
        for x in range(pat.width):
            _, g, _, a = pp[x, y]
            if a == 0:
                continue
            slot = max(0, min(7, round((224 - g) / 32)))
            # Keep the pattern's antialias/alpha coverage, while preserving all base pixels.
            op[x, y] = pal[slot] + (a,)
    return out


def generate():
    out_dir = os.path.join(RP, "textures/entity/yt5/armor")
    os.makedirs(out_dir, exist_ok=True)
    written = 0
    for fi, faction in enumerate(FACTIONS):
        for tier in TIERS:
            for layer in (1, 2):
                pattern = faction["patterns"][layer]
                material = faction["materials"][layer]
                if pattern is None or material is None:
                    continue
                img = armor_base(tier, layer)  # intentionally no faction tint: vanilla armor colors stay intact
                pal = palette(material, TIER_MATERIAL.get(tier) == material)
                apply_trim(img, pattern, layer, pal).save(os.path.join(out_dir, f"f{fi}_{tier}_{layer}.png"))
                written += 1
    print("armor textures written:", written)


def tex_path(fi, tier, layer):
    if FACTIONS[fi]["patterns"][layer] is None:
        return f"textures/models/armor/{tier}_{layer}"
    return f"textures/entity/yt5/armor/f{fi}_{tier}_{layer}"


def vanilla_weapon_path(name):
    mat, kind = name.rsplit("_", 1)
    mat = {"wooden": "wood", "golden": "gold"}.get(mat, mat)
    return f"textures/items/spear/{mat}_spear" if kind == "spear" else f"textures/items/{mat}_{kind}"


def patch_rp():
    for filename in ("steve_youtuber.entity.json", "alex_youtuber.entity.json"):
        path = os.path.join(RP, "entity", filename)
        with open(path, encoding="utf-8") as source:
            data = json.load(source)
        textures = data["minecraft:client_entity"]["description"]["textures"]
        for key in [key for key in textures if key.startswith(("a1_", "a2_"))]:
            del textures[key]
        for fi in range(len(FACTIONS)):
            for ti, tier in enumerate(TIERS, 1):
                for layer in (1, 2):
                    textures[f"a{layer}_f{fi}_{ti}"] = tex_path(fi, tier, layer)
        for key in [key for key in textures if key.startswith("w_")]:
            textures[key] = vanilla_weapon_path(key[2:])
        with open(path, "w", encoding="utf-8") as output:
            json.dump(data, output, indent=1)

    path = os.path.join(RP, "render_controllers/yt5_humanoid.render_controllers.json")
    with open(path, encoding="utf-8") as source:
        data = json.load(source)
    for name, prop, layer in (("head", "armor_head", 1), ("chest", "armor_chest", 1),
                              ("legs", "armor_legs", 2), ("feet", "armor_feet", 1)):
        controller = data["render_controllers"][f"controller.render.yt5_armor_{name}"]
        array = f"Array.armor{layer}"
        controller["arrays"] = {"textures": {array: [
            f"Texture.a{layer}_f{fi}_{ti}" for fi in range(len(FACTIONS)) for ti in range(1, 7)
        ]}}
        controller["textures"] = [f"{array}[query.property('yt5:faction') * 6 + Math.max(0, query.property('yt5:{prop}') - 1)]"]
    with open(path, "w", encoding="utf-8") as output:
        json.dump(data, output, indent=1)


def patch_behavior_pack():
    """Require line of sight for combat targets and cover zombified piglins too."""
    for filename in ("steve_youtuber.json", "alex_youtuber.json"):
        path = os.path.join(BP, "entities", filename)
        if not os.path.isfile(path):
            continue
        with open(path, encoding="utf-8") as source:
            data = json.load(source)
        components = data["minecraft:entity"]["components"]
        target = components.get("minecraft:behavior.nearest_prioritized_attackable_target")
        if not target:
            continue
        target["must_see"] = True
        entity_types = target.setdefault("entity_types", [])
        piglin_filter = {"all_of": [{"test": "is_family", "subject": "other", "value": "zombified_piglin"}]}
        exists = any(piglin_filter == entry.get("filters") for entry in entity_types)
        if not exists:
            entity_types.insert(1, {"priority": 0, "max_dist": 32, "filters": piglin_filter})
        with open(path, "w", encoding="utf-8") as output:
            json.dump(data, output, indent=2)


def main():
    generate()
    patch_rp()
    patch_behavior_pack()
    summary = [dict(index=i, **faction) for i, faction in enumerate(FACTIONS)]
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "faction_designs.json"), "w", encoding="utf-8") as output:
        json.dump(summary, output, indent=2)
    print("resource pack and available behavior pack patched")


if __name__ == "__main__":
    main()
