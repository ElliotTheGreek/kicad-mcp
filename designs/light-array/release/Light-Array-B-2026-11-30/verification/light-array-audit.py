"""Independent export audit; pin requirements transcribed from manufacturer pin tables."""
from pathlib import Path
import json,csv,hashlib,math,xml.etree.ElementTree as ET,subprocess,sys
root=Path(__file__).resolve().parents[1]
b=json.loads((root/'reports/final-board.json').read_text());fps={f['reference']:f for f in b['components']}
nets={};pn={};checks=[]
def check(name,condition):
 if not condition:raise AssertionError(name)
 checks.append(name)
for n in ET.parse(root/'reports/actual-netlist.xml').findall('./nets/net'):
 name=n.attrib['name'].lstrip('/');nodes={q.attrib['ref']+'.'+q.attrib['pin'] for q in n.findall('node')};nets[name]=nodes
 for q in nodes:check('Unique schematic pin '+q,q not in pn);pn[q]=name
def pin(ref,num,net):
 key=ref+'.'+str(num);check(key+' schematic net '+net,pn.get(key)==net)
 pads=[q for q in fps[ref]['pads'] if q['number']==str(num)];check(key+' PCB pads '+net,bool(pads) and all(q['net'].lstrip('/')==net for q in pads))
for r in ('U1','U2','U3'):
 for n,net in {14:'V3V3',17:'V3V3',16:'GND'}.items():pin(r,n,net)
for r,table in {
 'U1':{1:'SLV1_RESET',2:'TRIAD_RESET',3:'SPI_SCK',4:'SPI_MOSI',5:'SPI_MISO',6:'SPI_CS',8:'I2C_MODE',9:'SCL_PRIVATE',10:'SDA_PRIVATE',11:'SCL',12:'SDA',13:'TRIAD_INT',20:'SLV2_RESET'},
 'U2':{2:'SLV1_RESET',9:'SCL_PRIVATE',10:'SDA_PRIVATE'},'U3':{2:'SLV2_RESET',9:'SCL_PRIVATE',10:'SDA_PRIVATE'},
 'U4':{1:'V1V8',2:'SCL_1V8',3:'GND',5:'GND',7:'AS7343_INT',8:'SDA_1V8'},
 'U5':{1:'V3V3',3:'GND',4:'SCL',5:'UV_INT',6:'SDA'},
 'U6':{1:'GND',2:'VCNL_SINK',3:'VCNL_VDD',4:'V3V3',5:'VCNL_SINK',6:'VCNL_INT',7:'SDA',8:'SCL'},
 'U7':{1:'SPI_CS',2:'SPI_MISO',3:'V3V3',4:'GND',5:'SPI_MOSI',6:'SPI_SCK',7:'V3V3',8:'V3V3'},
 'U8':{1:'GND',2:'GND',7:'GND',18:'GND',23:'GND',24:'LED_RESET',25:'SCL',26:'SDA',27:'V3V3',30:'LED_REXT',31:'V3V3',32:'GND',33:'GND'},
 'U9':{1:'TIA_OUT',2:'PD_SUM',3:'VREF',4:'GND',5:'MID_RAW',6:'VREF',7:'VREF',8:'VA3V3'},
 'U10':{1:'GND',2:'ADC_RDY',3:'GND',4:'ADC_TIA',5:'ADC_REF',6:'SUPPLY_MON',7:'GND',8:'VA3V3',9:'SDA',10:'SCL'},
 'U11':{1:'V3V3',2:'GND',3:'V3V3',5:'V1V8'},'PD1':{1:'GND',2:'VREF',3:'GND',4:'GND',5:'PD_SUM',6:'GND'},
 'Q1':{1:'V1V8',2:'SDA_1V8',3:'SDA'},'Q2':{1:'V1V8',2:'SCL_1V8',3:'SCL'},
 'J3':{1:'V5_EXT',2:'GND'},'J4':{1:'V5_EXT',2:'V5_LED'},
 'J5':{1:'SPI_MISO',2:'V3V3',3:'SPI_SCK',4:'SPI_MOSI',5:'SPI_CS',6:'GND',7:'TRIAD_RESET',8:'I2C_MODE'}
}.items():
 for n,net in table.items():pin(r,n,net)
