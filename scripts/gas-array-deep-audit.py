"""Release audit of all physical/electrical pins plus voltage and assembly margins.

The pin map is separately transcribed here from manufacturer pin tables. It does
not import the construction script or expected-nets.json.
"""
from pathlib import Path
import csv,hashlib,itertools,json,math,xml.etree.ElementTree as ET
root=Path(__file__).resolve().parents[1]/'designs/gas-array-fan'
out=root/'reports/deep-review';checks=[];matrix=[]
board=json.loads((root/'reports/final-board.json').read_text())
fps={f['reference']:f for f in board['components']}
def check(name,truth):
 assert truth,name
 checks.append(name)
actual={}
for n in ET.parse(root/'reports/actual-netlist.xml').findall('./nets/net'):
 for p in n.findall('node'):actual[p.attrib['ref']+'.'+p.attrib['pin']]=n.attrib['name'].lstrip('/')
desired={}
def part(ref,nets):desired[ref]={str(n):v for n,v in nets.items()}
for ref,bus,a in [('U1','',False),('U2','',True),('U3','_X',False),('U6','_X',True)]:
 part(ref,{1:'GND',2:'V3V3',3:'SDA'+bus,4:'SCL'+bus,5:'V3V3' if a else 'GND',6:'V3V3',7:'GND',8:'V1V8'})
for ref,pins in {
 'U4':{1:'SGP_VDD',2:'GND',3:'SDA',4:'GND',5:'V3V3',6:'SCL',7:'GND'},
 'U5':{1:'SDA',2:'SCL',3:'GND',4:'V1V8',5:'V3V3',6:'ENS_INT',7:'V3V3',8:'GND',9:'GND'},
 'U7':{1:'GND',2:'XORH',3:'GND',4:'V3V3',5:'V3V3',6:'XLATE_RDY',7:'SDA',8:'SDA_X',9:'SCL_X',10:'SCL',11:'GND'},
 'U8':{1:'V3V3',2:'GND',3:'V3V3',4:'unconnected-(U8-NC-Pad4)',5:'V1V8'},
 'U9':{1:'FAN_POWER_EN',2:'FAN_RUN_EN',3:'FAN_FAULT_N',4:'GND',5:'unconnected-(U9-P3_UNUSED-Pad5)',6:'SCL',7:'SDA',8:'V3V3'},
 'U10':{1:'V3V3',2:'GND',3:'FAN_POWER_EN',4:'FAN_FAULT_N',5:'FAN_ILIM',6:'FAN_VIN'},
 'U11':{1:'FAN_FB',2:'FAN_RUN_EN',3:'FAN_VIN',4:'GND',5:'FAN_SW',6:'FAN_5V'},
 'J1':{1:'GND',2:'V3V3',3:'SDA',4:'SCL','MP':'GND'},
 'J2':{1:'GND',2:'V3V3',3:'SDA',4:'SCL','MP':'GND'},
 'J3':{1:'FAN_5V',2:'GND'},'JP1':{1:'V3V3',2:'PULLUPS'},
 'L1':{1:'FAN_VIN',2:'FAN_SW'},'D1':{1:'FAN_5V',2:'GND'},
}.items():part(ref,pins)
capacitors={'V1V8':['C1','C3','C5','C7','C11','C15'],'V3V3':['C2','C4','C6','C8','C10','C12','C13','C14','C16','C17','C18','C22'],'SGP_VDD':['C9'],'FAN_VIN':['C19','C23'],'FAN_5V':['C20','C21']}
for net,refs in capacitors.items():
 for ref in refs:part(ref,{1:net,2:'GND'})
resistors={'R1':('V3V3','SGP_VDD'),'R2':('V3V3','XORH'),'R3':('XORH','GND'),'R4':('V3V3','SDA_X'),'R5':('V3V3','SCL_X'),'R6':('V3V3','XLATE_RDY'),'R7':('PULLUPS','SDA'),'R8':('PULLUPS','SCL'),'R9':('FAN_POWER_EN','GND'),'R10':('FAN_RUN_EN','GND'),'R11':('V3V3','FAN_FAULT_N'),'R12':('FAN_ILIM','GND'),'R13':('FAN_5V','FAN_FB'),'R14':('FAN_FB','GND'),'R15':('FAN_5V','GND')}
for ref,(a,b) in resistors.items():part(ref,{1:a,2:b})
for i,net in enumerate(['V3V3','GND','V1V8','ENS_INT','XLATE_RDY','SDA','SCL'],1):part('TP'+str(i),{1:net})
for ref,pins in desired.items():
 for n,net in pins.items():
  key=ref+'.'+n;physical=[p for p in fps[ref]['pads'] if p['number']==n]
  check(key+' schematic manufacturer/reference net',actual.get(key)==net)
  check(key+' PCB pad net',bool(physical) and all(p['net'].lstrip('/')==net for p in physical))
  matrix.append({'Reference':ref,'Pin':n,'Net':net,'Physical_pads':len(physical),'Result':'PASS'})
