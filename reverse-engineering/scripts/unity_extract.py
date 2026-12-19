import zipfile, os, sys, json, collections
import UnityPy

apk=r"D:\Sand Loop.apk"
extract_dir=r"D:\sandloop\reverse-engineering\extracted"
os.makedirs(extract_dir, exist_ok=True)
z=zipfile.ZipFile(apk)
bundles=[
 "assets/aa/Android/manager_assets_all_261381f7955b9201022e78a9837b6eae.bundle",
 "assets/bin/Data/data.unity3d",
]
for bname in bundles:
    print("="*80); print(bname)
    data=z.read(bname)
    path=os.path.join(extract_dir, os.path.basename(bname))
    open(path,"wb").write(data)
    print("size",len(data),"saved",path)
    try:
        env=UnityPy.load(path)
    except Exception as e:
        print("LOAD FAIL",e); continue
    print("files:", env.files if hasattr(env,'files') else '?')
    cnt=collections.Counter()
    named=[]
    for obj in env.objects:
        cnt[obj.type.name]+=1
        try:
            name=obj.name or ""
        except: name=""
        if name:
            named.append((obj.type.name, name))
    print("object counts:", dict(cnt.most_common()))
    print(f"named objects: {len(named)}")
    for t,n in named[:500]:
        print(f"  {t}: {n}")
    open(path+".named.txt","w",encoding="utf-8").write("\n".join(f"{t}: {n}" for t,n in named))
    # container?
    try:
        print("container entries sample:")
        for k,v in list(env.container.items())[:100]:
            print(" ",k,v)
    except Exception as e:
        print("container err",e)
