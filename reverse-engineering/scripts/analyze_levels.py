import json, collections, os
raw=json.load(open(r"D:\sandloop\reverse-engineering\extracted\all_unique_levels_raw.json",encoding="utf-8"))
catalogs=json.load(open(r"D:\sandloop\reverse-engineering\extracted\catalogs_summary.json"))
print("unique levels",len(raw))
# Primary catalog
primary_key=[k for k in catalogs if "20261117" in k][0]
primary=catalogs[primary_key]["level_pids"]
print("primary",primary_key,len(primary))
def get(pid): return raw[str(pid)]
levels=[get(p) for p in primary]
# counters
print("\n--- suctionRowCount distribution (primary, first 1740) ---")
print(collections.Counter(l.get("suctionRowCount") for l in levels).most_common(20))
print("\n--- checkRowCount ---"); print(collections.Counter(l.get("checkRowCount") for l in levels).most_common())
print("\n--- levelDifficulty ---"); print(collections.Counter(l.get("levelDifficulty") for l in levels).most_common())
print("\n--- gridSize ---"); print(collections.Counter((l["gridSize"]["x"],l["gridSize"]["y"]) for l in levels).most_common(20))
print("\n--- chunkGrid / chunkSize / steps ---")
print("chunkGrid",collections.Counter((l["chunkGrid"]["x"],l["chunkGrid"]["y"]) for l in levels).most_common(10))
print("chunkSize",collections.Counter(l.get("chunkSize") for l in levels).most_common())
print("straight",collections.Counter(l.get("straightMoveStep") for l in levels).most_common())
print("diag",collections.Counter(l.get("diagonallyMoveStep") for l in levels).most_common())
def bucket_stats(l):
    cells=l.get("cellData",[])
    buckets=[c for c in cells if c.get("type")==1]
    vals=collections.Counter(c.get("value") for c in buckets)
    return len(buckets), vals
print("\n--- per-level buckets/colors/sand (sampled) ---")
for idx in [0,1,2,3,4,5,6,7,8,9,10,15,20,30,50,80,100,150,200,300,400,500,750,1000,1250,1500,1739]:
    if idx>=len(levels): continue
    l=levels[idx]; nb,vals=bucket_stats(l)
    cols=l.get("colors",{}).get("_serializedList",[])
    sand={str(c["Key"]):c["Value"] for c in cols}
    chunksum=sum(l.get("chunks",[]))
    print(f"L{idx+1} {l.get('m_Name')} grid={l['gridSize']} buckets={nb} distinctVals={len(vals)} vals={dict(sorted(vals.items()))} suctionRows={l.get('suctionRowCount')} checkRows={l.get('checkRowCount')} diff={l.get('levelDifficulty')} tut={l.get('tutorialType')}/{l.get('tutorialText')} chunksOnes={chunksum} colorsEntries={len(cols)} sandSum={sum(c['Value'] for c in cols)} sandVals={[c['Value'] for c in cols]}")
# progression aggregates bins of 50
print("\n--- bins of 100: avg buckets, avg distinct colors(cell values), avg colors-dict entries, avg suction, diff dist ---")
for start in range(0,len(levels),100):
    chunk=levels[start:start+100]
    b=[bucket_stats(l)[0] for l in chunk]
    d=[len(bucket_stats(l)[1]) for l in chunk]
    cd=[len(l.get("colors",{}).get("_serializedList",[])) for l in chunk]
    s=[l.get("suctionRowCount") for l in chunk]
    grids=collections.Counter((l["gridSize"]["x"],l["gridSize"]["y"]) for l in chunk)
    print(f"{start+1}-{start+len(chunk)} buckets avg={sum(b)/len(b):.1f} range{min(b)}-{max(b)} distinctCellVals avg={sum(d)/len(d):.1f} colorsDict avg={sum(cd)/len(cd):.1f} suction avg={sum(s)/len(s):.1f} suitRange{min(s)}-{max(s)} gridsTop={grids.most_common(3)}")
# first occurrence of mechanics / tutorial / flags
mech_fields=["obstacleDatas","clothData","treadMillData","elevatorData","pictureLockData","pufferfishData","sandShellData","shellBucketLockData","multiBucketData","boxBlockerData","beltBucketData","laserData","windmillData","pillarData","jellyBucketData","coralData","lidBucketData"]
print("\n--- first occurrence (primary index 1-based) non-empty ---")
for mf in mech_fields:
    first=None; total=0
    for i,l in enumerate(levels):
        v=l.get(mf)
        n=len(v) if isinstance(v,list) else (1 if v else 0)
        if isinstance(v,dict):
            n=len(v.get("walls",[])) if mf=="brickWallData" else 0
        if n: total+=1
        if n and first is None: first=(i+1,l.get("m_Name"))
    print(mf, "first",first,"levels_with",total)
# brickWall
first=None; tot=0
for i,l in enumerate(levels):
    bw=l.get("brickWallData",{})
    if bw and bw.get("walls"): tot+=1; 
    if bw and bw.get("walls") and first is None: first=(i+1,l.get("m_Name"),bw)
