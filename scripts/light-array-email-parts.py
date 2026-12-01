from pathlib import Path
import zipfile,hashlib,json,shutil
r=Path(__file__).resolve().parents[1]/'designs/light-array/release';name='Light-Array-C-2026-11-30';src=zipfile.ZipFile(r/(name+'.zip'))
core=[];groups=[[],[]];sizes=[0,0]
for info in sorted(src.infolist(),key=lambda i:i.compress_size,reverse=True):
 if '/datasheets/' not in info.filename:core.append(info)
 else:
  k=sizes.index(min(sizes));groups[k].append(info);sizes[k]+=info.compress_size
results=[]
for suffix,items in [('Build-files',core),('Datasheets-1',groups[0]),('Datasheets-2',groups[1])]:
 p=r/(name+'-'+suffix+'.zip')
 with zipfile.ZipFile(p,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
  for i in sorted(items,key=lambda i:i.filename):z.writestr(i.filename,src.read(i.filename))
 with zipfile.ZipFile(p) as z:assert z.testzip() is None
 results.append({'name':p.name,'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'files':len(items)})
seen={}
for item in results:
 with zipfile.ZipFile(r/item['name']) as z:
  for n in z.namelist():assert n not in seen;seen[n]=hashlib.sha256(z.read(n)).hexdigest()
assert len(seen)==len(src.namelist()) and all(hashlib.sha256(src.read(n)).hexdigest()==seen[n] for n in src.namelist())
stl=r/'Light-Array-C-9mm-wreath.stl';shutil.copyfile(r.parent/'fabrication/light-array-assembly.stl',stl)
(r/'rev-c-email-parts-verification.json').write_text(json.dumps({'status':'PASS','exact_union_matches_full_archive':True,'archives':results,'standalone_stl':{'filename':stl.name,'bytes':stl.stat().st_size,'sha256':hashlib.sha256(stl.read_bytes()).hexdigest()}},indent=2))
print(json.dumps(results,indent=2));print('STL:',stl)