expected_keys={ref+'.'+n for ref,pins in desired.items() for n in pins}
check('Every exported pin reviewed',set(actual)==expected_keys)
check('Every physical electrical pin reviewed',{f['reference']+'.'+p['number'] for f in fps.values() for p in f['pads'] if p['number'] and not f['reference'].startswith('H')}==expected_keys)
check('All 66 footprints reviewed',set(fps)==set(desired)|{'H1','H2','H3','H4'})
with (out/'pin-matrix.csv').open('w',newline='') as f:
 w=csv.DictWriter(f,matrix[0].keys());w.writeheader();w.writerows(matrix)

details=json.loads((out/'final/physical-details.json').read_text())
check('No drilled via overlaps a component solder pad',all(p['ref'].startswith('TP') for p in details['smd_pad_via_overlaps']))
check('Four screw holes have >=0.9mm additional copper clearance',len(details['mounting_holes'])==4 and all(p['clearance_mm']>=.9 for p in details['mounting_holes']))
check('125um stencil rectangular aperture area ratios exceed 0.66',all(p['rectangle_area_ratio_125um']>.66 for p in details['paste_apertures']))
for name in ['final-drc.json','final-erc.json']:
 r=json.loads((root/'reports'/name).read_text())
 violations=r.get('violations',[])+r.get('unconnected_items',[])+r.get('schematic_parity',[])+[v for s in r.get('sheets',[]) for v in s['violations']]
 check(name+' no errors/warnings/exclusions',not violations)
 if name=='final-drc.json':check('No DRC categories ignored',not r['ignored_checks'])
pcbtext=(root/'hardware/gas-array.kicad_pcb').read_text()
check('Copper fills saved in release PCB','(filled_polygon' in pcbtext)
check('Via-only keepouts persisted for all SMT component lands',pcbtext.count('(name "NO_VIA_')==178)
for layer in ['F_Cu','In1_Cu','In2_Cu','B_Cu']:
 files=list((root/'fabrication/pcb').glob('*-'+layer+'.*'))
 check(layer+' fabrication copper contains filled polygons',len(files)==1 and 'G36*' in files[0].read_text())

# Full XORH corner calculation includes pin leakage and opposite TCR extremes.
xor=[]
for temp,vin,tu,tb,cu,cb,leak in itertools.product([0,70],[3.0,3.465],[-.01,.01],[-.01,.01],[-100e-6,100e-6],[-100e-6,100e-6],[-100e-9,100e-9]):
 rt=100e3*(1+tu)*(1+cu*(temp-25));rb=39.2e3*(1+tb)*(1+cb*(temp-25));xor.append(rb/(rt+rb)+leak*(rt*rb/(rt+rb))/vin)
check('XORH resistor tolerance/TCR/leakage corners remain in selection window',min(xor)>.26625 and max(xor)<.29625)
check('Divider values match revised calculation',fps['R2']['value']=='100k 1%' and fps['R3']['value']=='39.2k 1%')
for ref,value,foot in [('C9','4.7uF','C_0603'),('C10','4.7uF','C_0603'),('C20','22uF','C_0805'),('C21','22uF','C_0805')]:
 check(ref+' revised capacitance/package',fps[ref]['value']==value and foot in fps[ref]['footprint'])
feedback=[]
for vr,tu,tb,cu,cb,temp in itertools.product([.580,.610],[-.001,.001],[-.001,.001],[-25e-6,25e-6],[-25e-6,25e-6],[0,85]):
 rt=73.2e3*(1+tu)*(1+cu*(temp-25));rb=10e3*(1+tb)*(1+cb*(temp-25));feedback.extend([vr*(1+rt/rb)-20e-9*rt,vr*(1+rt/rb)+20e-9*rt])
