import UnityPy, json, sys, re
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
p=r"D:\sandloop\reverse-engineering\extracted\data.unity3d"
e=UnityPy.load(p)
pat=re.compile(r"(life|lives|heart|slot|coin|belt|booster|revive|refill|suction|collect|magnet|shuffle|clear)", re.I)
hits=[]
count=0
for o in e.objects:
    if o.type.name!="MonoBehaviour": continue
    count+=1
    try: d=o.read_typetree()
    except: continue
    if not isinstance(d,dict): continue
    keys=[k for k in d.keys() if pat.search(k) and not k.startswith("m_")]
    if keys:
        # only scalar-ish interesting
        vals={k:d[k] for k in keys if isinstance(d[k],(int,float,str,bool))}
        if vals:
            hits.append({"path_id":o.path_id,"name":d.get("m_Name"),"vals":vals,"all_keys":list(d.keys())[:40]})
print("mono",count,"hits",len(hits))
for h in hits[:250]:
    print(h["name"], h["vals"])
json.dump(hits, open(r"D:\sandloop\reverse-engineering\extracted\so_scalar_hits.json","w"),indent=1,default=str)
# GameObject names sample (scenes?)
names=set()
for o in e.objects:
    if o.type.name=="GameObject":
        try:
            d=o.read(); names.add(d.m_Name)
        except: pass
print("\nGameObject names sample:", sorted(list(names))[:80])
print("total GO names", len(names))
