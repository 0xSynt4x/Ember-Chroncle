#!/usr/bin/env python3
"""Crop original PoE 3.19 passive icons from the vendored PoB sprite sheets.

Source (next to this repo, same vendor tree tools/import-pob-tree.mjs reads):
  ../vendor/PathOfBuilding-v2.67.2/src/TreeData/3_19/
    tree.lua              node icon paths + sprite coords (zoom 0.3835)
    skills-3.jpg          active icons   (normal 26px / notable 37px / keystone 52x53)
    skills-disabled-3.jpg inactive icons (same layout)
    mastery-active-selected-3.png  mastery icon, effect selected (86px)
    mastery-connected-3.png        mastery icon, available unselected

Coverage: every main-tree non-socket node (jewel sockets keep the local gem
glyph; their original icon is the blank MasteryBlank), every ascendancy
node, and every mastery cluster node. Images are deduplicated; nodes map by
PoB skill id to [active, inactive] image indexes. The circular mask the
original tree applies is baked into the WebP alpha so both the SVG tree and
plain <img> buttons render round icons without per-node clip paths.

Usage: python3 tools/fetch-talent-icons.py [--check]
"""
import base64
import io
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw

REPO = Path(__file__).resolve().parent.parent
TREE_DIR = REPO.parent / "vendor/PathOfBuilding-v2.67.2/src/TreeData/3_19"
OUT = REPO / "src/data/talent-icons.mjs"
ZOOM = 0.3835  # float key in tree.lua sprites, as parsed
QUALITY = 82


def read_tree():
    """Parse tree.lua data literals (one field per line), mirroring
    readTree() in tools/import-pob-tree.mjs. No Lua is executed."""
    lines = (TREE_DIR / "tree.lua").read_text(encoding="utf8").splitlines()
    if lines[0] != "return {":
        raise SystemExit("Unexpected tree export format")
    index = 1

    def table():
        nonlocal index
        keyed = lines[index].lstrip().startswith("[")
        result = {} if keyed else []
        while index < len(lines):
            line = lines[index].strip().removesuffix(",")
            index += 1
            if line == "}":
                return result
            if not line:
                continue
            field = re.match(r'^\[("[^"]+"|-?[0-9.]+)\]= (.*)$', line) if keyed else None
            if keyed and not field:
                raise SystemExit(f"Unexpected tree field at line {index}")
            literal = field.group(2) if keyed else line
            if literal == "{":
                value = table()
            elif literal == "{}":
                value = []
            else:
                value = json.loads(literal)
            if keyed:
                result[json.loads(field.group(1))] = value
            else:
                result.append(value)
        raise SystemExit("Incomplete tree export")

    return table()


def main_passives(tree):
    """Mirror mainPassives() in tools/import-pob-tree.mjs."""
    candidates = [
        n for n in tree["nodes"].values()
        if n.get("skill") and n.get("group") and not n.get("ascendancyName")
        and not n.get("isMastery") and not n.get("isProxy")
        and not tree["groups"][n["group"]].get("isProxy")
    ]
    by_id = {n["skill"]: n for n in candidates}
    reachable = {n["skill"] for n in candidates if n.get("classStartIndex") == 0}
    queue = list(reachable)
    while queue:
        node = by_id[queue.pop()]
        for linked in node.get("out", []) + node.get("in", []):
            linked = int(linked)
            if linked in by_id and linked not in reachable:
                reachable.add(linked)
                queue.append(linked)
    return [by_id[skill] for skill in reachable]


def category(node):
    if node.get("isKeystone"):
        return "keystone"
    if node.get("isNotable") or node.get("isJewelSocket"):
        return "notable"
    return "normal"


def circular(crop):
    """Bake the original round node mask into the alpha channel."""
    w, h = crop.size
    mask = Image.new("L", (w * 4, h * 4), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, w * 4 - 1, h * 4 - 1], fill=255)
    crop = crop.convert("RGBA")
    crop.putalpha(mask.resize((w, h), Image.LANCZOS))
    return crop


def encode(image):
    buf = io.BytesIO()
    image.save(buf, "WEBP", quality=QUALITY, method=6)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


