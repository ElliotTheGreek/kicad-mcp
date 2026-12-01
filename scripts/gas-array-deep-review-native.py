"""Strict KiCad review on a copy; never save the released board."""
from pathlib import Path
import hashlib, json, os, shutil, subprocess
import pcbnew as k

root=Path(__file__).resolve().parents[1]/'designs/gas-array-fan'
out=Path(os.environ.get('GAS_REVIEW_OUT',str(root/'reports/deep-review')))
hw=Path(os.environ.get('GAS_REVIEW_HARDWARE',str(root/'hardware')))
out.mkdir(parents=True,exist_ok=True);(out/'drawings').mkdir(exist_ok=True)
copy=out/'strict/hardware'
shutil.copytree(hw,copy,dirs_exist_ok=True)
pro=copy/'gas-array.kicad_pro'
cfg=json.loads(pro.read_text())
ignored=json.loads((root/'reports/deep-review/baseline-drc.json').read_text())['ignored_checks']
cfg['board']['design_settings']['rule_severities']={x['key']:'error' for x in ignored}
pro.write_text(json.dumps(cfg,indent=2))
cli=Path(os.environ['LOCALAPPDATA'])/'Programs/KiCad/10.0/bin/kicad-cli.exe'
res=subprocess.run([str(cli),'pcb','drc','--format','json','--severity-all','--schematic-parity','--refill-zones','--output',str(out/'strict-drc.json'),str(copy/'gas-array.kicad_pcb')],capture_output=True,text=True)
print(res.stdout,res.stderr)
assert res.returncode==0
dr=json.loads((out/'strict-drc.json').read_text())
print(json.dumps({'ignored':dr.get('ignored_checks'),'violations':dr['violations']}))

b=k.LoadBoard(str(hw/'gas-array.kicad_pcb'))
facts={'mounting_holes':[],'smd_pad_via_overlaps':[],'pad_details':[], 'paste_apertures':[]}
vias=[t for t in b.GetTracks() if isinstance(t,k.PCB_VIA)]
for f in b.GetFootprints():
 for p in f.Pads():
  ref=f.GetReference();num=p.GetNumber();pos=p.GetPosition();s=p.GetSize()
  layers=list(p.GetLayerSet().Seq())
  if ref.startswith('H'):
   facts['mounting_holes'].append({'ref':ref,'drill_mm':p.GetDrillSize().x/1e6,'clearance_mm':(p.GetLocalClearance() or 0)/1e6})
  if p.GetAttribute()==k.PAD_ATTRIB_SMD and (k.F_Cu in layers or k.B_Cu in layers):
   for v in vias:
    if p.HitTest(v.GetPosition(),int(v.GetDrillValue()/2)):
     facts['smd_pad_via_overlaps'].append({'ref':ref,'pad':num,'via_mm':[v.GetPosition().x/1e6,v.GetPosition().y/1e6]})
  side=k.B_Cu if f.IsFlipped() else k.F_Cu
  facts['pad_details'].append({'ref':ref,'pad':num,'xy_mm':[pos.x/1e6,pos.y/1e6],'size_mm':[s.x/1e6,s.y/1e6],'rotation':p.GetOrientationDegrees(),'layers':[b.GetLayerName(x) for x in layers],'clearance_mm':(p.GetLocalClearance() or 0)/1e6,'net':p.GetNetname(),'mask_expansion_mm':p.GetSolderMaskExpansion(side)/1e6})
  if k.F_Paste in layers or k.B_Paste in layers:
   margin=p.GetSolderPasteMargin(side);w=(s.x+2*margin.x)/1e6;h=(s.y+2*margin.y)/1e6
   facts['paste_apertures'].append({'ref':ref,'pad':num,'width_mm':w,'height_mm':h,'rectangle_area_ratio_125um':w*h/(2*(w+h)*.125)})
(out/'physical-details.json').write_text(json.dumps(facts,indent=2))
print(json.dumps({'mounting_holes':facts['mounting_holes'],'smd_pad_via_overlaps':facts['smd_pad_via_overlaps'],'min_rectangular_paste_area_ratio_125um':min(x['rectangle_area_ratio_125um'] for x in facts['paste_apertures'])}))
for layer in ['F.Cu','In1.Cu','In2.Cu','B.Cu']:
 target=out/'drawings'/('copper-'+layer+'.svg')
 res=subprocess.run([str(cli),'pcb','export','svg','--mode-single','--fit-page-to-board','--exclude-drawing-sheet','--layers',layer+',Edge.Cuts','--output',str(target),str(hw/'gas-array.kicad_pcb')],capture_output=True,text=True)
 assert res.returncode==0,(layer,res.stderr)
print('Native physical extraction and four copper plots complete.')
