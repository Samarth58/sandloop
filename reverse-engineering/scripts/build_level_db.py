import json, collections
raw=json.load(open(r"D:\sandloop\reverse-engineering\extracted\all_unique_levels_raw.json",encoding='utf-8'))
catalogs=json.load(open(r"D:\sandloop\reverse-engineering\extracted\catalogs_summary.json"))
appearances=collections.defaultdict(list)
for k,c in catalogs.items():
    for i,pid in enumerate(c["level_pids"]):
        appearances[str(pid)].append({"catalog":k,"index":i+1})
levels=[]
for pid_str,l in raw.items():
    nb=sum(1 for c in l["cellData"] if c["type"]==1)
    vals=collections.Counter(c["value"] for c in l["cellData"] if c["type"]==1)
    levels.append({
        "guid":l.get("guid"),"name":l.get("m_Name"),"funnelName":l.get("funnelName"),
        "levelDifficulty":l.get("levelDifficulty"),"tutorialType":l.get("tutorialType"),"tutorialText":l.get("tutorialText"),
        "suctionRowCount":l.get("suctionRowCount"),"checkRowCount":l.get("checkRowCount"),
        "isActiveLogicDifficulty":l.get("isActiveLogicDifficulty"),"isCreativeLevel":l.get("isCreativeLevel"),"minLoseStreakToActive":l.get("minLoseStreakToActive"),
        "gridSize":l.get("gridSize"),"chunkGrid":l.get("chunkGrid"),"chunkSize":l.get("chunkSize"),
        "straightMoveStep":l.get("straightMoveStep"),"diagonallyMoveStep":l.get("diagonallyMoveStep"),
        "bucketCount_type1":nb,"bucketValues_type1":{str(k):v for k,v in sorted(vals.items())},
        "distinctColors_colorsDict":len(l.get("colors",{}).get("_serializedList",[])),
        "colors":l.get("colors",{}).get("_serializedList",[]),
        "totalSandGrains":sum(c["Value"] for c in l.get("colors",{}).get("_serializedList",[])),
        "conveyorCapacity":None,"conveyorCapacityEvidence":"UNKNOWN: no per-level belt capacity field in LevelDataInfoSO schema; runtime/global value not recovered",
        "bucketCapacity":None,"bucketCapacityEvidence":"UNKNOWN: no bucketCapacity field in original level schema; sand/bucket ratios vary (see analysis)",
        "timeLimit":None,"moveLimit":None,
        "obstacles":{k:l.get(k) for k in ["obstacleDatas","clothData","treadMillData","elevatorData","pictureLockData","pufferfishData","sandShellData","shellBucketLockData","brickWallData","multiBucketData","boxBlockerData","beltBucketData","laserData","windmillData","pillarData","jellyBucketData","coralData","lidBucketData"]},
        "cellData":l.get("cellData"),"chunks":l.get("chunks"),
        "pathID":int(pid_str),"appearances":appearances.get(pid_str,[])
    })
levels.sort(key=lambda x:(x["appearances"][0]["catalog"] if x["appearances"] else "", x["name"] or ""))
# catalog order lists (names)
cat_out=[]
for k,c in catalogs.items():
    order=[raw[str(p)].get("m_Name") for p in c["level_pids"]]
    cat_out.append({"catalogAsset":k,"funnelName":c["funnelName"],"count":c["count"],"levelOrderNames":order})
out={
 "_meta":{
  "sourceApk":"D:\\Sand Loop.apk","package":"com.pc.sand.loop","versionName":"1.19.0 (from AndroidManifest.xml binary strings, direct)",
  "unityVersion":"6000.3.14f1 (UnityFS header, direct)","il2cppMetadataVersion":39,
  "primaryFunnel":"Control-20261117 (1740 levels) per RemoteConfig mainFunnelPath in baked config snapshot fetched 2026-11-27T11:22:17Z",
  "uniqueLevelObjects":len(levels),"catalogCount":len(cat_out),
  "unknownFields":"conveyorCapacity=null, bucketCapacity=null, timeLimit=null, moveLimit=null for every level (not present in recovered schema)",
  "evidence":"extracted/all_unique_levels_raw.json (UnityPy typetree dump of manager_assets bundle), extracted/catalogs_summary.json, extracted/remoteconfig_parsed.json"
 },
 "catalogs":cat_out,
 "levels":levels
}
fn=r"D:\sandloop\reverse-engineering\level_database.json"
json.dump(out, open(fn,"w",encoding='utf-8'))
import os; print("written",fn,os.path.getsize(fn))
# sanity parse
d=json.load(open(fn,encoding='utf-8')); print("levels",len(d["levels"]),"catalogs",len(d["catalogs"]))
print(d["levels"][0]["name"], d["levels"][0]["totalSandGrains"], d["levels"][0]["conveyorCapacity"])
