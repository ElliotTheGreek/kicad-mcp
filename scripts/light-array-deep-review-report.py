"""Produce a traceable engineering review; CAD checks are not physical qualification."""
from pathlib import Path
import json,csv,hashlib,html
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,PageBreak,Table,TableStyle,KeepTogether
from reportlab.lib.styles import getSampleStyleSheet,ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
root=Path(__file__).resolve().parents[1]/'designs/light-array'
src={r['name']:r for r in json.loads((root/'datasheets/sources.json').read_text())}
extra={
 'TDK1uF':('TDK exact product specification','https://product.tdk.com/en/search/capacitor/ceramic/mlcc/info?part_no=C1608X7R1C105K080AC'),
 'Murata100nF':('Murata exact product specification','https://ds.murata.com/simsurfing/mlcc.html?oripartnumbers=%5B%22GRM155R71E104KE14D%22%5D&partnumbers=%5B%22GRM155R71E104KE14%22%5D&rgear=zzo&rgearinfo=eu-en'),
 'Murata10uF':('Murata exact product specification','https://ds.murata.com/simsurfing/mlcc.html?oripartnumbers=%5B%22GRM21BR61C106KE15L%22%5D&partnumbers=%5B%22GRM21BR61C106KE15%22%5D&rgear=jomoqke&rgearinfo=com'),
 'JST':('JST SH series specification and drawing','https://www.jst-mfg.com/product/pdf/eng/eSH.pdf'),
 'TSW':('Samtec exact product selection','https://www.samtec.com/products/tsw-102-07-g-s'),
 'FTS2':('Samtec exact product selection','https://www.samtec.com/products/fts-102-01-l-s'),
 'FTS8':('Samtec exact product selection','https://www.samtec.com/jp/products/fts-104-01-l-d'),
}
for key,(title,url) in extra.items():src[key]={'name':title,'url':url,'evidence':'Official web specification viewed; PDF not archived where server rejected download. Generic KiCad connector envelopes are nominal, not certified supplier CAD.'}
active={
 'U1':('AS7265x','PDF pp4-8; Figure56 flash list and application circuit','I2C supply2.7-3.6V;3.3V host. Pins14/17 supply,16 ground;8 high selects I2C;3-6 SPI flash;9/10 private slave bus;11/12 host. Slave resets driven from1/20.'),
 'U2':('AS7265x','PDF pp4-8; package/application sections','AS72652 has a DIFFERENT NC table from master. Only reset2, private bus9/10, power14/17/16 and optional interrupt13 used. Unused LED sinks and reserved pins isolated.'),
 'U3':('AS7265x','PDF pp4-8; package/application sections','AS72653 slave pinout independently checked. Separate reset and common private bus; no host address conflict.'),
 'U4':('AS7343','PDF pp7,10; application circuit p50; package drawing','1.7-1.98V VDD;1.8V dedicated rail and PCA9306 translation. Correct pin1VDD,2SCL,3GND,5PGND,7INT,8SDA. LDR/GPIO unused and not driven. Local100nF plus1uF.'),
 'U5':('LTR390','PDF pp3-5; electrical and I2C sections','1.7-3.6V supply;3.3V host,0x53. Pin1VDD,2NC,3GND,4SCL,5INT,6SDA. Top/bottom drawing mirrored correctly. Local100nF plus4.7uF. PROCUREMENT HOLD: obsolete/discontinued.'),
 'U6':('VCNL4040','PDF pp2,14; electrical/application sections','2.5-3.6V supply;0x60. Pin3 filtered VDD,4 internal LED anode,2/5 common cathode driver,1GND,6INT,7SDA,8SCL.10ohm supply filter,1uF and10uF reservoir. Internal emitter controlled separately; J4 does not remove its3.3V.'),
 'U7':('SST25PF040C','PDF pp4-5 pinout, p20 Table5-3; AS7265x Figure56','2.3-3.6V,4Mbit single SPI mode0/3. Exact family listed by ams. Pin3WP and7HOLD high. JEDEC response62 06 13 00. Program262144-byte complete Gen2 image at0 and verify readback/protection. Actual master/slave boot remains a bench test.'),
 'U8':('TLC59116','PDF pp4-7 pin/electrical tables; current-setting/application sections','RHB QFN32 numbering reviewed,33EP ground. AddressA3:A0=0001 gives0x61.3.0-5.5V logic supply and up to17V sink outputs. Only LED anodes carry5V. Reset high, unused outputs isolated. DefaultAllCall0x68 disabled; reset0x6B unshared. Absolute current error8% is specified at26mA, not at our11.1mA setpoint.'),
 'U9':('OPA2320','PDF p4 pinout; electrical and transimpedance sections','Dual DGK8 mapping verified.1.8-5.5V RRIO supply, analog3.3V rail. ChannelA TIA with100k//100pF feedback; channelB buffers half-supply. Output swing and amplifier stability require bench confirmation with actual photodiode/copper capacitance.'),
 'U10':('ADS1115','PDF p3 pinout; recommended limits, input circuit and configuration sections','DGS10 mapping verified.2.0-5.5V supply. ADDR grounded0x48. AIN0/1 measure TIA-VREF,AIN2 analog rail/2,AIN3 grounded. PGA +/-2.048V does not permit analog inputs beyond supply rails.100ohm/10nF input filtering.'),
 'U11':('AP2112','PDF p5 electrical table; typical application and SOT25 drawing','AP2112K-1.8TRG1: pin1IN,2GND,3EN high,4NC,5OUT. Minimum specified load1mA is now met by mandatory1.5k bleed.4.7uF input/output selected to retain>=1uF effective capacitance. Static1.8V +/-1.5% is not an all-temperature board qualification.'),
 'U12':('PCA9306','PDF p4 pinout; pp14-15 section8.1.7; application; p29 DCT lands','DCT8 only.1GND,2VREF1=1.8V,3SCL1,4SDA1,5SDA2,6SCL2,7VREF2,8EN.7/8 join through200k to3.3V with100pF toground. R27 absorbs reference injection so LDO need not sink current. Recommended DCT lands1.1x0.4mm at0.65pitch used.'),
 'PD1':('InGaAs','PDF pp1-2 electrical and bottom-view package','Broad600-1750nm,70pF atzero bias.1V maximum reverse bias; this circuit operates nominally atzero bias aroundVREF. Pin2anode,5cathode;1/3/4/6 case grounded. Bottom-view drawing mirrored for top-view PCB.'),
 'D1':('VLMU1610','Electrical table and package/land drawing','365nm;60mA maximum, VF max4.0V at20mA.11.1mA nominal. At4.75V supply, verify UV sink compliance at temperature; cold forward-voltage limit is not fully established by the room-temperature table. Top-view cathode orientation checked.'),
 'D2':('VLMU3100','PDF p3 polarity and land drawing; electrical table','405nm;30mA maximum, VF max3.8V at20mA. Manufacturer1=ANODE,2=CATHODE corrected in symbol/footprint. Lands1.25x2.4mm,3.2mm center pitch.'),
 'D3':('WhiteLED','Electrical table, thermal derating graph and package drawing','White;20mA and70mW maxima at25C, current derates as ambient rises. Cathode dot. Lands0.8x0.8mm,1.5mm pitch. Use measured current/power/temperature;5-40C provisional local ambient and one LED at a time.'),
 'D4':('VSMY1850','Electrical and bottom-view package/land drawing','850nm;100mA maximum, VF max1.9V at100mA. Manufacturer lands1.0x1.2mm,1.6mm pitch. Bottom-view drawing converted to component-side polarity.'),
 'D5':('VSMY1940','Electrical and bottom-view package/land drawing','940nm;100mA maximum,VF max1.8V at100mA. Same reviewed1.0x1.2mm lands and1.6mm pitch. Final local reroute restores clearance around rotated pads.'),
 'D6':('LED1050','PDF pp1-2 electrical and package','1050nm;50mA maximum,VF max1.5V at50mA. Physical mark is CATHODE.1.5mm square lands at3.5mm pitch.'),
 'D7':('LED1200','PDF pp1-2 electrical and package','1200nm;50mA maximum,VF max1.5V. Physical mark is ANODE.1.5mm square lands at3.5mm pitch.'),
 'D8':('LED1300','PDF pp1-2 electrical and package','1300nm;50mA maximum,VF typical1.1V, no maximum claimed from a typical value. Physical mark is ANODE.1.5mm square lands at3.5mm pitch.'),
 'D9':('LED1460','PDF pp1-2 electrical and package','1460nm;50mA maximum,VF max1.5V. Physical mark is ANODE.1.5mm square lands at3.5mm pitch.'),
 'D10':('LED1550','PDF pp1-2 electrical and package','1550nm;50mA maximum,VF typical1.05V. Physical mark is ANODE.1.5mm square lands at3.5mm pitch.'),
 'D11':('LED1650','PDF pp1-2 electrical and package','1650nm;100mA maximum, VF typical0.85V at20mA. Pad1=CATHODE,2=ANODE; physical chamfer is ANODE side. Nominal envelope slightly conservatively enlarged in3D model.'),
 'J1':('JST','SH series PDF pp1,3; exact MPN','1mm pitch,4 contacts;1A/50V series rating exceeds prototype supplies.1GND,2V3V3,3SDA,4SCL. Grounded mounting tabs. Use exact side-entry SH part and verify mating cable orientation.'),
 'J3':('TSW','Exact orderable product page and TSW series specification','2.54mm pitch,2 contacts,0.635mm square posts;3.3A+ series capacity exceeds300mA rail.1=5V,2GND. Bare unkeyed header; polarity must be enforced by wiring/fixture.'),
 'J4':('FTS2','Exact product page/FTS series','1.27mm pitch,2 contacts; passive series loop in5V LED rail. Mechanical lid switch required for hardware cutoff. Connector model is a nominal KiCad header envelope.'),
 'J5':('FTS8','Exact product page/FTS series','1.27mm2x4 posts,3.3V SPI programmer pin map independently audited. Pin1MISO,2V3V3,3SCK,4MOSI,5CS,6GND,7RESET,8MODE. Do not connect competing power sources.'),
}
cap_sources={'GRM155R71E104KE14D':'Murata100nF','C1608X7R1C105K080AC':'TDK1uF','GRM185R61C475KE11D':'GRM185R61C475KE11','GRM21BR61C106KE15L':'Murata10uF','GRM21BR61A226ME44L':'GRM21BR61A226ME44','GRM155R71H103KA88D':'GRM155R71H103KA88','GRM1555C1H101JA01D':'GRM1555C1H101JA01'}
rows=list(csv.DictReader((root/'fabrication/BOM-grouped.csv').open(encoding='utf-8-sig')))
coverage=[]
for row in rows:
 refs=row['Reference'].split();ref=refs[0];mpn=row['MPN']
 if ref in active:key,section,detail=active[ref]
 elif ref.startswith('C'):
  key=cap_sources[mpn];section='Exact product specification; cached Murata sheets p2 where available'
  detail=row['Notes']+'. Package size agrees with BOM footprint. All nominal voltage ratings exceed their connected rail (highest rail5.25V). MLCC capacitance under DC bias is not its nominal value; C23/C24 effective capacitance must stay>=1uF. C15/C26 use C0G for feedback/bias stability.'
 elif ref.startswith('R'):
  key='TNPW0402' if mpn.startswith('TNPW') else 'CRCW0402';section='Series electrical table, order-code and dimensional sections'
  detail=row['Notes']+'. Code/value and0402 package reviewed.63mW/50V-class ratings exceed normal rail stresses. R27 dissipates about2.2mW; R8 sets current, R10 TIA gain, R11/R12 midpoint ratio. External current limiting is required for faults; these resistors are not fuses.'
 else:raise AssertionError('Missing review '+ref)
 source=src[key];coverage.append({'references':refs,'mpn':mpn,'source':key,'section':section,'review':detail,'evidence':source})
