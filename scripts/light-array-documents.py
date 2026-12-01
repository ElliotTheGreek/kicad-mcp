from pathlib import Path
import json,html,hashlib,urllib.request
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Image,Table,TableStyle,PageBreak
from reportlab.lib.styles import getSampleStyleSheet,ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
root=Path(__file__).resolve().parents[1]/'designs/light-array';styles=getSampleStyleSheet()
styles.add(ParagraphStyle(name='BodyCompact',fontName='Helvetica',fontSize=9.2,leading=13,spaceAfter=8))
styles.add(ParagraphStyle(name='SectionLight',fontName='Helvetica-Bold',fontSize=11,leading=15,spaceBefore=12,spaceAfter=7,textColor=colors.HexColor('#164d49'),keepWithNext=True))
def footer(c,d):
 c.setFont('Helvetica',8);c.setFillColor(colors.HexColor('#555555'));c.drawString(36,24,'Light Array C | Prototype fabrication package | 2026-11-30');c.drawRightString(A4[0]-36,24,str(d.page))
def build(name,story):SimpleDocTemplate(str(root/'fabrication'/name),pagesize=A4,rightMargin=36,leftMargin=36,topMargin=36,bottomMargin=42,title=name[:-4],author='Light Array project').build(story,onFirstPage=footer,onLaterPages=footer)
story=[]
for para in (root/'ASSEMBLY-AND-TEST.txt').read_text().split('\n\n'):
 lines=para.splitlines()
 if len(lines)>1 and lines[0].isupper():
  story.append(Paragraph(html.escape(lines[0]),styles['SectionLight']));story.append(Paragraph(html.escape('\n'.join(lines[1:])).replace('\n','<br/>'),styles['BodyCompact']))
 else:story.append(Paragraph(html.escape(para).replace('\n','<br/>'),styles['BodyCompact']))
