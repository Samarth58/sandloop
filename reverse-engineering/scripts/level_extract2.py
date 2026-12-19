import UnityPy, json, os, re
path=r"D:\sandloop\reverse-engineering\extracted\manager_assets_all_261381f7955b9201022e78a9837b6eae.bundle"
env=UnityPy.load(path)
# build pathID map
objmap={}
for o in env.objects:
    objmap[o.path_id]=o
print("objs",len(objmap))
targets=[]
for k,pp in env.container.items():
    if "LevelDataSO" in k or "Control-" in k or "ColorManager" in k or "v3-500" in k or "Loop-2026" in k:
        targets.append((k,pp.m_PathID))
for k,pid in targets:
    print("\n===",k,pid)
    o=objmap.get(pid)
    if not o: print(" not found"); continue
    print(" type",o.type.name)
    try:
        data=o.read_typetree()
    except Exception as e:
        print(" typetree fail",repr(e)[:500])
        try:
            data=o.read()
            print(" read obj:", str(data)[:2000])
        except Exception as e2: print(" read fail",e2)
        continue
    print(" keys:", list(data.keys())[:50] if isinstance(data,dict) else type(data))
    fn=os.path.join(r"D:\sandloop\reverse-engineering\extracted", "SO_"+re.sub(r'[^A-Za-z0-9_.-]+','_',k.replace("/","_"))+".json")
    open(fn,"w",encoding="utf-8").write(json.dumps(data,default=str))
    print(" saved",fn, os.path.getsize(fn))
    # preview truncated
    txt=json.dumps(data,default=str)
    print(txt[:6000])
