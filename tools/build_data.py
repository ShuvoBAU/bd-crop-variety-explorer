"""
Build assets/data.js for the Bangladesh crop variety site from the stocktake workbook.

Usage (from the crop_variety_site folder):
    python tools/build_data.py
    python tools/build_data.py "path/to/Bangladesh_Stocktake.xlsx"

With no argument it looks for the newest Bangladesh_Stocktake*.xlsx in the folder above
this site. It reads only the BD_innovation_latest sheet and writes only the fields the
site shows, so nothing else from the workbook ends up on GitHub.

CGIAR rule: a row is CGIAR when column AK ("CGIAR/Name of the institute") names a CGIAR
centre. It is non-CGIAR when AK is blank, starts with "No ...", or says there was no
CGIAR genetic contribution (dissemination-only rows). Use OVERRIDES below to flip a row.
"""
import datetime
import glob
import json
import os
import re
import sys
from collections import Counter, OrderedDict

import openpyxl

SHEET = "BD_innovation_latest"
FIRST_DATA_ROW = 4  # rows 1-3 are headers

# Column letters in the sheet
COL = {
    "group": "B",  # Enterprize/crops/non-crops/aquaculture category
    "name": "C",  # Innovation/Variety name
    "local_name": "D",
    "year": "E",
    "type": "G",
    "origin": "H",
    "genetic_line": "I",
    "parental_line": "J",
    "cgiar_inst": "AK",
    "ecosystem": "AI",
}
# Season-split measures: (key, label, [Aus/Kharif-1, Aman/Kharif-2, Boro/Rabi])
SEASONAL = [
    ("yield_potential", "Yield potential (t/ha)", ["L", "M", "N"]),
    ("onfarm_yield", "On-farm yield", ["O", "P", "Q"]),
    ("duration", "Growth duration (days)", ["R", "S", "T"]),
    ("height", "Plant height (cm)", ["U", "V", "W"]),
]
TRAIT_COLS = ["X", "Y", "Z", "AA"]  # Notable characteristics 1-4

# How sheet groups (column B) appear in the first dropdown.
# key -> (display name, menu section, sub-list label or None)
GROUPS = OrderedDict([
    ("Rice", ("Rice", "Crops", None)),
    ("Potato", ("Potato", "Crops", "Potato")),
    ("LOCAL POTATO VARITIES", ("Potato", "Crops", "Local potato varieties")),
    ("BADC potato", ("Potato", "Crops", "BADC potato")),
    ("BAU potato", ("Potato", "Crops", "BAU potato")),
    ("Sweet potato", ("Sweet potato", "Crops", "Sweet potato")),
    ("BAU sweet potato", ("Sweet potato", "Crops", "BAU sweet potato")),
    ("BARI sweet potato", ("Sweet potato", "Crops", "BARI sweet potato")),
    ("WHEAT", ("Wheat", "Crops", None)),
    ("Maize", ("Maize", "Crops", None)),
    ("PEANUT", ("Peanut", "Crops", None)),
    ("Chickpea", ("Chickpea", "Crops", None)),
    ("LENTIL", ("Lentil", "Crops", None)),
    ("Major Carp", ("Major carp", "Fish", None)),
    ("HILSA", ("Hilsa", "Fish", None)),
    ("TILAPIA", ("Tilapia", "Fish", None)),
    ("Breeding, Fry Production and Culture Systems",
     ("Fish breeding, fry production & culture", "Other innovations", None)),
    ("Natural Resource Management", ("Natural resource management", "Other innovations", None)),
    ("CROSS CUTTING", ("Cross-cutting projects", "Other innovations", None)),
    ("MECHANIZATION", ("Mechanization", "Other innovations", None)),
])

CGIAR_CENTRES = [
    "CGIAR", "IRRI", "CIMMYT", "International Potato Center", "CIP", "ICRISAT", "ICARDA",
    "WorldFish", "ICLARM", "IWMI", "AfricaRice", "HarvestPlus", "IFPRI", "ILRI", "IITA",
    "CIAT", "Bioversity", "ICRAF", "CIFOR",
]
# Manual corrections: {"<variety id>": True (CGIAR) / False (non-CGIAR)}
OVERRIDES = {}


def col_idx(letter):
    return openpyxl.utils.column_index_from_string(letter) - 1


def clean(v):
    """Cell value -> display string ('' when empty). Numbers keep their written precision."""
    if v is None:
        return ""
    if isinstance(v, bool):
        return str(v)
    if isinstance(v, int):
        return str(v)
    if isinstance(v, float):
        return str(int(v)) if v.is_integer() else ("%.4f" % v).rstrip("0").rstrip(".")
    if isinstance(v, (datetime.date, datetime.datetime)):
        return v.strftime("%Y-%m-%d")
    s = str(v).replace("\r\n", "\n").replace("\r", "\n").replace("\t", " ")
    s = "\n".join(re.sub(r"[  ]+", " ", line).strip() for line in s.split("\n"))
    s = re.sub(r"\n{3,}", "\n\n", s).strip()
    return s


