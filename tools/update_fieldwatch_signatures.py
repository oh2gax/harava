#!/usr/bin/env python3
"""
update_fieldwatch_signatures.py — keep signature_classes.json in step with Fieldwatch.

Fieldwatch (https://github.com/OffGridPete/Fieldwatch, MIT) writes the names of the signatures
a radio matched into its log ("fleets"). Harava turns a signature name into a device layer with
signature_classes.json: signature name -> class (FINDER, PHONE, VEHICLE ...). Fieldwatch gets new
signatures and classes often, so this table has to follow.

This tool downloads Fieldwatch's stock catalog and its latest version note (dist/app-update.json).
From Fieldwatch 1.2.0 the catalog is dist/fieldwatch-signatures.rsi ("Radio Signature Interchange",
format "radio-signatures": the same JSON as before with a publisher added); the older file
dist/fieldwatch-signatures-v2.json is read when the new one cannot be. Then it


  python tools/update_fieldwatch_signatures.py            rewrites signature_classes.json
  python tools/update_fieldwatch_signatures.py --check    only tells what is different
                                                          (exit code 1 when something is)

Names that Fieldwatch has removed stay in the table (old logs still carry them); they are listed
under "retired". Fieldwatch renames signatures now and then; a renamed signature keeps its id in the
catalog, so the table also holds "ids" (signature name -> catalog id, old names included), and
harava.py picks the signatures it treats in a special way by id. A rename is told as such. A class that harava.py has no layer for (CLASS_CATEGORY) is pointed out: radios
of that class would show as Unidentified until a layer is added.

Run from the project folder. No extra packages are needed.
"""
import json
import os
import re
import sys
import urllib.request
from datetime import date

RAW = "https://raw.githubusercontent.com/OffGridPete/Fieldwatch/main/"
CATALOGS = ("dist/fieldwatch-signatures.rsi",          # Fieldwatch 1.2.0 and newer
            "dist/fieldwatch-signatures-v2.json")       # 1.1.12 - 1.1.44; still published
# A class Fieldwatch gives when it does not know the product (a name prefix only): no layer on purpose.
NO_LAYER_CLASSES = {"OTHER"}
APP = RAW + "dist/app-update.json"
CHANGELOG = "https://github.com/OffGridPete/Fieldwatch/blob/main/CHANGELOG.md"
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "signature_classes.json")


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "harava-tools"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def harava_classes():
    """The classes harava.py has a layer for (the keys of CLASS_CATEGORY), or None if not found."""
    try:
        with open(os.path.join(ROOT, "harava.py"), encoding="utf-8") as fh:
            src = fh.read()
    except OSError:
        return None
    m = re.search(r"CLASS_CATEGORY\s*=\s*\{(.*?)\n\}", src, re.S)
    return set(re.findall(r'"([A-Z_]+)"\s*:', m.group(1))) if m else None


