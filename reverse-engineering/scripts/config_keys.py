import json,re,sys
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
d=json.load(open(r"D:\sandloop\reverse-engineering\extracted\remoteconfig_parsed.json",encoding='utf-8'))
def walk(o,path=''):
    if isinstance(o,dict):
        for k,v in o.items():
            if re.search(r'slot|lives|heart|belt|suction|maxCount|count',k,re.I) and not isinstance(v,(dict,list)):
                print(path+'/'+k,'=',repr(v)[:200])
            walk(v,path+'/'+k)
    elif isinstance(o,list):
        for i,v in enumerate(o[:2]): walk(v,path+f'[{i}]')
walk(d)
print('--- looping keys ---')
lc=d['SandLoop.RemoteConfig.LoopingLevelConfig'][0]
for k,v in lc.items(): print(k,type(v).__name__,(len(v) if hasattr(v,'__len__') else v),repr(str(v)[:250]))
print('--- addslot keys ---')
asc=d['SandLoop.Services.AddSlotBooster.AddSlotBoosterConfig'][0]
for k,v in asc.items(): print(k,type(v).__name__,(len(v) if k=='tutorialLevelJson' else repr(v)[:400]))
print('--- reward type enum search in metadata strings ---')
txt=open(r"D:\sandloop\reverse-engineering\extracted\metadata_strings_all.txt",encoding='utf-8',errors='replace').read().splitlines()
for p in ['RewardType','ResourceKey','InfiniteLive','enum.*Reward']:
    hits=[s for s in txt if p.split('.*')[0] in s and len(s)<160]
    print(p, sorted(set(hits))[:30])
