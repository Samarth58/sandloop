import UnityPy, json, sys, re
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
p=r"D:\sandloop\reverse-engineering\extracted\manager_assets_all_261381f7955b9201022e78a9837b6eae.bundle"
e=UnityPy.load(p)
pat=re.compile(r"(beltSlot|maxLive|refill|lifeTime|heart|initialSlot|slotCount)", re.I)
hits=[]
for o in e.objects:
    if o.type.name!="MonoBehaviour": continue
    try: d=o.read_typetree()
    except: continue
    if not isinstance(d,dict): continue
    for k,v in d.items():
        if pat.search(k) and isinstance(v,(int,float)):
            hits.append({"name":d.get("m_Name"),"path_id":o.path_id,"key":k,"value":v,"keys":list(d.keys())})
            break
print("hits",len(hits))
for h in hits[:200]: print(h["name"],h["key"],"=",h["value"],"| keys:",h["keys"][:25])
json.dump(hits,open(r"D:\sandloop\reverse-engineering\extracted\manager_scalar_hits.json","w"),indent=1,default=str)
