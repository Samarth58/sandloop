import zipfile, hashlib, os, json, collections, re
apk = r"D:\Sand Loop.apk"
outdir = r"D:\sandloop\reverse-engineering\extracted"
z = zipfile.ZipFile(apk)
names = z.namelist()
print("lib entries:")
for n in names:
    if n.startswith("lib/"): print(" ", n, z.getinfo(n).file_size)
print("dex:")
for n in names:
    if n.endswith(".dex"): print(" ", n, z.getinfo(n).file_size)
print("aa entries:")
for n in names:
    if "/aa/" in n or n.startswith("assets/aa"): print(" ", n, z.getinfo(n).file_size)
print("assets/bin/Data:")
for n in names:
    if "assets/bin/Data" in n: print(" ", n, z.getinfo(n).file_size)
# extract small key files
targets = ["AndroidManifest.xml","assets/aa/settings.json","assets/aa/catalog.hash","assets/bin/Data/boot.config","assets/bin/Data/ScriptingAssemblies.json","assets/bin/Data/RuntimeInitializeOnLoads.json","META-INF/com/android/build/gradle/app-metadata.properties","assets/UnityServicesProjectConfiguration.json","assets/google-services-desktop.json"]
for t in targets:
    if t in names:
        dest = os.path.join(outdir, t.replace("/", "_"))
        data = z.read(t)
        open(dest,"wb").write(data)
        print(f"extracted {t} -> {dest} {len(data)}")
        if len(data) < 4000:
            try: print(data.decode("utf-8", "replace")[:3000])
            except: pass
# boot.config etc
# check libil2cpp
for n in names:
    if "il2cpp" in n.lower(): print("il2cpp:", n)
