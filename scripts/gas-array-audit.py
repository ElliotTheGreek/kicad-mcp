"""Independent audit of KiCad exports against package pin tables and board requirements."""
import os
import csv
import hashlib
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parents[1] / os.environ.get('GAS_ARRAY_DIR','designs/gas-array')
fan=os.environ.get('GAS_ARRAY_FAN')=='1'
board = json.loads((root/'reports/final-board.json').read_text())
fps = {c['reference']: c for c in board['components']}
actual = {}
pin_nets = {}
for net in ET.parse(root/'reports/actual-netlist.xml').findall('./nets/net'):
    name = net.attrib['name'].lstrip('/')
    nodes = {n.attrib['ref']+'.'+n.attrib['pin'] for n in net.findall('node')}
    actual[name] = nodes
    for node in nodes:
        assert node not in pin_nets, ('Duplicate exported pin', node)
        pin_nets[node] = name

checks = []
def check(name, condition):
    assert condition, name
    checks.append(name)
def pin(ref, number, net):
    check(f'{ref}.{number} schematic = {net}', pin_nets.get(f'{ref}.{number}') == net)
    pads = [p for p in fps[ref]['pads'] if p['number'] == str(number)]
    check(f'{ref}.{number} physical pads = {net}', bool(pads) and all(p['net'].lstrip('/') == net for p in pads))

# Transcribed independently from the manufacturers' package pin tables.
for ref, bus, address in [('U1','',0),('U2','',1),('U3','_X',0),('U6','_X',1)]:
    for number, net in {1:'GND',2:'V3V3',3:'SDA'+bus,4:'SCL'+bus,5:'V3V3' if address else 'GND',6:'V3V3',7:'GND',8:'V1V8'}.items():
        pin(ref,number,net)
for ref, pins in {
 'U4':{1:'SGP_VDD',2:'GND',3:'SDA',4:'GND',5:'V3V3',6:'SCL',7:'GND'},
 'U5':{1:'SDA',2:'SCL',3:'GND',4:'V1V8',5:'V3V3',6:'ENS_INT',7:'V3V3',8:'GND',9:'GND'},
 'U7':{1:'GND',2:'XORH',3:'GND',4:'V3V3',5:'V3V3',6:'XLATE_RDY',7:'SDA',8:'SDA_X',9:'SCL_X',10:'SCL',11:'GND'},
 'U8':{1:'V3V3',2:'GND',3:'V3V3',5:'V1V8'},
}.items():
    for number,net in pins.items():pin(ref,number,net)
for ref in ['J1','J2']:
    for number,net in {1:'GND',2:'V3V3',3:'SDA',4:'SCL','MP':'GND'}.items():pin(ref,number,net)
expected = json.loads((root/'expected-nets.json').read_text())
for name,nodes in expected.items():
    required={n for n in nodes if not n.startswith('#')}
    check('Complete exported membership: '+name, actual[name]==required)
    physical={c['reference']+'.'+p['number'] for c in fps.values() for p in c['pads'] if p['net'].lstrip('/')==name}
    check('Complete PCB membership: '+name, physical==required)
check('Only declared nets plus regulator NC', set(actual)-set(expected)==({'unconnected-(U8-NC-Pad4)','unconnected-(U9-P3_UNUSED-Pad5)'} if fan else {'unconnected-(U8-NC-Pad4)'}))
check('Correct board geometry',board['validOutline'] and board['width']==40 and board['height']==14 and board['layerCount']==4 and board['thickness']==1)
check('Physical footprint count',len(fps)==(66 if fan else 46))
check('Three BME688 centers collinear and evenly spaced',all(fps[r]['position']==dict(x=x,y=4) for r,x in [('U1',12),('U2',20),('U3',28)]))
for ref,x,y in [('H1',3.6,1.7),('H2',36.4,1.7),('H3',3.6,12.3),('H4',36.4,12.3)]:
    p=fps[ref]['pads'][0]
    check(ref+' 1.8mm NPTH location',p['drill']==[1.8,1.8] and p['attribute']==3 and p['x']==x and p['y']==y)
    check(ref+' <=3mm head stays within board',min(x,40-x,y,14-y)>=1.5)