build('Assembly-and-test-guide.pdf',story)
audit=json.loads((root/'reports/independent-audit.json').read_text());budget=json.loads((root/'reports/budget.json').read_text());model=json.loads((root/'reports/model-audit.json').read_text())
story=[Paragraph('Light Array C',styles['Title']),Paragraph('CAD verification and prototype build package',styles['Heading2']),Image(str(root/'fabrication/board-top.png'),width=360,height=312),Spacer(1,10)]
rows=[['Check','Result'],['Schematic ERC','0 errors / 0 warnings'],['PCB DRC including schematic parity','0 errors / 0 warnings / 0 unconnected'],['Independent net/pin/geometry/export checks',str(audit['checks_passed'])+' passed'],['Host protocol simulations','16 passed; simulated bus only'],['Geometry','45 x 45 x 1.2 mm; 4 layers; D9 mm opening'],['Population','84 parts / 104 footprints / '+str(audit['board']['viaCount'])+' vias'],['Parts planning estimate','$'+str(budget['parts_estimate_USD'])+' USD; quote required']]
tab=Table(rows,colWidths=[295,228],hAlign='LEFT');tab.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#164d49')),('TEXTCOLOR',(0,0),(-1,0),colors.white),('FONTNAME',(0,0),(-1,0),'Helvetica-Bold'),('FONTSIZE',(0,0),(-1,-1),9),('BOTTOMPADDING',(0,0),(-1,-1),8),('TOPPADDING',(0,0),(-1,-1),8),('GRID',(0,0),(-1,-1),.3,colors.HexColor('#cccccc'))]));story+=[tab,Spacer(1,14),Paragraph('<b>Physical validation remains to be done.</b> No assembled board has been powered or optically tested. Use this package for the first prototype, then complete the supplied acceptance procedure before production. CAD checks establish saved-file connectivity and rule compliance; they do not prove optical accuracy, signal-to-noise, firmware boot or thermal behavior.',styles['BodyCompact']),PageBreak()]
story+=[Paragraph('What to send to the fabricator',styles['Heading1'])]
for para in [
 'Send the entire release ZIP. fabrication/pcb contains four copper layers, masks, silkscreens, paste layers, the outer and inner board contours, separate plated/unplated drill files, and drill maps. The central opening is a routed contour, not a drill tool.',
 'Use BOM.csv (or BOM-grouped.csv), positions-assembly.csv, both assembly PDFs, schematic.pdf and Assembly-and-test-guide.pdf for assembly. Provide the official Generation-2 firmware image and require programming/readback verification and electrical acceptance. hardware contains the editable KiCad10 project and portable component models.',
 'Order45x45mm,1.2mm nominal, four-layer FR4, ENIG, green mask and white legend. Gerber-job extents include the0.05mm edge drawing stroke; the manufacturing contour centreline is45.00mm. Its Finish=None field is unspecified metadata: the order and assembly guide specify ENIG. Agree a symmetric fabricator-standard stackup and thickness tolerance before production.',
 'For Blender use light-array-assembly.stl; light-array-bare-board.stl is also included. Coordinates represent millimetres. For enclosure CAD, prefer light-array-assembly.step. Custom optical-part models are simplified package envelopes. The STL bare board was checked against the45x45x1.2mm bounds, analytical hole-subtracted volume, and sampled empty space inside the9mm opening.',
 'Rev C retains the 9 mm central opening and22.6 mm wreath. Seven sensor packages and eleven LEDs face forward. It replaces the1.8V translator withPCA9306, adds regulator loading/decoupling, uses explicitly supportedSST25PF040C flash, reduces LED current to11.1mA, corrects LED lands/polarity annotations and strengthens host fault/headroom checks. See Deep-review.pdf and REVISION-C.txt.',
 'PROCUREMENT HOLD: U5 LTR-390UV-01 is obsolete/discontinued. Confirm genuine traceable stock before ordering assembly. CAD review does not establish availability, physical function or instrument accuracy. Deep-review.pdf covers all45MPNlines and the remaining acceptance items.',
 'Sensors: AS72651/52/53, AS7343, LTR390, VCNL4040 and a broadband InGaAs detector with OPA2320/ADS1115 readout. Eleven independent external LEDs:365,405,white,850,940,1050,1200,1300,1460,1550,1650nm. The InGaAs detector plus sequential LEDs adds active SWIR features; it is not a continuously resolved SWIR spectrometer.',
 'I2C7-bit addresses:0x39,0x48,0x49,0x53,0x60,0x61. Triad slaves use a separate internal bus. The AS7343 has1.8V power and translated I2C. The TLC59116 default AllCall0x68 is disabled by the supplied driver. The driver uses DC one-LED-at-a-time acquisition and separate VCNL4040 proximity pulses.',
 'The parts estimate excludes PCB fabrication, assembly, programming, shipping, tax, host, enclosure and optics. Exact distributor quotes and availability must be checked at order time. Some SWIR LEDs need Mouser cut tape rather than DigiKey reel-only listings.'
]:story.append(Paragraph(html.escape(para),styles['BodyCompact']))
build('Verification-summary.pdf',story)
notes='''LIGHT ARRAY C - START HERE
This is a first-prototype fabrication package. Saved CAD and host protocol simulation checks pass; physical operation and optical performance are not yet tested.
PROCUREMENT HOLD: obsolete LTR-390UV-01 requires confirmed genuine traceable stock before assembly.
Read fabrication/Deep-review.pdf, Verification-summary.pdf and Assembly-and-test-guide.pdf first. REVISION-C.txt lists corrections.
Fabrication: fabrication/pcb (Gerber, paste, drills, drill maps), BOM.csv, positions-assembly.csv, assembly-top.pdf, assembly-bottom.pdf, light-array.ipc.
Editable source: hardware/light-array.kicad_pro, .kicad_sch, .kicad_pcb, project symbols/footprints and portable 3D models. KiCad10 required.
Enclosure: fabrication/light-array-assembly.step, light-array-assembly.stl, light-array-bare-board.stl. STL coordinates are millimetres.
Host control: firmware/light_array.py; needs Python3, smbus2, a Linux3.3V I2C host. Unit tests use a simulated bus. Official AS7265x Gen2 flash image is under firmware/vendor and MUST be programmed.
Evidence: reports/final-erc.json, final-drc.json, independent-audit.json, model-audit.json, protocol-tests.txt, package-verification.json. SHA256SUMS.txt covers packaged files.
Optical heads face forward around the central opening; they need a fixed sample geometry and calibration. No camera or fibers are included.
'''
(root/'START-HERE.txt').write_text(notes)
(root/'firmware/vendor/PROVENANCE.txt').write_text('Official ams OSRAM AS7265x evaluation software v4.2.1 archive:\nhttps://ams-osram.com/o/download-server/document-download/download/29941137\nExtracted Generation_2 firmware files, retrieved2026-11-30. Use AS7265_complete.bin at address0 for a blank flash, not the update image. Original filenames and vendor warning are retained.\nSHA256 complete image: '+audit['firmware_sha256']+'\nManufacturer firmware remains subject to the manufacturer terms.\n')
licenses=root/'LICENSES';licenses.mkdir(exist_ok=True)
url='https://gitlab.com/kicad/libraries/kicad-packages3D/-/raw/master/LICENSE.md'
try:(licenses/'KiCad-libraries-license.txt').write_bytes(urllib.request.urlopen(url,timeout=30).read())
except Exception as e:raise RuntimeError('Could not include KiCad model license') from e
(licenses/'ATTRIBUTION.txt').write_text('Standard footprints, symbols and3D models: KiCad library contributors, installed KiCad10.0 distribution; https://gitlab.com/kicad/libraries/ . Library data is CC-BY-SA4.0 with the KiCad design exception; see included license. Custom optical-part STEP files are simplified envelopes generated for this project from manufacturer dimensions. Manufacturer datasheets and firmware retain their original notices. Reference design research included SparkFun Spectral Triad: https://github.com/sparkfun/Qwiic_Spectral_Sensor_AS7265x . No SparkFun board files are required to build this PCB.\n')
print('Created assembly/test guide, verification summary, startup notes, firmware provenance and attribution.')
