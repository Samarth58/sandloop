import zipfile, re, collections, json, os
z=zipfile.ZipFile(r"D:\Sand Loop.apk")
gm=z.read("assets/bin/Data/Managed/Metadata/global-metadata.dat")
print("metadata size",len(gm))
# extract ascii strings >=4
strs=re.findall(rb"[\x20-\x7e]{4,}", gm)
decoded=[s.decode() for s in strs]
open(r"D:\sandloop\reverse-engineering\extracted\metadata_strings_all.txt","w",encoding="utf-8").write("\n".join(decoded))
print("strings",len(decoded))
keywords=["Booster","booster","Suction","suction","Slot","slot","Coin","coin","Reward","reward","Heart","heart","Life","lives","Daily","daily","Shop","shop","Price","price","Conveyor","conveyor","Belt","belt","Trolley","trolley","Bucket","bucket","SandLoop","LevelData","WinCoin","Lose","Revive","revive","Undo","Shuffle","Hammer","Magnet","ExtraSlot","AddSlot"]
for kw in keywords:
    hits=[s for s in decoded if kw in s]
    # filter interesting short/classlike
    hits_sorted=sorted(set(hits), key=len)
    print(f"\n=== {kw} ({len(hits_sorted)} unique) ===")
    for h in hits_sorted[:120]:
        if len(h)<200: print(" ",h)
