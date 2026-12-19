import UnityPy, json, os, re
path=r"D:\sandloop\reverse-engineering\extracted\manager_assets_all_261381f7955b9201022e78a9837b6eae.bundle"
env=UnityPy.load(path)
keys=[k for k in env.container.keys()]
print(f"container total {len(keys)}")
interesting=[k for k in keys if any(x.lower() in k.lower() for x in ["LevelData","Control-","ColorManager","Level","Booster","Shop"])]
for k in interesting: print(k)
open(r"D:\sandloop\reverse-engineering\extracted\container_keys.txt","w",encoding="utf-8").write("\n".join(keys))
# Dump typetrees for LevelDataSO objects
out=[]
for k,pp in env.container.items():
    if "LevelDataSO" in k or "Control-" in k or "ColorManager" in k:
        print("\n===",k,pp)
        try:
            obj=pp.get_obj()
            print(" type", obj.type.name if obj else None)
            if obj:
                try:
                    data=obj.read_typetree()
                except Exception as e:
                    print(" typetree fail",e)
                    try: data=obj.read()
                    except Exception as e2: print(" read fail",e2); continue
                # summarise
                def summ(d,indent=0,maxdepth=3):
                    if indent>maxdepth: return "..."
                    if isinstance(d,dict):
                        return {kk:summ(vv,indent+1,maxdepth) for kk,vv in list(d.items())[:60]}
                    if isinstance(d,list):
                        return f"list len={len(d)} first={summ(d[0],indent+1,maxdepth) if d else None}"
                    return repr(d)[:300]
                s=summ(data)
                print(json.dumps(s,default=str)[:8000])
                out.append({"container":k,"data_str":str(data)[:200000]})
                # save raw typetree json if possible
                try:
                    fn=os.path.join(r"D:\sandloop\reverse-engineering\extracted", re.sub(r'[^A-Za-z0-9_.-]+','_',os.path.basename(k))+".json")
                    open(fn,"w",encoding="utf-8").write(json.dumps(data,default=str))
                    print(" saved",fn, os.path.getsize(fn))
                except Exception as e: print("save fail",e)
        except Exception as e:
            print(" obj fail",e)
json.dump(out, open(r"D:\sandloop\reverse-engineering\extracted\level_so_dump_summary.json","w",encoding="utf-8"), default=str)
print("done out",len(out))
