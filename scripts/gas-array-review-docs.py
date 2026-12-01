"""Update the Rev C engineering handoff without modifying CAD."""
from pathlib import Path
import csv,json,re
root=Path(__file__).resolve().parents[1]/'designs/gas-array-fan'
p=root/'README.md';s=p.read_text(encoding='utf-8')
s=s.replace('Rev B','Rev C').replace('394 checks','400 checks').replace('26 BOM lines, 528 track segments, 47 vias','25 BOM lines, 584 track segments, 52 vias')
s=s.replace('The 1 MΩ / 392 kΩ, 1% divider stays within the selection window at tolerance extremes.','The 100 kΩ / 39.2 kΩ, 1% divider stays within the selection window with resistor tolerance, temperature coefficient and translator input leakage included.')
s=s.replace('4.7 Ω / 1 µF logic-supply filter','4.7 Ω / 4.7 µF logic-supply filter')
s=s.replace('indoor, non-condensing, 0–55 °C.','indoor, non-condensing, **0–50 °C local sensor temperature**. Self-heating can require a lower ambient limit; verify in the final enclosure.')
s=s.replace('Use a short cable rated for the current; the JST SH rating is for the total chain.','Use a short **28 AWG, current-rated cable**; JST specifies its 1 A rating with 28 AWG wire, for the total chain. Target 3.0–3.465 V at the board under load and scope for ringing.')
s=s.replace('No individual DRC exclusions were added; KiCad\'s default ignored categories remain listed in native reports.','The deeper review also added a saved-zone refill action and made Gerber exports check/refill pours. All DRC categories, including the normally ignored categories, are enabled; there are no ignored checks or individual exclusions.')
s=s.replace('four ground/power pours.','four ground/power pours plus 178 via-only keepout areas over component SMT lands.')
s=s.replace('The 1.8 V rail must remain 1.71–1.98 V through fan starts and heater transitions.','The 1.8 V rail must remain 1.71–1.98 V through fan starts and heater transitions, with Bosch VDD ripple no greater than 50 mV peak-to-peak. Scope both supplies at the sensors.')
s=s.replace('Start with `MANUFACTURING.txt`', '**Rev C supersedes the previously emailed Rev B ZIPs. Do not order Rev B.** Read `DEEP-REVIEW.txt` for the findings, corrections, manufacturer references and remaining prototype tests. The new independent pin/specification audit passes 409 checks covering all 185 logical pins (187 physical electrical pads). These checks overlap the export audit and are not physical proof.\n\nStart with `MANUFACTURING.txt`')
s=s.replace('`gas-array-fan-model-check.py`','`gas-array-fan-model-check.py`, `gas-array-deep-review-native.py` (with `GAS_REVIEW_OUT` set to `reports/deep-review/final` under this design), and `gas-array-deep-audit.py`')
s=s.replace('The board has 66 footprints, 53 purchased parts on 26 BOM lines, 528 track segments, 47 vias','The board has 66 footprints, 53 purchased parts on 25 BOM lines, 584 track segments, 52 vias')
s += '\nRev C changes: no drilled vias in component solder lands; C9/C10 upgraded to 4.7 µF 0603; C9/C10/C14 use current Murata GRM188R61C475KE11D; C20/C21 upgraded to 22 µF 0805; lower-impedance address divider; local converter ground stitching; corrected local-symbol footprint filters; saved copper fills and refreshed fabrication/3D files. The static PWM feedback calculation is not a PFM/no-load voltage guarantee. Prototype acceptance must cover the entire load range and switching transients.\n'
p.write_text(s,encoding='utf-8')
p=root/'MANUFACTURING.txt';s=p.read_text()
for a,b in [('REV B','REV C'),('rev-b','rev-c'),('26 unique MPNs','25 unique MPNs'),('47 through vias','52 through vias')]:s=s.replace(a,b)
s=s.replace('STATUS\n','STATUS\nRev C supersedes the previously emailed Rev B archives. Do not build Rev B.\nRead DEEP-REVIEW.txt for the corrections and the pin/specification audit.\n')
s=s.replace('R13=73.2k, R14=10k, both 0.1%; R12=37.4k 1%; R9/R10=1k 1%.','R13=73.2k, R14=10k, both 0.1%; R12=37.4k 1%; R9/R10=1k 1%.\nR2=100k 1%, R3=39.2k 1%. C9/C10/C14=4.7uF 16V 0603, current\nMurata GRM188R61C475KE11D. C16/C20/C21=22uF 10V 0805.\nNo drilled vias overlap component solder lands. TP7 is a bare test point\nwith an intentional via. Filled/capped via-in-pad assembly is not required.')
s=s.replace('SGP41: no-clean paste, 125-150 um recommended stencil; 245 C peak for up to','Use a 125 um stencil for this assembly (SGP41 permits 125-150 um).\nSmallest rectangular aperture area ratio is 0.773 at 125 um; the assembler\nmust qualify paste release and exposed-pad coverage.\nSGP41: no-clean Type 3 paste; 245 C peak for up to')
s=s.replace('Keep ports open and free of adhesive, flux residue, coating and packaging dust.','Keep ports open and free of adhesive, flux residue, coating and packaging dust.\nShield SGP41 from direct light in the enclosure without obstructing gas flow.')
s=s.replace('budget for ESP32/other loads. Use short rated Qwiic cable; a generic ESP32\n3.3V pin is not automatically adequate. JST SH total chain rating is 1A;','budget for ESP32/other loads. Use short, current-rated 28 AWG Qwiic cable;\na generic ESP32 3.3V pin is not automatically adequate. JST SH specifies\n1A with 28 AWG wire; this is the TOTAL chain current, not fan output current;')
s=s.replace('Do not back-feed J3 with another supply. Do not hot-plug fan wires.','Do not back-feed J3 with another supply. Do not hot-plug fan wires.\nStart at room temperature. Intended local sensor range is 0-50 C, dry and\nnon-condensing. Self-heating may lower the permitted enclosure ambient.\nDo not drive SDA/SCL from a powered host into an unpowered sensor board.')
s=s.replace('   remains 1.71-1.98V. Verify fan OFF and capacitor discharge after command.','   remains 1.71-1.98V, with <=50mV peak-to-peak ripple at Bosch VDD pins.\n   Measure at sensor pins with short probe grounds, not only supply terminals.\n   Target board input 3.0-3.465V throughout start/heating/load transients.\n   Include OFF, no load, light load/PFM, full load and removal/start transients.\n   PWM feedback calculation is not a PFM or transient voltage guarantee.\n   Check J3 turn-off undershoot does not violate TPS61023 VOUT -0.3V limit.\n   Scope cable/input ringing at power connection and fan transitions; if the\n   input is not clean, qualify damping/bulk capacitance and re-test. TI suggests\n   bulk electrolytic/tantalum capacitance for long input cables.\n   Verify fan OFF and capacitor discharge after command.')
s=s.replace('   Programmed input limit is approximately 0.630-0.771A over resistor tolerance.','   Programmed input limit is approximately 0.630-0.771A over resistor tolerance.\n   Measure TOTAL Qwiic current with all heaters during startup, overload and\n   fault recovery; require <=1A and acceptable connector/cable temperature.\n   Estimated 0.939A fault-plus-sensor current uses some typical values and is\n   not a guaranteed worst case. Stop and revise power delivery if exceeded.')
s=s.replace('   MCU-only resets and intentional communication loss. Document state behavior.','   MCU-only resets and intentional communication loss. Require both segments\n   <=1us rise time at 100kHz and valid LOW levels at every receiving device.\n   Document state behavior. Do not assume the same chain supports 400kHz.')
s=s.replace('   This hardware has no trained gas classifier or gas-specific calibration.','   Check local temperatures remain 0-50C. Scope the 1.8V regulator through\n   cold start and heater steps: <=1.98V including overshoot is essential for ENS160.\n   This hardware has no trained gas classifier or gas-specific calibration.\n   Record instrument traces, board serial, source/cable/fan details and results.\n   A failed acceptance test blocks a production release and requires a fix.')
p.write_text(s)