def is_cgiar(ak_text):
    if not ak_text:
        return False
    low = ak_text.lower()
    if low.startswith("no "):
        return False
    if "no cgiar genetic contribution" in low:
        return False
    return any(c.lower() in low for c in CGIAR_CENTRES)


def slug(s):
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return s[:60].strip("-") or "item"


def find_workbook(site_dir):
    hits = sorted(glob.glob(os.path.join(os.path.dirname(site_dir), "Bangladesh_Stocktake*.xlsx")),
                  key=os.path.getmtime)
    hits = [h for h in hits if not os.path.basename(h).startswith("~$")]
    if not hits:
        sys.exit("No Bangladesh_Stocktake*.xlsx found next to the site folder; pass the path.")
    return hits[-1]


def main():
    site_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    xlsx = sys.argv[1] if len(sys.argv) > 1 else find_workbook(site_dir)
    wb = openpyxl.load_workbook(xlsx, read_only=True, data_only=True)
    ws = wb[SHEET]
    rows = [list(r) + [None] * 80 for r in ws.iter_rows(values_only=True)]

    varieties, used_ids, unknown_groups = [], Counter(), Counter()
    for rownum, r in enumerate(rows, start=1):
        if rownum < FIRST_DATA_ROW:
            continue
        name = clean(r[col_idx(COL["name"])])
        if not name:
            continue  # section header or empty row
        group_raw = clean(r[col_idx(COL["group"])])
        if group_raw not in GROUPS:
            unknown_groups[group_raw] += 1
            crop, section, sub = group_raw or "Other", "Other innovations", None
        else:
            crop, section, sub = GROUPS[group_raw]

        base = slug(crop) + "/" + slug(name)
        used_ids[base] += 1
        vid = base if used_ids[base] == 1 else "%s-%d" % (base, used_ids[base])

        ak = clean(r[col_idx(COL["cgiar_inst"])])
        cg = OVERRIDES.get(vid, is_cgiar(ak))

        seasonal = {}
        for key, _label, letters in SEASONAL:
            seasonal[key] = [clean(r[col_idx(c)]) for c in letters]

        varieties.append(OrderedDict([
            ("id", vid),
            ("crop", crop),
            ("section", section),
            ("sub", sub or ""),
            ("cgiar", cg),
            ("name", name),
            ("local_name", clean(r[col_idx(COL["local_name"])])),
            ("year", clean(r[col_idx(COL["year"])])),
            ("type", clean(r[col_idx(COL["type"])])),
            ("origin", clean(r[col_idx(COL["origin"])])),
            ("genetic_line", clean(r[col_idx(COL["genetic_line"])])),
            ("parental_line", clean(r[col_idx(COL["parental_line"])])),
            ("seasonal", seasonal),
            ("traits", [t for t in (clean(r[col_idx(c)]) for c in TRAIT_COLS) if t]),
            ("ecosystem", clean(r[col_idx(COL["ecosystem"])])),
        ]))

    # Crop list in menu order (sheet order within each section)
    crops = OrderedDict()
    for v in varieties:
        c = crops.setdefault(v["crop"], {"name": v["crop"], "section": v["section"],
                                         "cgiar": 0, "non_cgiar": 0})
        c["cgiar" if v["cgiar"] else "non_cgiar"] += 1
    section_order = ["Crops", "Fish", "Other innovations"]
    crop_list = sorted(crops.values(), key=lambda c: section_order.index(c["section"])
                       if c["section"] in section_order else 99)

    payload = OrderedDict([
        ("built", datetime.date.today().isoformat()),
        ("source", os.path.basename(xlsx) + " / " + SHEET),
        ("seasons", ["Aus / Kharif-1", "Aman / Kharif-2", "Boro / Rabi"]),
        ("measures", [[k, label] for k, label, _ in SEASONAL]),
        ("crops", crop_list),
        ("varieties", varieties),
    ])
    out = os.path.join(site_dir, "assets", "data.js")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        f.write("// Generated by tools/build_data.py - do not edit by hand.\n")
        f.write("window.VARIETY_DATA = {\n")
        keys = list(payload.keys())
        for k in keys:
            if k == "varieties":
                # one entry per line: compact, but still readable in a git diff
                body = ",\n".join(" " + json.dumps(v, ensure_ascii=False, separators=(",", ":"))
                                  for v in payload[k])
                val = "[\n" + body + "\n]"
            else:
                val = json.dumps(payload[k], ensure_ascii=False, separators=(",", ":"))
            f.write("%s:%s%s\n" % (json.dumps(k), val, "," if k != keys[-1] else ""))
        f.write("};\n")

    print("Read:", xlsx)
    print("Wrote:", out, "(%d entries)" % len(varieties))
    for c in crop_list:
        print("  %-42s CGIAR %4d   non-CGIAR %4d" % (c["name"], c["cgiar"], c["non_cgiar"]))
    if unknown_groups:
        print("WARNING - groups not in GROUPS map (shown as-is):", dict(unknown_groups))
    dups = [k for k, n in used_ids.items() if n > 1]
    if dups:
        print("Note - repeated names given -2 suffix:", dups)


if __name__ == "__main__":
    main()