print("brickWallData first",first,"total",tot)
# cell flags first occurrence
print("\n--- cell flags first occurrence ---")
for flag in ["isLock","isSticky","isDouble","isSwitch","isMix"]:
    first=None; totcells=0; totlevels=0
    for i,l in enumerate(levels):
        c=sum(1 for cell in l.get("cellData",[]) if cell.get(flag))
        totcells+=c
        if c: totlevels+=1
        if c and first is None: first=(i+1,l.get("m_Name"))
    print(flag,first,"cells",totcells,"levels",totlevels)
print("\n--- cell type values ---"); print(collections.Counter(c.get("type") for l in levels for c in l.get("cellData",[])).most_common())
print("--- bagState ---"); print(collections.Counter(c.get("bagState") for l in levels for c in l.get("cellData",[])).most_common(20))
print("--- direction (buckets only) ---"); print(collections.Counter(c.get("direction") for l in levels for c in l.get("cellData",[]) if c.get("type")==1).most_common())
print("--- bucket value (color index) distribution ---"); print(collections.Counter(c.get("value") for l in levels for c in l.get("cellData",[]) if c.get("type")==1).most_common(30))
print("\n--- tutorialType firsts ---")
seen={}
for i,l in enumerate(levels):
    t=l.get("tutorialType")
    if t not in seen: seen[t]=(i+1,l.get("m_Name"),l.get("tutorialText"))
for k in sorted(seen, key=lambda x:(x is None, x)): print(k,seen[k])
print("\n--- isCreative / difficult flags ---")
for f in ["isCreativeLevel","isActiveLogicDifficulty","active_Difficult_Logic_Ver_2_Only_Stack","minLoseStreakToActive"]:
    print(f, collections.Counter(l.get(f) for l in levels).most_common(10))
# obstacleDatas structure sample first non-empty
for mf in mech_fields+["brickWallData"]:
    for i,l in enumerate(levels):
        v=l.get(mf)
        if v and (len(v) if isinstance(v,list) else v.get("walls")):
            print(f"\nSAMPLE {mf} L{i+1} {l.get('m_Name')}: {json.dumps(v,default=str)[:1200]}")
            break
# colors dict vs chunks sanity for all
mismatch=0; tot=0
for l in levels:
    cols=l.get("colors",{}).get("_serializedList",[])
    if sum(c["Value"] for c in cols)!=sum(l.get("chunks",[])): mismatch+=1
    tot+=1
print(f"\ncolors-sum != chunks-ones in {mismatch}/{tot} primary levels")
# grid sizes change points
print("\n--- gridSize change points (primary) ---")
prev=None
for i,l in enumerate(levels):
    g=(l["gridSize"]["x"],l["gridSize"]["y"])
    if g!=prev: print(f"L{i+1} {l.get('m_Name')} grid {prev} -> {g}"); prev=g
print("\n--- suctionRowCount change points (first 30) ---")
prev=None; cnt=0
for i,l in enumerate(levels):
    s=l.get("suctionRowCount")
    if s!=prev: print(f"L{i+1} {l.get('m_Name')} suction {prev} -> {s}"); prev=s; cnt+=1
    if cnt>40: break
# distinct colors change
print("\n--- distinct bucket values change points sample ---")
prev=None
for i,l in enumerate(levels):
    nb,vals=bucket_stats(l); d=len(vals)
    if d!=prev:
        if i<200 or i%100==0: print(f"L{i+1} distinctVals {prev}->{d} buckets={nb}")
        prev=d
# Save per-level summary for json build
summ=[]
for i,l in enumerate(levels):
    nb,vals=bucket_stats(l)
    cols=l.get("colors",{}).get("_serializedList",[])
    summ.append({"index":i+1,"name":l.get("m_Name"),"guid":l.get("guid"),"gridSize":l.get("gridSize"),"chunkGrid":l.get("chunkGrid"),"chunkSize":l.get("chunkSize"),"straightMoveStep":l.get("straightMoveStep"),"diagonallyMoveStep":l.get("diagonallyMoveStep"),"suctionRowCount":l.get("suctionRowCount"),"checkRowCount":l.get("checkRowCount"),"levelDifficulty":l.get("levelDifficulty"),"tutorialType":l.get("tutorialType"),"tutorialText":l.get("tutorialText"),"bucketCount":nb,"bucketValues":dict(sorted(vals.items())),"colors":cols,"chunksOnes":sum(l.get("chunks",[])),"cellDataCount":len(l.get("cellData",[])),"obstacles_nonempty":{mf:(len(l.get(mf,[])) if isinstance(l.get(mf),list) else len(l.get(mf,{}).get("walls",[])) if isinstance(l.get(mf),dict) else None) for mf in mech_fields},"brickWall":l.get("brickWallData")})
json.dump(summ, open(r"D:\sandloop\reverse-engineering\extracted\primary_level_summaries.json","w"),indent=1)
print("saved summaries",len(summ))
