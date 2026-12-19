import zipfile, re, os, struct
apk=r"D:\Sand Loop.apk"
z=zipfile.ZipFile(apk)
names=z.namelist()
print(".so count", [n for n in names if n.endswith(".so")])
print("total", len(names))
# Unity version from data.unity3d header
data=z.read("assets/bin/Data/data.unity3d")[:2000]
print(data[:500])
# UnityPy style: header bytes
# Extract strings
m=re.findall(rb"20\d\d\.\d+\.\d+[a-z]\d+", data)
print("unity ver in data.unity3d head:", m[:5])
# global-metadata header
gm=z.read("assets/bin/Data/Managed/Metadata/global-metadata.dat")[:200]
print("metadata magic", gm[:8].hex(), struct.unpack("<II", gm[:8]) if len(gm)>=8 else "")
# version field at offset 4?
if len(gm)>=8:
    print("metadata header ints:", struct.unpack("<8I", gm[:32]))
# catalog.bin strings
cat=z.read("assets/aa/catalog.bin")
strs=re.findall(rb"[\x20-\x7e]{4,}", cat)
print(f"catalog.bin strings {len(strs)}")
for s in strs[:300]:
    print(s.decode())
open(r"D:\sandloop\reverse-engineering\extracted\catalog_strings.txt","wb").write(b"\n".join(strs))
# Catalogue.json (CloudContent)
try:
    cj=z.read("assets/CloudContent/Catalogue.json")[:3000]
    print("CloudContent Catalogue head:", cj[:2000])
except Exception as e: print(e)
# link.xml types hint
link=z.read("assets/aa/AddressablesLink/link.xml").decode("utf-8","replace")
print("link.xml len", len(link), link[:2000])
