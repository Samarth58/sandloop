import json, collections
raw=json.load(open(r"D:\sandloop\reverse-engineering\extracted\all_unique_levels_raw.json",encoding="utf-8"))
catalogs=json.load(open(r"D:\sandloop\reverse-engineering\extracted\catalogs_summary.json"))
primary=catalogs[[k for k in catalogs if "20261117" in k][0]]["level_pids"]
levels=[raw[str(p)] for p in primary]
# chunks lengths/values
print("chunks len dist", collections.Counter(len(l["chunks"]) for l in levels).most_common(10))
print("chunks values", collections.Counter(v for l in levels[:200] for v in l["chunks"]).most_common())
for i in [0,8,500]:
    l=levels[i]; print(i+1, "chunks len",len(l["chunks"]),"ones",sum(l["chunks"]),"grid",l["gridSize"],"chunkGrid",l["chunkGrid"],"chunkSize",l["chunkSize"],"sandSum",sum(c["Value"] for c in l["colors"]["_serializedList"]))
# difficulty progression
print("\ndifficulty firsts:")
seen={}
for i,l in enumerate(levels):
    d=l["levelDifficulty"]
    if d not in seen: seen[d]=(i+1,l["m_Name"])
print(seen)
for start in range(0,1740,100):
    c=collections.Counter(l["levelDifficulty"] for l in levels[start:start+100])
    print(start+1, dict(c))
# cell type meanings correlation
print("\ncell type vs mechanic presence (levels containing type)")
type_levels=collections.defaultdict(list)
for i,l in enumerate(levels):
    for t in set(c["type"] for c in l["cellData"]):
        type_levels[t].append(i+1)
for t in sorted(type_levels): print(t, len(type_levels[t]), type_levels[t][:5])
# tutorial texts distinct
print("\ntutorialText distinct:", collections.Counter(l["tutorialText"] for l in levels).most_common(40))
print("\ntutorialType dist:", collections.Counter(l["tutorialType"] for l in levels).most_common())
# Check tutorialType 20 mapping text->first level
mp={}
for i,l in enumerate(levels):
    if l["tutorialText"] and l["tutorialText"] not in mp: mp[l["tutorialText"]]=(i+1,l["m_Name"],l["tutorialType"])
print("\ntutorialText firsts:")
for k,v in mp.items(): print(k,v)
# bucket capacity implied: sand per color / buckets per color ?
print("\nsand-per-bucket per color (first levels):")
for i in range(10):
    l=levels[i]
    cols=l["colors"]["_serializedList"]
    vals=collections.Counter(c["value"] for c in l["cellData"] if c["type"]==1)
    print(i+1, "sand",[c["Value"] for c in cols],"bucketsPerVal",[vals.get(j,0) for j in range(len(cols))], "ratio",[round(c["Value"]/vals[j],1) if vals.get(j) else None for j,c in enumerate(cols)])
# belt slots: any field? beltBucketData only L16. So slot count likely global config not per level. Search level keys already.
print("\nlevel keys:", list(levels[0].keys()))
# global-metadata friendly: check other catalogs counts diff
for k,c in catalogs.items(): print(k,c["count"],c["funnelName"])
# overlap between catalogs
sets={k:set(v["level_pids"]) for k,v in catalogs.items()}
ks=list(sets.keys())
for a in ks:
    for b in ks:
        if a<b: print("overlap",a.split("/")[-1],b.split("/")[-1],len(sets[a]&sets[b]))
