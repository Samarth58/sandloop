import UnityPy, json, os, re, collections
bundle=r"D:\sandloop\reverse-engineering\extracted\manager_assets_all_261381f7955b9201022e78a9837b6eae.bundle"
env=UnityPy.load(bundle)
objmap={o.path_id:o for o in env.objects}
# catalogs
catalogs={}
for k,pp in env.container.items():
    if "LevelDataSO" in k or "Control-" in k or "v3-500" in k or "Loop-2026" in k:
        o=objmap.get(pp.m_PathID)
        if o:
            try: data=o.read_typetree()
            except: continue
            lv=data.get("levels",[])
            catalogs[k]={"funnelName":data.get("funnelName"),"m_Name":data.get("m_Name"),"count":len(lv),"level_pids":[x["m_PathID"] for x in lv],"tutorialLevelMap":data.get("tutorialLevelMap")}
            print(k, "count",len(lv),"funnel",data.get("funnelName"))
json.dump(catalogs, open(r"D:\sandloop\reverse-engineering\extracted\catalogs_summary.json","w"),indent=2)
# choose Control-20260828 as primary? check also others. Dump unique level objects referenced by any catalog
uniq={}
for k,c in catalogs.items():
    for i,pid in enumerate(c["level_pids"]):
        uniq.setdefault(pid,[]).append((k,i+1))
print("unique level pids",len(uniq))
# dump first few level objects typetree keys
sample_pids=list(uniq.keys())[:5]
all_levels=[]
failed=0
for pid in uniq:
    o=objmap.get(pid)
    if not o:
        failed+=1; continue
    try: data=o.read_typetree()
    except Exception as e:
        failed+=1; print("fail",pid,e); continue
    all_levels.append((pid,data))
print("dumped",len(all_levels),"failed",failed)
if all_levels:
    print("first level keys:", list(all_levels[0][1].keys()))
    print(json.dumps(all_levels[0][1],default=str)[:8000])
# save all raw
raw={}
for pid,data in all_levels:
    raw[str(pid)]=data
open(r"D:\sandloop\reverse-engineering\extracted\all_unique_levels_raw.json","w",encoding="utf-8").write(json.dumps(raw,default=str))
print("saved raw size", os.path.getsize(r"D:\sandloop\reverse-engineering\extracted\all_unique_levels_raw.json"))
# also save mapping
json.dump({str(k):v for k,v in uniq.items()}, open(r"D:\sandloop\reverse-engineering\extracted\level_pid_to_catalog.json","w"),indent=2)