assert len(coverage)==45 and sum(len(r['references']) for r in coverage)==84
audit=json.loads((root/'reports/independent-audit.json').read_text())
vlow=1.8*.985;vhigh=1.8*1.015
im=1.26*127/128*15/1690
analysis=[
 ('1.8V domain','The old BSS138 circuit relied on threshold margin that the datasheet did not guarantee:1.773V rail minus AS7343 VOL0.4V gives VGS1.373V, below BSS138 maximum threshold1.5V at its specified test current. PCA9306 replaces it; both low-side pullups connect to1.8V only.'),
 ('LDO and translator bias','AP2112 requires at least1mA load for its stated regulation condition. The AS7343 active current alone is only about280uA. R27 now guarantees approximately1.17mA resistor current at minimum nominal rail/tolerance; even subtracting the conservative17.5uA maximum possible bias injection leaves more than1mA. The drop from3.135V input to1.827V output exceeds the specified0.7V worst dropout. Line/load/temperature and transient behavior still require measurement.'),
 ('LED current and power','Nominal ILED=1.26*(127/128)*15/1690=11.096mA. A15% engineering allowance divided by0.99 resistor tolerance gives12.89mA. This is NOT a manufacturer-guaranteed11mA current tolerance: the datasheet8% absolute error is specified at26mA. A conservative full5.25V drop bound is67.7mW, below white70mW at25C. Thermal derating still applies. Measure every channel; investigate>13mA and restrict provisional local ambient to5-40C.'),
 ('Rails and power budget','Required externally regulated supplies:3.3V +/-5%,250mA available;5V +/-5%,300mA available. Triad uses3.3V, AS7343 only1.8V, all other logic3.3V, only externalLEDanodes use5V. TLC static logic consumption can be tens of milliamps and VCNL emitter pulses add load. No regulator here creates3.3V from5V. No reverse-polarity, overvoltage or powered-host/unpowered-board qualification is claimed.'),
 ('I2C integrity','Six unique host addresses39/48/49/53/60/61 hexadecimal. Triad slaves reside on a physically separate bus. TLCAllCall68 is disabled; reset6B is unshared. Start100kHz with total bus capacitance<=200pF and effective pullups>=2.2k. With4.7k/200pF,30-70% rise time is approximately0.80us; confirm scope waveforms on both translator sides.'),
 ('Analog headroom','PD is nominally zero-biased; TIA uses100k//100pF and buffered midrail. Equivalent ADC step0.625nA is a quantization step, not a sensitivity or noise-floor guarantee. The amplifier can rail before ADS1115 full-scale; the driver now flags supply-relative headroom separately.100mV warning margin is engineering guidance. Check physical stability, dark offset, leakage, settling and SWIR signal/noise.'),
 ('Assembly geometry','D2 uses manufacturer1=A/2=K numbering. D2-D5 solder lands now follow manufacturer drawings. D6 polarity dot means cathode; D7-D10 mark means anode; D11 chamfer means anode. Native DRC and isolated-unused-pin checks pass. Ordinary SMD pads have no via-annulus overlap; two intentionally exposed U8 thermal vias require assembler paste/wicking review.'),
 ('Mechanics and optics','45x45x1.2mm board,9mm clear central hole,22.6mm optical package-center circle. STEP solid validity, bore clearance, STL board bounds and sampled empty hole were checked. Nominal models are not toleranced supplier CAD. Parallel sensor fields do not automatically view one microscopic spot; validate overlap, enclosure lip, reflection/fluorescence and dark/white calibration on hardware.'),
]
limits=[
 'PROCUREMENT HOLD: U5 LTR-390UV-01 is obsolete/discontinued. A verified source of genuine traceable bare parts is required before assembly. No unreviewed UV-sensor substitution.',
 'No assembled hardware was powered in this work. I2C ACKs, firmware boot, all18Triad channels and other sensor channels, all11LED emissions, thermal behavior, analog stability and accuracy are not physically proven.',
 'C23/C24 effective capacitance, cold UVLED headroom, whiteLED thermal/current limits, boot/readback and all sensor responses are first-article acceptance items.',
 'CAD DRC ignores only configured categories listed in native reports: footprint_filters_mismatch, footprint_type_mismatch, missing_courtyard, track_not_centered_on_via and tuning_profile_track_geometries. Copper connectivity/clearance and schematic parity checks are enabled; no per-item exclusions.',
 'The included16 protocol tests use simulated transports; they exercise framing, errors and control flow rather than semiconductor operation. They also pass with Python optimization enabled.',
 'Some exact capacitor and connector specifications were reviewed on manufacturer web pages when PDF downloads were unavailable. Those references are listed explicitly. Cached AT25SF041B and BSS138 PDFs are historical and no longer represent BOM parts.',
]
report={'revision':'C','date':'2026-11-30','status':'CAD_REVIEW_PASS_WITH_PROCUREMENT_HOLD','scope':'Manufacturer-source, saved-CAD and simulated-protocol review for a first prototype; no physical qualification','cad_sha256':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in (root/'hardware').glob('light-array.kicad_*') if p.suffix in ['.kicad_pro','.kicad_sch','.kicad_pcb']},'bom_MPN_lines':45,'populated_parts':84,'independent_checks':audit['checks_passed'],'analysis':[{'topic':a,'finding':b} for a,b in analysis],'limits':limits,'coverage':coverage,'procurement_evidence':['https://shop.schukat.com/de/en/EUR/Lite-On/LTR-390UV-01/p/47009','https://www.digikey.com/en/products/detail/lite-on-inc/LTR-390UV-01/7322497'],'external_specifications':extra}
(root/'reports/deep-review.json').write_text(json.dumps(report,indent=2))
styles=getSampleStyleSheet();styles.add(ParagraphStyle(name='ReviewBody',fontSize=9,leading=12.5,spaceAfter=7));styles.add(ParagraphStyle(name='ReviewHead',fontSize=12,leading=16,fontName='Helvetica-Bold',spaceBefore=12,spaceAfter=7,keepWithNext=True,textColor=colors.HexColor('#164d49')))
P=lambda s:Paragraph(html.escape(s),styles['ReviewBody'])
story=[Paragraph('Light Array Rev C',styles['Title']),Paragraph('Manufacturer-source and electrical review',styles['Heading2']),P('Prepared2026-11-30 |84populated parts |45exact MPN lines'),P('CAD review passes after corrections. PROCUREMENT HOLD: obsolete LTR390 stock must be confirmed. This report supports a first prototype; it does not certify physical operation.')]
for a,b in analysis:story.extend([Paragraph(a,styles['ReviewHead']),P(b)])
story.append(Paragraph('Three verification views',styles['ReviewHead']))
for s in ['1. Manufacturer review: package pin maps, land patterns, voltage domains, supply/load constraints, current limits, address/register behavior and ordering codes. See complete45-line coverage below.',f'2. Saved design: native ERC/DRC/parity zero; independent audit {audit["checks_passed"]} checks, including exact expected-vs-schematic-vs-PCB net membership, isolated unused pins, BOM/footprint agreement, geometry and16simulated protocol tests.', '3. Delivered artifact: release script extracts a fresh ZIP, verifies every SHA-256, reruns native ERC/DRC/parity and independent/model checks, and confirms portable model paths. The actual results are in reports/package-verification.json and fresh-sch/pcb-check.json.']:story.append(P(s))
story.append(Paragraph('Limits and required acceptance',styles['ReviewHead']))
story.extend(P(x) for x in limits)
story.append(PageBreak());story.append(Paragraph('Complete BOM source coverage',styles['Heading1']))
for row in coverage:
 block=[Paragraph(html.escape(' '.join(row['references'])+' | '+row['mpn']),styles['ReviewHead']),P(row['review'])]
 source=row['evidence'];url=html.escape(source['url'],quote=True)
 block.append(Paragraph('Source: <link href="'+url+'" color="#165ca0">'+html.escape(source['name'])+'</link>. '+html.escape(row['section'])+'. '+('Archived PDF with SHA-256 in datasheets/sources.json.' if source.get('sha256') else 'Official web evidence; see reports/deep-review.json for full URL.'),styles['ReviewBody']))
 story.append(KeepTogether(block))
story.append(Paragraph('Procurement evidence',styles['ReviewHead']))
for url in report['procurement_evidence']:story.append(Paragraph('<link href="'+html.escape(url,quote=True)+'" color="#165ca0">LTR390 distributor lifecycle listing</link>',styles['ReviewBody']))
def footer(c,d):
 c.setFont('Helvetica',8);c.drawString(36,24,'Light Array C | Source/CAD review; physical acceptance required');c.drawRightString(A4[0]-36,24,str(d.page))
SimpleDocTemplate(str(root/'fabrication/Deep-review.pdf'),pagesize=A4,leftMargin=36,rightMargin=36,topMargin=36,bottomMargin=42,title='Light Array Rev C deep review').build(story,onFirstPage=footer,onLaterPages=footer)
print('Deep review:45MPNlines,84parts; CAD pass with procurement hold')