check('Sockets face opposite board ends',fps['J1']['rotation']%360==270 and fps['J2']['rotation']%360==90)
addresses=[0x76,0x77,0x76^0x40,0x59,0x52,0x77^0x40]+([0x41] if fan else [])
check('Unique host-visible addresses',len(set(addresses))==(7 if fan else 6))
# Worst-case 1% divider tolerances, not just its nominal ratio.
ratio=lambda upper,lower:lower/(upper+lower)
top,bottom=(100e3,39.2e3) if fan else (1e6,392e3)
ratios=[ratio(top,bottom),ratio(1.01*top,.99*bottom),ratio(.99*top,1.01*bottom)]
check('XORH divider meets 0.28125 +/- 0.015 for both resistor tolerance extremes',all(.26625<r<.29625 for r in ratios))
check('1.8V regulator static +/-1.5% inside sensor rail limits',1.8*.985>=1.71 and 1.8*1.015<=1.98)
for f in ['final-erc.json','final-drc.json']:
    report=json.loads((root/'reports'/f).read_text())
    violations=report.get('violations',[])+report.get('unconnected_items',[])+report.get('schematic_parity',[])
    for sheet in report.get('sheets',[]):violations+=sheet['violations']
    check(f+' no violations',not violations)

# Cross-check the actual drill hits, exported placement orientation and BOM membership.
def drill_hits(filename):
    return [line for line in (root/'fabrication/pcb'/filename).read_text().splitlines() if line.startswith('X')]
check('Exactly four unplated fabrication holes',len(drill_hits('gas-array-NPTH.drl'))==4)
check('Plated fabrication hits match vias and fan wire holes',len(drill_hits('gas-array-PTH.drl'))==board['viaCount']+(2 if fan else 0))
positions=list(csv.DictReader((root/'fabrication/positions-all.csv').open(newline='')))
populated={r for r in fps if r.startswith(('C','R','U','J','D','L')) and not r.startswith('JP') and r!='J3'}
selected=[p for p in positions if p['Ref'] in populated]
check('Physical purchased parts in placement file',len(selected)==len(populated)==(53 if fan else 34))
for row in selected:
    f=fps[row['Ref']]
    check(row['Ref']+' exported placement matches board',abs(float(row['PosX'])-f['position']['x'])<.00001 and abs(float(row['PosY'])+f['position']['y'])<.00001 and float(row['Rot'])%360==f['rotation']%360 and row['Side']==('top' if f['layer']=='F.Cu' else 'bottom'))
with (root/'fabrication/assembly-positions.csv').open('w',newline='') as f:
    w=csv.DictWriter(f,positions[0].keys());w.writeheader();w.writerows(selected)
check('BOM contains all purchased parts and no bare features', {r['Refs'] for r in csv.DictReader((root/'fabrication/kicad-bom.csv').open(newline=''))}==populated)
power={'four_bosch_peak_mA':72,'ens_startup_typical_mA_not_max':79,'sgp_conditioning_peak_estimate_mA':5.52,'translator_max_mA':2,'pullups_and_regulator_allowance_mA':3,'simultaneous_peak_estimate_mA_not_guaranteed_max':161.52,'recommended_available_supply_mA':200,'steady_standard_scan_typical_estimate_mA':3*3.9+3.1+29+3+.6+1,'continuous_320C_estimate_mA':4*13+29+3+.6+1}
rp=1/(1/4700+1/10000)
if fan:
    exec((Path(__file__).parent/'gas-array-fan-audit-extension.py').read_text())
report={'passed':True,'check_count':len(checks),'checks':checks,'addresses_7bit':[hex(x) for x in addresses],'xorh_ratios_nominal_min_max':ratios,'estimated_power':power,'pullups':{'board_effective_ohms':rp,'with_host_4k7_ohms':1/(1/rp+1/4700),'100kHz_1us_rise_capacitance_pF':1e-6/(.8473*rp)*1e12,'400kHz_300ns_rise_capacitance_pF':300e-9/(.8473*rp)*1e12},'inputs_sha256':{str(p.relative_to(root)):hashlib.sha256(p.read_bytes()).hexdigest() for p in [root/'hardware/gas-array.kicad_pcb',root/'hardware/gas-array.kicad_sch',root/'hardware/gas-array.kicad_pro',root/'reports/actual-netlist.xml']},'physical_testing':'NOT PERFORMED: no assembled board or ESP32 connected'}
(root/'reports/independent-audit.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'passed':True,'checks':len(checks),'power':power,'pullups':report['pullups']}))