def build():
    tree = read_tree()
    sprites = tree["sprites"]
    sheets = {
        "Active": Image.open(TREE_DIR / "skills-3.jpg").convert("RGB"),
        "Inactive": Image.open(TREE_DIR / "skills-disabled-3.jpg").convert("RGB"),
    }
    mastery_sheets = {
        # School rows only list unlocked clusters, so the two states shown
        # are selected (bright disc) and connected/available (gold glyph);
        # the dark mastery-3.png disc reads poorly at row size.
        "selected": (Image.open(TREE_DIR / "mastery-active-selected-3.png").convert("RGBA"),
                     "masteryActiveSelected", "activeIcon"),
        "connected": (Image.open(TREE_DIR / "mastery-connected-3.png").convert("RGBA"),
                      "masteryConnected", "inactiveIcon"),
    }

    main = [n for n in main_passives(tree) if not n.get("isJewelSocket")]
    asc_ids = sorted({int(i) for i in re.findall(
        r'"id":(\d+)', (REPO / "src/data/ascendancy-data.mjs").read_text(encoding="utf8"))})
    asc = []
    for skill in asc_ids:
        node = tree["nodes"].get(skill)
        if not node or not node.get("ascendancyName"):
            raise SystemExit(f"Ascendancy node {skill} not found in tree.lua")
        asc.append(node)
    mastery_text = (REPO / "src/data/pob-mastery-data.mjs").read_text(encoding="utf8")
    cluster_ids = sorted({int(i) for i in re.findall(
        r'"pobId":(\d+)', mastery_text.split("MASTERY_CLUSTERS", 1)[1])})

    images, image_index = [], {}

    def add_image(uri):
        if uri not in image_index:
            image_index[uri] = len(images)
            images.append(uri)
        return image_index[uri]

    # One crop per (category, icon path, state): the same icon path is drawn
    # at normal/notable/keystone sizes, so category is part of the identity.
    pair_index = {}
    nodes = main + asc
    pairs = sorted({(category(n), n["icon"]) for n in nodes},
                   key=lambda p: (["normal", "notable", "keystone"].index(p[0]), p[1]))
    for cat, icon in pairs:
        indexes = []
        for state in ("Active", "Inactive"):
            coord = sprites[cat + state][ZOOM]["coords"].get(icon)
            if not coord:
                raise SystemExit(f"No {cat}{state} sprite coord for {icon}")
            crop = sheets[state].crop(
                (coord["x"], coord["y"], coord["x"] + coord["w"], coord["y"] + coord["h"]))
            indexes.append(add_image(encode(circular(crop))))
        pair_index[(cat, icon)] = indexes

    node_icons = {n["skill"]: pair_index[(category(n), n["icon"])] for n in nodes}
    if len(node_icons) != len(nodes):
        raise SystemExit("Main/ascendancy PoB id collision")

    mastery_icons = {}
    for skill in cluster_ids:
        node = tree["nodes"].get(skill)
        indexes = []
        for sheet, sprite, field in mastery_sheets.values():
            coord = sprites[sprite][ZOOM]["coords"].get(node[field]) if node else None
            if not coord:
                raise SystemExit(f"No {sprite} sprite coord for cluster node {skill}")
            crop = sheet.crop(
                (coord["x"], coord["y"], coord["x"] + coord["w"], coord["y"] + coord["h"]))
            indexes.append(add_image(encode(crop)))
        mastery_icons[skill] = indexes

    starts = sum(1 for n in main if n.get("classStartIndex") is not None)
    header = (
        "// Generated by tools/fetch-talent-icons.py from the vendored PoB 3.19\n"
        "// sprite sheets (skills-3.jpg / skills-disabled-3.jpg /\n"
        "// mastery-active-selected-3.png / mastery-connected-3.png,\n"
        "// zoom 0.3835 coords in TreeData/3_19/tree.lua). Do not edit by hand.\n"
        "// Icons (c) Grinding Gear Games. WebP data URIs, deduplicated; the\n"
        "// round node mask is baked into the alpha (mastery keeps its own).\n"
        f"// Coverage: main tree {len(main)} non-socket nodes (incl. {starts} class\n"
        f"// starts; jewel sockets keep the local gem glyph), ascendancy\n"
        f"// {len(asc)} nodes, mastery clusters {len(mastery_icons)}; "
        f"{len(images)} deduped images.\n"
    )
    rows = lambda items: ",\n".join(items)
    body = (
        header
        + "export const TALENT_ICON_IMAGES = [\n"
        + rows(f'"{uri}"' for uri in images)
        + "\n];\n"
        + "// PoB skill id -> [active, inactive] index into TALENT_ICON_IMAGES.\n"
        + "export const TALENT_NODE_ICONS = {\n"
        + rows(f"{skill}:[{pair[0]},{pair[1]}]" for skill, pair in sorted(node_icons.items()))
        + "\n};\n"
        + "// Mastery cluster PoB skill id -> [selected, connected] indexes.\n"
        + "export const MASTERY_NODE_ICONS = {\n"
        + rows(f"{skill}:[{pair[0]},{pair[1]}]" for skill, pair in sorted(mastery_icons.items()))
        + "\n};\n"
        + "export const talentIconUri = (pobId, allocated) => {\n"
        + "  const pair = TALENT_NODE_ICONS[pobId];\n"
        + "  return pair ? TALENT_ICON_IMAGES[pair[allocated ? 0 : 1]] : '';\n"
        + "};\n"
        + "export const masteryIconUri = (pobId, selected) => {\n"
        + "  const pair = MASTERY_NODE_ICONS[pobId];\n"
        + "  return pair ? TALENT_ICON_IMAGES[pair[selected ? 0 : 1]] : '';\n"
        + "};\n"
    )
    return body, len(main), len(asc), len(mastery_icons), len(images)


def main():
    body, main_count, asc_count, mastery_count, image_count = build()
    if "--check" in sys.argv:
        if OUT.read_text(encoding="utf8") != body:
            raise SystemExit("Run python3 tools/fetch-talent-icons.py to refresh talent icons.")
        print("talent icons up to date")
        return
    OUT.write_text(body, encoding="utf8")
    print(f"{main_count} main + {asc_count} ascendancy nodes, "
          f"{mastery_count} mastery clusters, {image_count} deduped images, "
          f"{len(body.encode()) / 1024:.0f} KiB -> {OUT.relative_to(REPO)}")


if __name__ == "__main__":
    main()
