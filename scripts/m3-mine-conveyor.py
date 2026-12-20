"""M3 targeted: find serialized conveyor spacing / slot-count defaults."""
import json
import UnityPy

WANT = ("spacingbetweenslots", "slotcount", "maxslots", "defaultslots", "initialslots", "slotspacing")

def walk(obj, path, out, depth=0):
    if depth > 8:
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            p = path + "." + str(k)
            if any(w == str(k).lower() for w in WANT):
                out.append({"path": p, "value": v})
            walk(v, p, out, depth + 1)
    elif isinstance(obj, list):
        for i, v in enumerate(obj[:80]):
            walk(v, f"{path}[{i}]", out, depth + 1)

hits = []
for bundle_path, label in [
    ("reverse-engineering/extracted/data.unity3d", "data.unity3d"),
    ("reverse-engineering/extracted/manager_assets_all_261381f7955b9201022e78a9837b6eae.bundle", "manager_bundle"),
]:
    print("loading", label, flush=True)
    env = UnityPy.load(bundle_path)
    scanned = 0
    for obj in env.objects:
        if obj.type.name != "MonoBehaviour":
            continue
        try:
            tree = obj.read_typetree()
        except Exception:
            continue
        if not isinstance(tree, dict) or "chunks" in tree:
            continue
        scanned += 1
        found = []
        walk(tree, "", found)
        if found:
            hits.append({"bundle": label, "path_id": obj.path_id, "m_Name": tree.get("m_Name"),
                         "hits": found})
            print("HIT", label, obj.path_id, tree.get("m_Name"), found, flush=True)
    print(label, "scanned", scanned, "hits", len(hits), flush=True)

with open("reverse-engineering/m3/conveyor_hits.json", "w", encoding="utf-8") as f:
    json.dump(hits, f, indent=2, default=str)
print("DONE", len(hits))