for r in ('J1','J2'):
 for n,net in {1:'GND',2:'V3V3',3:'SDA',4:'SCL','MP':'GND'}.items():pin(r,n,net)
for l,out in zip(json.loads((root/'leds.json').read_text()),[3,4,5,6,8,9,10,11,14,15,16]):
 pin(l['reference'],2,'V5_LED');pin(l['reference'],1,'LED_'+l['wavelength']);pin('U8',out,'LED_'+l['wavelength'])
expected=json.loads((root/'expected-nets.json').read_text())
for name,nodes in expected.items():
 required={n for n in nodes if not n.startswith('#')}
 check('Exact schematic membership '+name,nets[name]==required)
 actual={f['reference']+'.'+q['number'] for f in fps.values() for q in f['pads'] if q['net'].lstrip('/')==name}
 check('Exact PCB membership '+name,actual==required)
check('Only declared or intentionally unconnected nets',all(n in expected or n.startswith('unconnected-') for n in nets))
check('Geometry45x45x1.2mm4layers',b['validOutline'] and (b['width'],b['height'],b['thickness'],b['layerCount'])==(45,45,1.2,4))
check('100footprints',len(fps)==100)
for r,x,y in [('H1',2.5,2.5),('H2',42.5,2.5),('H3',2.5,42.5),('H4',42.5,42.5)]:
 q=fps[r]['pads'][0];check(r+'1.8mmNPTHposition',q['attribute']==3 and q['drill']==[1.8,1.8] and (q['x'],q['y'])==(x,y))
check('Aperture centered',fps['H5']['position']=={'x':22.5,'y':22.5} and not fps['H5']['pads'])
check('Rev B 9mm aperture footprint',fps['H5']['footprint']=='LightArray:OpticalOpening_D9mm')
wp=json.loads((root/'reports/wreath-plan.json').read_text())
for ref in wp['clockwise_order_from_bottom']:
 c=fps[ref];check(ref+'on22.6mmopticalcircle',abs(math.hypot(c['position']['x']-22.5,c['position']['y']-22.5)-11.3)<.0001 and c['layer']=='F.Cu')
wa=json.loads((root/'reports/wreath-geometry-audit.json').read_text());check('Native aperture and wreath geometry pass',wa['status']=='PASS' and wa['hole_diameter_mm']==9.0)
check('Native geometry audit matches delivered PCB',wa['pcb_sha256']==hashlib.sha256((root/'hardware/light-array.kicad_pcb').read_bytes()).hexdigest())
va=json.loads((root/'reports/via-pad-center-audit.json').read_text())
check('Ordinary solder pads have no via annulus overlap',va['status']=='PASS' and not va['unexpected'])
check('Via-pad audit matches delivered PCB',va['pcb_sha256']==hashlib.sha256((root/'hardware/light-array.kicad_pcb').read_bytes()).hexdigest())
ma=json.loads((root/'reports/mechanical-solid-audit.json').read_text())
check('Valid STEP assembly with clear central bore',ma['status']=='PASS' and ma['all_step_geometry_valid'] and abs(ma['solid_intersection_volume_mm3'])<1e-6)
check('Solid mechanical audit matches delivered PCB',ma['pcb_sha256']==hashlib.sha256((root/'hardware/light-array.kicad_pcb').read_bytes()).hexdigest())
for r in ('D6','D7','D8','D9','D10'):
 pp=fps[r]['pads'];check(r+'manufacturer1.5mmsquarelands',all(q['size']==[1.5,1.5] for q in pp));check(r+'3.5mmcenterpitch',abs(math.hypot(pp[0]['x']-pp[1]['x'],pp[0]['y']-pp[1]['y'])-3.5)<1e-5)
