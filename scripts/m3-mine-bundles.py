"""M3: mine Unity bundles for conveyor/slot/collector serialized defaults.
Read-only over reverse-engineering/extracted/*.unity3d|*.bundle.
Writes reverse-engineering/m3/bundle_hits.json.
"""
import json, sys, traceback
import UnityPy

TARGET_KEYS = ("spacing", "slotcount", "belt", "conveyor", "maxcount", "collectrange", "searchrange", "suction", "capacity")
MAX_HITS = 200

def walk(obj, path, out, depth=0):
    if depth > 6:
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            kl = str(k).lower()
            if any(t in kl for t in TARGET_KEYS) and not isinstance(v, (dict, list)):
                out.append({"path": path + "." + str(k), "value": v})
            elif any(t in kl for t in TARGET_KEYS) and isinstance(v, list) and len(v) <= 40:
                out.append({"path": path + "." + str(k), "value": v})
            walk(v, path + "." + str(k), out, depth + 1)
    elif isinstance(obj, list):
        for i, v in enumerate(obj[:50]):
            walk(v, f"{path}[{i}]", out, depth + 1)

def scan(path, label, hits):
    print(f"loading {label}: {path}", flush=True)
    env = UnityPy.load(path)
    n = 0
    for obj in env.objects:
        if obj.type.name not in ("MonoBehaviour",):
            continue
        n += 1
        try:
            tree = obj.read_typetree()
        except Exception:
            continue
        if not isinstance(tree, dict):
            continue
        name = tree.get("m_Name") or ""
        found = []
        walk(tree, "", found)
        # keep objects with slot/conveyor-ish fields or promising names
        promising = any(w in (name or "") for w in ("Conveyor", "Slot", "Belt", "Collector")) or found
        if promising and found:
            hits.append({
                "bundle": label,
                "path_id": obj.path_id,
                "m_Name": name,
                "script_keys_sample": [k for k in tree.keys()][:40],
                "hits": found[:30],
            })
            if len(hits) >= MAX_HITS:
                print("hit cap reached")
                return
    print(f"{label}: scanned {n} MonoBehaviours, hits so far {len(hits)}", flush=True)

hits = []
for path, label in [
    ("reverse-engineering/extracted/data.unity3d", "data.unity3d"),
    ("reverse-engineering/extracted/manager_assets_all_261381f7955b9201022e78a9837b6eae.bundle", "manager_bundle"),
]:
    try:
        scan(path, label, hits)
    except Exception:
        traceback.print_exc()

with open("reverse-engineering/m3/bundle_hits.json", "w", encoding="utf-8") as f:
    json.dump(hits, f, indent=2, default=str)
print(json.dumps(hits[:20], indent=2, default=str)[:8000])
print("total hits", len(hits))
