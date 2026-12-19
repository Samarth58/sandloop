import UnityPy, json, os, sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
p=r"D:\sandloop\reverse-engineering\extracted\data.unity3d"
e=UnityPy.load(p)
for o in e.objects:
    if o.type.name=="TextAsset":
        d=o.read()
        if getattr(d,'m_Name','') in ('config','config_meta'):
            txt=d.m_Script
            if isinstance(txt, bytes): txt=txt.decode('utf-8','replace')
            fn=rf"D:\sandloop\reverse-engineering\extracted\remoteconfig_{d.m_Name}.json"
            open(fn,'w',encoding='utf-8').write(txt)
            print(d.m_Name, len(txt), fn)
            if d.m_Name=='config':
                raw=txt.lstrip('\ufeff')
                try:
                    data=json.loads(raw)
                except Exception as ex:
                    print("parse fail", ex); continue
                print("top keys:", list(data.keys()))
                open(r"D:\sandloop\reverse-engineering\extracted\remoteconfig_parsed.json",'w',encoding='utf-8').write(json.dumps(data,indent=2,ensure_ascii=False))
                for k,v in data.items():
                    print(f"\n### {k} type={type(v).__name__} len={len(v) if hasattr(v,'__len__') else ''}")
                    s=json.dumps(v,ensure_ascii=False)[:4000]
                    print(s)