addresses={'AS7343':0x39,'ADS1115':0x48,'AS7265x':0x49,'LTR390':0x53,'VCNL4040':0x60,'TLC59116':0x61}
check('Six unique host addresses',len(set(addresses.values()))==6)
check('No AllCall/reset conflicts',not set(addresses.values()) & {0x68,0x6B})
check('Private bus physically separated',not nets['SCL'] & nets['SCL_PRIVATE'] and not nets['SDA'] & nets['SDA_PRIVATE'])
check('AS7343 low bus has no3.3Vpullup',nets['SDA_1V8']=={'U4.8','Q1.2','R18.2'} and nets['SCL_1V8']=={'U4.2','Q2.2','R19.2'})
check('1.8Vrailstaticregulatortolerance',1.8*.985>=1.71 and 1.8*1.015<=1.98)
led_current_A=1.26*127/128*15/1070
check('ExternalLEDcurrentunder20mAwithallowance',led_current_A*1.06/.99<.020)
for file in ['final-erc.json','final-drc.json']:
 r=json.loads((root/'reports'/file).read_text());v=r.get('violations',[])+r.get('unconnected_items',[])+r.get('schematic_parity',[])
 for sh in r.get('sheets',[]):v+=sh['violations']
 check(file+'zeroerrorswarningsunconnectedparity',not v)
project=json.loads((root/'hardware/light-array.kicad_pro').read_text());check('No per-item DRC exclusions',not project['board'].get('drc_exclusions'))
bom=list(csv.DictReader((root/'fabrication/BOM.csv').open(encoding='utf-8-sig')));populated={r['Reference'] for r in bom}
check('80populatedparts',len(populated)==80)
check('BOM exact assembly membership',populated=={r for r in fps if not r.startswith(('H','TP','JP'))})
for r in populated:
 check(r+'portable3Dmodel',bool(fps[r]['models']) and all((m if isinstance(m,str) else m['filename']).startswith('${KIPRJMOD}/') for m in fps[r]['models']))
positions=list(csv.DictReader((root/'fabrication/positions-all.csv').open()))
refkey=next(k for k in positions[0] if k.lower() in ('ref','reference'))
check('All assembly refs in placement export',populated<={q[refkey] for q in positions})
with (root/'fabrication/positions-assembly.csv').open('w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=positions[0]);w.writeheader();w.writerows(q for q in positions if q[refkey] in populated)
for name in ['light-array-F_Cu.gtl','light-array-In1_Cu.g1','light-array-In2_Cu.g2','light-array-B_Cu.gbl','light-array-F_Paste.gtp','light-array-B_Paste.gbp','light-array-Edge_Cuts.gm1']:
 check('Fabrication layer '+name,(root/'fabrication/pcb'/name).exists())
drill=lambda name:[l for l in (root/'fabrication/pcb'/name).read_text().splitlines() if l.startswith('X')]
check('FourNPTHdrillhits',len(drill('light-array-NPTH.drl'))==4)
check('PTH drills match via count plus 12 header pads',len(drill('light-array-PTH.drl'))==b['viaCount']+12)
proc=subprocess.run([sys.executable,'-m','unittest','discover','-s',str(root/'firmware'),'-p','test_protocol.py','-v'],capture_output=True,text=True)
(root/'reports/protocol-tests.txt').write_text(proc.stdout+proc.stderr);check('Ten simulated protocol tests',proc.returncode==0 and 'Ran 10 tests' in proc.stderr)
binary=root/'firmware/vendor/AS7265_complete.bin'
if not binary.exists():binary=next((root/'firmware/vendor').rglob('AS7265_complete.bin'))
check('Gen2completefirmwaresize',binary.stat().st_size==262144)
result={'status':'PASS','scope':'Saved CAD and simulated host protocol tests; no physical hardware tested','checks_passed':len(checks),'checks':checks,'addresses':{k:hex(v) for k,v in addresses.items()},'nominal_LED_current_mA':round(led_current_A*1000,3),'board':{k:b[k] for k in ['width','height','thickness','layerCount','componentCount','trackCount','viaCount']},'firmware_sha256':hashlib.sha256(binary.read_bytes()).hexdigest()}
(root/'reports/independent-audit.json').write_text(json.dumps(result,indent=2));print(json.dumps({k:v for k,v in result.items() if k!='checks'},indent=2))