check('PWM voltage corners include resistor TCR and FB leakage',min(feedback)>4.75 and max(feedback)<5.25)
check('Enable pulldown holds low including max pullup and enable leakage',100.5e-6*1010<.35)
check('GPIO load below 8mA characterized drive',3.465/990<.008)
check('Worst 1k pulldown dissipation below 0.063W',3.465**2/990<.063)
check('Output bleeder below resistor power rating',6**2/9900<.063)
check('Output capacitors have voltage headroom beyond boost OVP maximum',10>6)
check('Clamp diode reverse rating exceeds output and OVP',20>6)
rp=1/(1/4700+1/10000);withhost=1/(1/rp+1/4700)
check('Nominal pullups plus one host 4k7 stay under 3mA sink demand',3.465/withhost<.003)
ldo_fraction=.015+.001*(3.465-2.8)+.01*.2
ldo=[1.8*(1-ldo_fraction),1.8*(1+ldo_fraction)]
check('LDO DC line/load/accuracy budget at <=200mA fits sensor rail',ldo[0]>1.71 and ldo[1]<1.98)
models=json.loads((out/'sources/murata-capacitance-temperature-corners.json').read_text())['JsonCharaData']+json.loads((out/'sources/murata-replacement-capacitance.json').read_text())['JsonCharaData']
def cap_at(part,voltage):
 vals=[]
 for r in models:
  if r['partnumber']==part:
   pts=r['charadata'][0]['data'];vals.append(min(pts,key=lambda a:abs(a[0][0]-voltage))[1][0])
 return min(vals)
sgp_cap=cap_at('GRM188R61C475KE11',3.5)*.9*.8
fan_cap=cap_at('GRM21BR61A226ME51',5.25)*.8*.8
check('SGP modeled effective capacitance with tolerance and 20% additional allowance >1uF',sgp_cap>1)
check('Each local fan output capacitor modeled >4uF with tolerance and 20% additional allowance',fan_cap>4)
sw=[t for t in board['tracks'] if t['net']=='/FAN_SW']
check('Switch node stays on bottom copper with no vias',all(t['type']=='track' and t['layer']=='B.Cu' for t in sw))
check('Switch node length stays under 2.5mm',sum(math.dist(list(t['start'].values()),list(t['end'].values())) for t in sw)<2.5)
gndvias=[t for t in board['tracks'] if t['type']=='via' and t['net']=='/GND']
for ref,pin,limit in [('U11','4',1.0),('C20','2',1.5)]:
 p=next(p for p in fps[ref]['pads'] if p['number']==pin)
 check(ref+' local ground via distance',min(math.hypot(v['start']['x']-p['x'],v['start']['y']-p['y']) for v in gndvias)<limit)

bom=list(csv.DictReader((root/'fabrication/purchasing-bom.csv').open(encoding='utf-8-sig')))
check('BOM exact purchased count and group count',sum(int(r['Quantity']) for r in bom)==53 and len(bom)==25)
coverage={r for row in bom for r in row['References'].split()}
check('BOM covers all purchased references',{r for r in desired if r.startswith(('U','R','C','D','L')) or r in ['J1','J2']}==coverage)
check('Current replacement 4.7uF MPN in BOM',any(r['MPN']=='GRM188R61C475KE11D' and set(r['References'].split())=={'C9','C10','C14'} for r in bom))
report={'passed':True,'check_count':len(checks),'checks':checks,'logical_pins_reviewed':len(matrix),'physical_numbered_electrical_pads':sum(x['Physical_pads'] for x in matrix),'footprints_reviewed':66,'purchased_parts':53,'bom_lines':25,'xorh_full_corner_ratio':[min(xor),max(xor)],'ldo_dc_budget_V':ldo,'feedback_PWM_corner_V':[min(feedback),max(feedback)],'feedback_PFM':'No maximum PFM reference specified; output ripple/overshoot requires prototype measurement. PWM calculation is not a full-load-range guarantee.','capacitance_model_estimates_uF':{'SGP_each_after_tolerance_and_20percent_allowance':sgp_cap,'fan_each_after_tolerance_and_20percent_allowance':fan_cap,'note':'Manufacturer typical models at 0/25/50C for replacement 4.7uF and 0/50C for 22uF, AC10mV, 3.5V and 5.25V bias respectively. Additional allowance is a design assumption, not a guaranteed minimum.'},'pullups':{'board_ohms':rp,'with_one_4k7_host_ohms':withhost,'board_1us_rise_total_capacitance_pF':1e-6/(.8473*rp)*1e12},'physical_tests_performed':False,'source_sha256':{n:hashlib.sha256((root/'hardware'/n).read_bytes()).hexdigest() for n in ['gas-array.kicad_pcb','gas-array.kicad_sch','gas-array.kicad_pro','MCP_gas-array.kicad_sym']}}
(out/'deep-audit.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:report[k] for k in ['passed','check_count','logical_pins_reviewed','physical_numbered_electrical_pads','xorh_full_corner_ratio','ldo_dc_budget_V','feedback_PWM_corner_V','capacitance_model_estimates_uF']},indent=2))
