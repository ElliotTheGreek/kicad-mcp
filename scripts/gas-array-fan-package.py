"""Package verified Rev C sources, then validate the files after extraction."""
from pathlib import Path
from datetime import datetime,timezone
import csv,hashlib,json,os,shutil,subprocess,tempfile,zipfile
repo=Path(__file__).resolve().parents[1];root=repo/'designs/gas-array-fan';reports=root/'reports'
cli=Path(os.environ['LOCALAPPDATA'])/'Programs/KiCad/10.0/bin/kicad-cli.exe'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,x):p.write_text(json.dumps(x,indent=2)+'\n',encoding='utf-8')
audit=read(reports/'independent-audit.json');assert audit['passed'] and audit['check_count']==400
deep=read(reports/'deep-review/deep-audit.json');assert deep['passed'] and deep['check_count']==409
for f,h in deep['source_sha256'].items():assert sha(root/'hardware'/f)==h,('Stale deep audit',f)
for f,h in audit['inputs_sha256'].items():assert sha(root/f)==h,('Stale audit',f)
for name in ['final-erc.json','final-drc.json']:
    for f,h in read(reports/(name+'.inputs.json')).items():assert (sha(Path(f)) if Path(f).exists() else 'missing')==h,('Stale report',f)
    r=read(reports/name);v=r.get('violations',[])+r.get('unconnected_items',[])+r.get('schematic_parity',[])
    for s in r.get('sheets',[]):v+=s['violations']
    assert not v,(name,v)
