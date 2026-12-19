import UnityPy, json, os, re, collections
# 1) manager container full list
path=r"D:\sandloop\reverse-engineering\extracted\manager_assets_all_261381f7955b9201022e78a9837b6eae.bundle"
env=UnityPy.load(path)
print("MANAGER CONTAINER", len(env.container))
for k in sorted(env.container.keys()): print(k)
# 2) TextAssets in both bundles
for label,p in [("manager",path),("data",r"D:\sandloop\reverse-engineering\extracted\data.unity3d")]:
    print("\n===",label,"TextAssets")
    e=UnityPy.load(p)
    for o in e.objects:
        if o.type.name=="TextAsset":
            try:
                d=o.read(); name=getattr(d,"m_Name","?"); script=getattr(d,"m_Script",None)
                txt=getattr(d,"m_Script",None)
                # TextAsset fields: m_Name, m_Script (string)
                s=str(txt) if txt else ""
                print(f" TextAsset name={name!r} len={len(s)} head={s[:300]!r}")
                if s:
                    fn=os.path.join(r"D:\sandloop\reverse-engineering\extracted", f"textasset_{label}_{re.sub(r'[^A-Za-z0-9_.-]+','_',str(name))}.txt")
                    open(fn,"w",encoding="utf-8").write(s)
            except Exception as ex:
                print("  fail",ex)