def main():
    check = "--check" in sys.argv[1:]
    try:
        with open(OUT, encoding="utf-8") as fh:
            old = json.load(fh)
    except (OSError, ValueError):
        old = {"classes": {}}
    old_classes = old.get("classes", {})
    old_catalog = old.get("catalog")
    if old_catalog is None:                                    # files written before this tool
        m = re.search(r"catalogVersion (\d+)", old.get("source", ""))
        old_catalog = int(m.group(1)) if m else None

    print("Downloading the Fieldwatch catalog ...")
    cat, source = None, ""
    for path in CATALOGS:
        try:
            got = fetch(RAW + path)
        except Exception as e:
            print(f"  (could not read {path}: {e})")
            continue
        if isinstance(got, dict) and len(got.get("fleets") or []) >= 50:
            cat, source = got, path
            break
        print(f"  ({path} does not look like a catalog)")
    if cat is None:
        sys.exit("No catalog could be read; nothing was changed.")
    print(f"  read {source} (format {cat.get('format', '?')} {cat.get('formatVersion', '?')})")
    try:
        app = fetch(APP)
    except Exception as e:                                     # the version note is only for information
        print(f"  (could not read app-update.json: {e})")
        app = {}
    new = {f["name"]: f.get("kind", "") for f in cat.get("fleets", []) if f.get("name")}
    new_ids = {f["name"]: f.get("id", "") for f in cat.get("fleets", []) if f.get("name") and f.get("id")}
    old_ids = old.get("ids", {})
    # Fieldwatch's own description of each signature, shown in Harava's Selected radio panel
    new_notes = {f["name"]: " ".join(str(f.get("notes") or "").split()) for f in cat.get("fleets", []) if f.get("name")}
    if len(new) < 50:
        sys.exit("The catalog looks wrong (fewer than 50 signatures); nothing was changed.")
    catalog, version = cat.get("catalogVersion"), app.get("versionName", "")

    added = sorted(n for n in new if n not in old_classes)
    changed = sorted(n for n in new if n in old_classes and old_classes[n] != new[n])
    retired = sorted(n for n in old_classes if n not in new)
    by_id = {i: n for n, i in new_ids.items()}
    renamed = sorted((n, by_id[old_ids[n]]) for n in retired if old_ids.get(n) in by_id)    # (old name, new name)
    layers = harava_classes()
    no_layer = sorted({c for c in new.values() if c} - layers - NO_LAYER_CLASSES) if layers is not None else []

    print(f"Fieldwatch now: version {version or '?'}, catalog {catalog}, {len(new)} signatures")
    print(f"Harava's table: version {old.get('app_version') or '?'}, catalog {old_catalog if old_catalog is not None else '?'}, "
          f"{len(old_classes)} names")
    for title, names, show in (("New signatures", added, lambda n: f"{n} ({new[n]})"),
                               ("Class changed", changed, lambda n: f"{n}: {old_classes[n]} -> {new[n]}"),
                               ("Renamed by Fieldwatch (same id; the old name is kept for old logs)", renamed,
                                lambda r: f"{r[0]} -> {r[1]}"),
                               ("No longer in Fieldwatch (kept for old logs)", retired, str)):
        if names:
            print(f"\n{title} ({len(names)}):")
            for n in names:
                print("  " + show(n))
    if no_layer:
        print("\nClasses that harava.py has no layer for (add them to CLASS_CATEGORY, CLASS_PRIORITY and CAT in static/common.js):")
        print("  " + ", ".join(no_layer))
    newer = (catalog != old_catalog) or (bool(version) and version != old.get("app_version"))
    if newer:
        print(f"\nFieldwatch has changed since the table was made. Read what else changed: {CHANGELOG}")
    different = bool(added or changed or no_layer or newer)
    if not different:
        print("\nNothing new: the table matches Fieldwatch.")
    if check:
        sys.exit(1 if different else 0)

    classes = dict(old_classes)
    classes.update(new)
    ids = {n: i for n, i in old_ids.items() if n in classes}           # the ids of retired names stay
    ids.update(new_ids)
    notes = {n: t for n, t in old.get("notes", {}).items() if n in classes}
    notes.update({n: t for n, t in new_notes.items() if t})
    for n in retired:                                                  # a renamed signature: the description of its new name
        if n not in notes and ids.get(n) in by_id and new_notes.get(by_id[ids[n]]):
            notes[n] = new_notes[by_id[ids[n]]]
    out = {
        "source": f"OffGridPete/Fieldwatch {source} (MIT), catalogVersion {catalog}",
        "catalog": catalog,
        "app_version": version,
        "fetched": date.today().isoformat(),
        "retired": retired,
        "classes": dict(sorted(classes.items(), key=lambda kv: kv[0].lower())),
        "ids": dict(sorted(ids.items(), key=lambda kv: kv[0].lower())),
        "notes": dict(sorted(notes.items(), key=lambda kv: kv[0].lower())),
    }
    with open(OUT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(out, ensure_ascii=False, indent=0) + "\n")
    print(f"\nWrote {OUT}: {len(classes)} names ({len(retired)} retired).")


if __name__ == "__main__":
    main()