tests=read(repo/'.qa/gas-array-deep-review-tests.json')
assert tests['success'] and tests['numPassedTests']==108 and tests['numFailedTests']==tests['numPendingTests']==0
shutil.copy2(repo/'.qa/gas-array-deep-review-tests.json',reports/'mcp-regression-tests.json')
fw=read(reports/'fan-firmware-host-tests.json');assert fw['passed'] and fw['case_count']==13
sensor=read(reports/'firmware-host-tests.json');assert sensor['passed'] and len(sensor['protocol_cases'])==9
models=read(reports/'assembly-envelope.json');assert models['source_pcb_sha256']==sha(root/'hardware/gas-array.kicad_pcb')
for f,h in models['files_sha256'].items():assert sha(root/'fabrication'/f)==h
stencils=root/'fabrication/stencils';stencils.mkdir(exist_ok=True)
for n in ['gas-array-F_Paste.gtp','gas-array-B_Paste.gbp']:shutil.copy2(root/'fabrication/gerbers'/n,stencils/n)
board=read(reports/'final-board.json');bom=list(csv.DictReader((root/'fabrication/purchasing-bom.csv').open(encoding='utf-8-sig')))
vias=board['viaCount'];tracks=sum(t['type']=='track' for t in board['tracks'])
assert vias==52 and tracks==584
assert read(reports/'final-drc.json')['ignored_checks']==[]
(root/'fabrication/pcb/README.txt').write_text(f'Gas Array Rev C: 40 x 14 mm, 1.0 mm FR-4, four layers, nominal 35um copper.\nF.Cu / In1.Cu / In2.Cu / B.Cu. ENIG preferred. 0.20mm trace / 0.15mm clearance.\n{vias} x 0.30mm plated via drills; 2 x 0.80mm plated fan-wire drills; 4 x 1.80mm NPTH mounting holes.\nFinished outline follows Edge.Cuts centerline. Fabrication e-test requested.\nNo drilled vias in component solder lands. Filled/capped via-in-pad not required.\nPrototype release; assembled electrical validation pending. Supersedes Rev B.\n')
summary={'design':'Gas Array Rev C with protected 5V fan','generated_utc':datetime.now(timezone.utc).isoformat(),'status':'CAD VERIFIED; READY FOR PROTOTYPE FABRICATION AND BENCH EVALUATION; PHYSICAL VALIDATION PENDING','supersedes':'Previously emailed Rev B archives','kicad':'10.0.8','erc_violations':0,'drc_violations':0,'unconnected_items':0,'schematic_parity_issues':0,'ignored_drc_categories':0,'independent_audit_checks':audit['check_count'],'deep_pin_spec_audit_checks':deep['check_count'],'logical_pins_reviewed':deep['logical_pins_reviewed'],'physical_electrical_pads_reviewed':deep['physical_numbered_electrical_pads'],'mcp_tests':{'passed':108,'failed':0,'skipped':0},'fan_driver_host_cases':13,'sensor_host_cases':9,'crc_vectors':3,'board':{'width_mm':40,'height_mm':14,'thickness_mm':1,'layers':4,'footprints':len(board['components']),'purchased_parts':sum(int(x['Quantity']) for x in bom),'bom_lines':len(bom),'track_segments':tracks,'vias':vias,'copper_pours':4,'via_only_rule_areas':178},'3d_extent_mm':models['stl']['extents_mm'],'visual_review':['Native KiCad four-layer copper plots','Actual KiCad top/bottom renders','Schematic PDF','Top/bottom assembly PDFs','Manufacturing, deep-review and purchasing BOM PDFs'],'inputs_sha256':audit['inputs_sha256'],'physical_validation':{'performed':False,'acceptance_procedure':'MANUFACTURING.txt','unresolved':['Actual fan startup and locked-rotor current','Total Qwiic current, source/cable drop and ringing','All sensor supply voltages including <=50mV Bosch VDD ripple','Boost PFM/no-load ripple, transients, negative turn-off spike, temperature and fault recovery','Sensor identities/self-test on assembled board','Gas calibration and temperature/airflow coupling; local sensor range 0-50C']},'limitations':['CAD checks and typical capacitor models are not physical proof.','STL is a visualization assembly, not a watertight single printable object.','No watchdog: I2C loss can leave fan in its last state.','No binding supplier quote or order has been obtained.']}
write(reports/'validation-summary.json',summary)
hardware=[root/'hardware'/n for n in ['gas-array.kicad_pro','gas-array.kicad_sch','gas-array.kicad_pcb','MCP_gas-array.kicad_sym','fp-lib-table','sym-lib-table']]
for d in ['GasArray.pretty','GasArray.3dshapes']:hardware += [p for p in (root/'hardware'/d).rglob('*') if p.is_file() and '.mcp-backup' not in p.name]
report_names=['final-erc.json','final-drc.json','final-erc.json.inputs.json','final-drc.json.inputs.json','independent-audit.json','validation-summary.json','actual-netlist.xml','final-board.json','mcp-regression-tests.json','firmware-host-tests.json','fan-firmware-host-tests.json','drill-report.txt','assembly-envelope.json','schematic.pdf','schematic.png','top.png','bottom.png','assembly-top.png','assembly-bottom.png']
fab=[p for p in (root/'fabrication/pcb').iterdir() if p.is_file()]
review=hardware+[root/n for n in ['README.md','MANUFACTURING.txt','MANUFACTURING.pdf','DEEP-REVIEW.txt','DEEP-REVIEW.pdf','SHOP-COMPARISON.md','components.json','expected-nets.json','firmware/bringup.py','firmware/fan.py']]+[reports/n for n in report_names]
review += [reports/'deep-review'/n for n in ['deep-audit.json','pin-matrix.csv','final/physical-details.json','final/strict-drc.json','sources/manifest.json','sources/murata-model-rows.json','sources/murata-capacitance-temperature-corners.json','sources/murata-replacement-model-row.json','sources/murata-replacement-capacitance.json']]
review += fab + [p for p in (root/'fabrication').iterdir() if p.is_file()]+list(stencils.iterdir())
def archive(name,files,base):
    p=root/name
    with zipfile.ZipFile(p,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        manifest=[]
        for f in sorted(set(files)):
            assert f.is_file() and f.stat().st_size>0,f
            n=f.relative_to(base).as_posix();z.write(f,n);manifest.append(sha(f)+'  '+n)
        z.writestr('SHA256SUMS.txt','\n'.join(manifest)+'\n')
    with zipfile.ZipFile(p) as z:
        assert z.testzip() is None
        for row in z.read('SHA256SUMS.txt').decode().splitlines():
            digest,n=row.split('  ',1);assert hashlib.sha256(z.read(n)).hexdigest()==digest
    return p
fabzip=archive('gas-array-rev-c-fabrication.zip',fab,root/'fabrication/pcb')
reviewzip=archive('gas-array-rev-c-manufacturing.zip',review,root)
extracted=Path(tempfile.mkdtemp(prefix='gas-array-fan-package-',dir=repo/'.qa'))
with zipfile.ZipFile(reviewzip) as z:z.extractall(extracted)
checks={}
for kind in ['erc','drc']:
    output=extracted/('package-'+kind+'.json')
    args=[str(cli),'sch' if kind=='erc' else 'pcb',kind,'--format','json','--severity-all','--exit-code-violations','--output',str(output)]
    if kind=='drc':args+=['--schematic-parity','--refill-zones']
    args+=[str(extracted/'hardware'/('gas-array.kicad_sch' if kind=='erc' else 'gas-array.kicad_pcb'))]
    result=subprocess.run(args,capture_output=True,text=True,timeout=120,creationflags=subprocess.CREATE_NO_WINDOW)
    assert result.returncode==0,(kind,result.stdout,result.stderr)
    r=read(output);v=r.get('violations',[])+r.get('unconnected_items',[])+r.get('schematic_parity',[])
    for s in r.get('sheets',[]):v+=s['violations']
    assert not v,(kind,v)
    checks[kind]={'passed':True,'violations':0};shutil.copy2(output,reports/output.name)
for f,h in audit['inputs_sha256'].items():assert sha(extracted/f)==h
verification={'passed':True,'zip_crc_and_sha256_verified':True,'fresh_extraction_checks':checks,'extracted_CAD_matches_audited_sources':True,'requires':'KiCad 10 plus standard libraries; custom symbols, footprints and models included'}
write(reports/'package-verification.json',verification);summary['package_verification']=verification;write(reports/'validation-summary.json',summary)
review += [reports/n for n in ['package-verification.json','package-erc.json','package-drc.json']]
reviewzip=archive('gas-array-rev-c-manufacturing.zip',review,root)
(root/'SHA256SUMS.txt').write_text('\n'.join(sha(p)+'  '+p.name for p in [fabzip,reviewzip])+'\n')
print(json.dumps({'passed':True,'fresh_extraction_checks':checks,'archives':[{'path':str(p),'bytes':p.stat().st_size,'sha256':sha(p)} for p in [fabzip,reviewzip]]},indent=2))
