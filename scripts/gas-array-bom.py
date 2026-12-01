"""Purchasing BOM with explicit manufacturer selections and electrical specifications."""
import csv,json,os
from pathlib import Path
root=Path(__file__).resolve().parents[1]/os.environ.get('GAS_ARRAY_DIR','designs/gas-array')
fan=os.environ.get('GAS_ARRAY_FAN')=='1'
rows=[]
def add(refs,value,maker,mpn,spec,url):
    rows.append(dict(References=refs,Quantity=len(refs.split()),Value=value,Manufacturer=maker,MPN=mpn,Specification=spec,Source=url))
murata='https://www.murata.com/-/media/webrenewal/tool/library/common-pdf/dynamic-model/component-list-d-mlcc-2608.ashx?la=en'
for refs,value,mpn,spec in [
 ('C1 C2 C3 C4 C5 C6 C7 C8 C12 C13','100nF','GRM155R71C104KA88D','0402; 16V; X7R; +/-10%'),
 ('C9 C10','1uF','GRM155R61C105KA12D','0402; 16V; X5R; +/-10%'),
 ('C11 C15','10uF','GRM21BR61C106KE15L','0805; 16V; X5R; +/-10%'),
 ('C14','4.7uF','GRM188R61A475KE15D','0603; 10V; X5R; +/-10%'),
 ('C16','22uF','GRM21BR61A226ME51K','0805; 10V; X5R; +/-20%')]:add(refs,value,'Murata',mpn,spec,murata)
for refs,value,code in [('R1','4.7 ohm','4R70'),('R2','1 Mohm','1M00'),('R3','392 kohm','392K'),('R4 R5 R6','10 kohm','10K0'),('R7 R8','4.7 kohm','4K70')]:
    add(refs,value,'Vishay','CRCW0402'+code+'FKED','0402; +/-1%; 100ppm/K; standard power 0.063W','https://www.vishay.com/docs/20035/dcrcwe3.pdf')
add('U1 U2 U3','BME688','Bosch Sensortec','0273017016','3x3mm LGA8; verify BME688 production variant 0x01','https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme688-ds000.pdf')
add('U4','SGP41','Sensirion','SGP41-D-R4','DFN6 plus exposed die pad; VOC and NOx','https://admin.sensirion.com/media/documents/5FE8673C/61E96F50/Sensirion_Gas_Sensors_Datasheet_SGP41.pdf')
add('U5','ENS160','ScioSense','ENS160-BGLT','3x3mm LGA9; VDD 1.8V','https://www.sciosense.com/wp-content/uploads/2023/12/ENS160-Datasheet.pdf')
add('U6','BME690','Bosch Sensortec','0273017048','3x3mm LGA8; verify BME690 production variant 0x02','https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme690-ds001.pdf')
add('U7','LTC4316','Analog Devices','LTC4316CDD#PBF','DFN10 plus EP; commercial 0 to 70C grade','https://www.analog.com/media/en/technical-documentation/data-sheets/4316fa.pdf')
add('U8','1.8V LDO','Diodes Incorporated','AP2112K-1.8TRG1','SOT25; fixed 1.8V; 600mA','https://www.diodes.com/datasheet/download/AP2112.pdf')
add('J1 J2','Qwiic socket','JST','SM04B-SRSS-TB(LF)(SN)','4 contacts; 1.00mm pitch; horizontal side entry','https://www.jst-mfg.com/product/pdf/eng/eSH.pdf')
if fan:
    # Rev C: retain useful capacitance at DC bias, rather than nominal value alone.
    rows=[r for r in rows if r['MPN']!='GRM155R61C105KA12D']
    for r in rows:
        if r['MPN']=='GRM188R61A475KE15D':r['References']='C9 C10 C14';r['Quantity']=3;r['MPN']='GRM188R61C475KE11D';r['Specification']='0603; 16V; X5R; +/-10%'
        if r['References']=='R2':r.update(Value='100 kohm',MPN='CRCW0402100KFKED')
        if r['References']=='R3':r.update(Value='39.2 kohm',MPN='CRCW040239K2FKED')
    for r in rows:
        extra={'GRM155R71C104KA88D':'C17 C22','GRM21BR61C106KE15L':'C18 C19 C23','GRM21BR61A226ME51K':'C20 C21','CRCW040210K0FKED':'R11 R15'}.get(r['MPN'],'')
        if extra:r['References']+=' '+extra;r['Quantity']=len(r['References'].split())
    add('R9 R10','1 kohm','Vishay','CRCW04021K00FKED','0402; 1%; 0.063W; enable pulldowns','https://www.vishay.com/docs/20035/dcrcwe3.pdf')
    add('R12','37.4 kohm','Vishay','CRCW040237K4FKED','0402; 1%; current-limit setting; do not substitute value','https://www.vishay.com/docs/20035/dcrcwe3.pdf')
    add('R13','73.2 kohm','Vishay','TNPW040273K2BEED','0402; 0.1%; 25ppm/K; boost feedback upper','https://www.vishay.com/docs/28758/tnpw_e3.pdf')
    add('R14','10 kohm','Vishay','TNPW040210K0BEED','0402; 0.1%; 25ppm/K; boost feedback lower','https://www.vishay.com/docs/28758/tnpw_e3.pdf')
    add('U9','I2C GPIO','Texas Instruments','TCA9536DGKR','VSSOP8 DGK; fixed 7-bit address 0x41','https://www.ti.com/lit/ds/symlink/tca9536.pdf')
    add('U10','Latched input protection','Texas Instruments','TPS2553DBVR-1','SOT23-6 DBV; MUST be -1 latch-off variant','https://www.ti.com/lit/ds/symlink/tps2553.pdf')
    add('U11','5 V boost','Texas Instruments','TPS61023DRLR','SOT563 DRL; true output disconnect','https://www.ti.com/lit/ds/symlink/tps61023.pdf')
    add('L1','1 uH','Coilcraft','XFL4020-102MEC','4x4x2.1mm max-height; shielded; 4.5A Isat at 10% drop; short terminal pin2 to SW','https://www.coilcraft.com/getmedia/50632d43-da1b-4cdb-8ab4-3029cab51df3/xfl4020.pdf')
    add('D1','Schottky clamp','Nexperia','PMEG2010ER,115','SOD123W/CFP3; 20V 1A; K=1 to +5V, A=2 to GND','https://assets.nexperia.com/documents/data-sheet/PMEG2010ER.pdf')
quantity=sum(r['Quantity'] for r in rows)
assert quantity==(53 if fan else 34)
expected={r['Refs'] for r in csv.DictReader((root/'fabrication/kicad-bom.csv').open(newline=''))}
assert {ref for r in rows for ref in r['References'].split()}==expected
with (root/'fabrication/purchasing-bom.csv').open('w',newline='',encoding='utf-8-sig') as f:
    w=csv.DictWriter(f,rows[0].keys());w.writeheader();w.writerows(rows)
(root/'fabrication/purchasing-bom.json').write_text(json.dumps(rows,indent=2)+'\n')
print(f'{len(rows)} BOM lines, {quantity} purchased parts; holes/test pads/JP1 are bare-board features.')