review='''GAS ARRAY REV C - DEEP ELECTRICAL AND MANUFACTURABILITY REVIEW
30 November 2026 | KiCad 10.0.8 | Review of the protected 5V fan revision

RESULT AND LIMIT
The revised design passes the documented CAD, netlist, pin, voltage-budget,
geometry and host-software checks. It is suitable for prototype fabrication
and bench evaluation. No assembled board has been tested. This review cannot
certify perfect operation, fan compatibility, EMC, gas selectivity or production
yield. Use MANUFACTURING.txt acceptance tests before production approval.
Rev C supersedes the earlier Rev B files, including the emailed ZIPs.

THREE REVIEW PASSES
1. Manufacturer pin tables and operating limits: all sensor/IC supplies, grounds,
   address straps, exposed pads, enable polarities and passive selections.
2. Independent exported schematic/PCB comparison: all 185 logical pins, covering
   187 physical numbered electrical pads and all 66 footprints. See pin-matrix.csv.
3. Native manufacturing geometry and final outputs: strict ERC/DRC/parity, pad
   drilling, screw clearance, stencil geometry, copper pours, drills, placements,
   actual KiCad renders, STEP/STL, and archive extraction/recheck.

CORRECTIONS MADE
Drilled vias overlapped solder lands in the previous routing, including hidden
sensor joints. Ordinary connectivity DRC did not reject those. Rerouted the
ordinary interconnect, retained critical power/supply routing, and added 178
via-only keepout areas. Final geometry finds no drilled via in a component land.
TP7 is the sole intentional bare-test-pad overlap, requiring no via filling.

C9/C10 nominal 1uF 0402 parts modeled about 0.39uF at 3.3V. Replaced with
4.7uF 0603. The old 4.7uF MPN was obsolete; C9/C10/C14 now specify Murata
GRM188R61C475KE11D. At 3.5V, sampled 0/25/50C models plus 10% tolerance
and an additional 20% engineering allowance leave about 1.90uF per part.

C20/C21 changed from 10uF 16V to 22uF 10V 0805. At 5.25V and sampled
0/50C, modeled capacitance with 20% tolerance and another 20% allowance is
about 4.49uF EACH, above the TPS61023 4uF effective-output minimum.
Murata model values are typical; the additional allowance is an assumption,
not a manufacturer-guaranteed worst-case capacitance. Validate ripple on hardware.

R2/R3 changed from 1Mohm/392kohm to 100kohm/39.2kohm. Same address mask,
lower susceptibility to LTC4316 input leakage. With 1% tolerance, opposing
100ppm/C TCR, 0-70C, 3.0-3.465V and +/-100nA leakage, the ratio is
0.274847-0.288458, inside the allowed 0.26625-0.29625 window.

Added local ground stitches at (15.8,5.6) and (22.25,6.0)mm. U11 ground to
its via is 0.725mm; C20 ground to its via is 1.414mm. They connect to In2 GND
under the converter. SW remains on B.Cu, no vias, 1.903mm long; short inductor
terminal goes to SW. Local input/output and feedback routing was inspected.

Three generic-symbol footprint filters falsely rejected the correct physical
packages. Replaced those symbol references with project-local equivalents
for D1/L1/J3. Pin identities and connections are unchanged; ERC remains clean.

The final 3D review corrected an upside-down SGP4x STEP-model transform.
The gas opening now faces up; the physical footprint, pin1 and all wiring were
unchanged. The shared manufacturer model has cosmetic SGP40 lettering; the
BOM device remains SGP41-D-R4 with the same verified package envelope.

KiCad DRC --refill-zones calculates fills without necessarily saving them.
Added MCP fill_pcb_zones to persist copper and made Gerber export use
--check-zones. Regression coverage verifies both the saved fills and inner-layer
Gerber regions. Release PCB has saved pours; all four copper Gerbers contain
filled regions. All normally ignored DRC categories are enabled; no exclusions.

SENSOR PIN AND RAIL REVIEW
U1/U2/U3 BME688 and U6 BME690: clockwise package numbering checked against
manufacturer drawing. Pins 1/7 GND; 2 CSB=3.3V; 3 SDA; 4 SCL; 5 address;
6 VDDIO=3.3V; 8 VDD=1.8V. U1/U3 address LOW, U2/U6 HIGH. Main host
addresses 0x76/0x77; LTC4316 XOR0x40 maps U3/U6 to 0x36/0x37.
Core operating range 1.71-3.6V; I/O 1.2-3.6V; VDD ripple <=50mV p-p.
Wait for both rails before commands. CSB fixed HIGH selects I2C.

U4 SGP41: 1 filtered VDD3.3V via 4.7ohm; 2 GND; 3 SDA; 4 GND;
5 VDDH3.3V; 6 SCL; exposed pad7 GND. Address0x59. Two upgraded local
4.7uF capacitors. Recommended local maximum temperature is 50C (55C is
an absolute limit, not the intended operating target). Protect from direct light,
contamination and condensation; use conditioning/measurement timing from Sensirion.

U5 ENS160: 1 SDA; 2 SCL; 3 ADDR=GND; 4 VDD1.8V; 5 VDDIO3.3V;
6 INTn to TP4; 7 CSn=3.3V; 8/9 GND. Address0x52. Core 1.71-1.98V;
1.98V is also its absolute upper limit. 10uF core/100nF I/O bypass provided.
Pin1 orientation and 3x3 land array checked. Respect warm-up/status flags;
eCO2 is an estimate, not a direct CO2 measurement.

OTHER IC AND POWER REVIEW
U7 LTC4316: common 3.3V input/output domains, correct SDA/SCL directions,
EN tied HIGH, READY pulled up, XORL grounded, XORH revised divider; EP GND.
Commercial CDD grade 0-70C. Ordinary I2C supported; no SMBus PEC assumption.

U8 AP2112K-1.8TRG1: IN/EN=3.3V, GND correct, NC left open, OUT1.8V.
4.7uF input/10uF output, with local sensor bypass. Static accuracy/line/load
budget at <=200mA is approximately 1.768-1.832V, inside sensor limits.
This is not a startup/overshoot guarantee. At ~81mA and 3.3V input the LDO
dissipation is about 0.12W; junction rise depends on actual board/environment.

U9 TCA9536DGKR: P0=input-power enable, P1=boost enable, P2=FAULTn,
P3 unconnected input. Address0x41, supply3.3V, GND and bypass checked.
1kohm pulldowns keep enables below ~0.102V including internal pull-up/leakage.
Firmware writes OFF before output direction, stages power then boost, checks
faults and commands OFF on reinitialization. I2C loss can retain the last state.

U10 TPS2553DBVR-1: active-HIGH EN, IN3.3V, OUTfan VIN, FAULTn pulled up,
37.4kohm1% ILIM. Required -1 suffix latches off faults. Estimated limit spans
0.630-0.771A. Fan output current is not the input current through Qwiic.

U11 TPS61023DRLR: VIN/FAN_VIN, EN, GND, SW, FB and VOUT matched to
SOT563 pin drawing. 73.2kohm/10kohm0.1% feedback: nominal4.95V; PWM
static corner ~4.803-5.099V with TCR/leakage. PFM maximum reference is not
specified; that calculation cannot guarantee 4.75-5.25V at no/light load.
Scope full load range, startup, turn-off and load steps. OVP5.5-6V is not a
5.25V clamp. True output disconnect provides OFF isolation; bleeder discharges
capacitors. Short input cable plus measured transient behavior is required.

L1 XFL4020-102MEC: 1uH +/-20%, 4.5A saturation at 10% inductance drop,
max DCR11.9mohm; correct short-terminal pin2 to SW. D1 PMEG2010ER,115:
20V/1A Schottky, cathode1 on output, anode2 GND. It reduces negative fan
transients; forward voltage depends on current. Confirm actual turn-off waveform
does not cross the converter -0.3V VOUT limit. No arbitrary fan surge rating assumed.

PASSIVES, CONNECTORS AND GEOMETRY
All 25 BOM lines checked for exact MPN, package, value and relevant ratings.
Murata 100nF parts are 16V X7R; 10uF parts 16V X5R; 4.7uF parts are 16V X5R; 22uF parts
10V X5R. No ceramic operated above its rated voltage. Check capacitance at
DC bias, not just nominal labeling. Vishay CRCW0402 are 1%, 100ppm/K,
0.063W; TNPW0402 feedback parts are 0.1%, 25ppm/K. Worst enable-pulldown
power ~12.1mW; output bleeder <3.7mW even at6V. No resistor overloaded.

J1/J2 SM04B-SRSS-TB: pins1GND,2V3V3,3SDA,4SCL and grounded mounting
lands checked against JST SH and Qwiic convention. Single power source only.
JST 1A rating requires 28AWG wire. Main/translated pullups give ~3.20kohm;
one additional host4.7k gives ~1.90kohm and <1.83mA nominal sink demand.
Start at100kHz and measure both segments; chain capacitance/host pullups vary.

J3 is two bare plated holes, square1RED5V+, round2BLACKGND, 2.54mm pitch.
Four1.8mm NPTH holes retain0.9mm additional copper clearance for M1.6 heads
<=3mm. No solderable component lands contain via holes. 125um stencil
rectangular aperture area ratio >=0.773; assembler must approve actual paste
release/rounding and hidden joint coverage. Both sides require assembly;
gas sensor side is last reflow. SGP41 uses no-clean Type3 paste, 245C peak
up to30s, no manual/vapor reflow or board washing. Keep all sensor ports open.

EVIDENCE AND OPEN PHYSICAL TESTS
Strict native ERC/DRC: zero findings, zero unrouted, zero parity mismatch,
zero ignored categories. Independent export audit400 checks; separate pin/spec
audit409 checks. These overlap and should not be added as independent proofs.
MCP regression108 passed; sensor host9 cases +3CRC vectors; fan host13 cases.
Final board:66 footprints,53 purchased parts,25 BOM lines,584 segments,52vias,
four copper pours plus178 via-only keepouts. Dimensions40x14x1mm.
STEP geometry valid; STL assembly finite, consistently wound, separate solids.

Before calling the board proven: verify total Qwiic current and cable drop,
all sensor rails/ripple, boost PFM/transients, actual fan100-start test and stall
behavior, controlled overload/latch recovery, sensor identities/self-test/data,
local temperature and gas/airflow coupling in the enclosure. Approx0.939A
fault-plus-sensor estimate uses some typical currents; it is not a guaranteed
<1A maximum. Revise power delivery if measured limits fail. This board has
no calibrated gas classifier; gas discrimination requires later data/training.

PRIMARY REFERENCES
Each purchased part's primary datasheet is linked in purchasing-bom.csv.
The downloaded source manifest includes hashes and records download failures;
LTC4316/JST/Nexperia documents were also inspected through web access.
Murata model snapshots are retained with the review evidence. Dimensions and
pinouts were compared with actual native pad geometry, including flipped parts.
'''
links=[('Bosch BME688','https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme688-ds000.pdf'),('Bosch BME690','https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme690-ds001.pdf'),('Sensirion SGP41','https://admin.sensirion.com/media/documents/5FE8673C/61E96F50/Sensirion_Gas_Sensors_Datasheet_SGP41.pdf'),('ScioSense ENS160','https://www.sciosense.com/wp-content/uploads/2023/12/ENS160-Datasheet.pdf'),('Analog Devices LTC4316','https://www.analog.com/media/en/technical-documentation/data-sheets/4316fa.pdf'),('Diodes AP2112','https://www.diodes.com/datasheet/download/AP2112.pdf'),('TI TCA9536','https://www.ti.com/lit/ds/symlink/tca9536.pdf'),('TI TPS2553','https://www.ti.com/lit/ds/symlink/tps2553.pdf'),('TI TPS61023','https://www.ti.com/lit/ds/symlink/tps61023.pdf'),('Coilcraft XFL4020','https://www.coilcraft.com/getmedia/50632d43-da1b-4cdb-8ab4-3029cab51df3/xfl4020.pdf'),('Nexperia PMEG2010ER','https://assets.nexperia.com/documents/data-sheet/PMEG2010ER.pdf'),('JST SH','https://www.jst-mfg.com/product/pdf/eng/eSH.pdf'),('Vishay CRCW','https://www.vishay.com/docs/20035/dcrcwe3.pdf'),('Vishay TNPW','https://www.vishay.com/docs/28758/tnpw_e3.pdf'),('Murata SimSurfing','https://ds.murata.com/simsurfing/mlcc.html'),('Murata model catalog','https://www.murata.com/-/media/webrenewal/tool/library/common-pdf/dynamic-model/component-list-d-mlcc-2608.ashx?la=en')]
(root/'DEEP-REVIEW.txt').write_text(review+'\n'+'\n'.join(n+'\n'+u for n,u in links)+'\n')
# Keep the vendor-formatted convenience BOM synchronized with purchasing BOM.
bom=list(csv.DictReader((root/'fabrication/purchasing-bom.csv').open(encoding='utf-8-sig')))
with (root/'fabrication/seeed-bom.csv').open('w',newline='',encoding='utf-8-sig') as f:
 w=csv.writer(f);w.writerow(['Designator','Manufacturer Part Number','Quantity']);w.writerows([(r['References'],r['MPN'],r['Quantity']) for r in bom])
print('Rev C README, manufacturing instructions, deep review and vendor BOM updated.')
