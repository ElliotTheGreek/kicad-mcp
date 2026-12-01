from pathlib import Path
root=Path(__file__).resolve().parents[1]/'designs/light-array'
p=root/'ASSEMBLY-AND-TEST.txt'
s=p.read_text()
s=s.replace('LIGHT ARRAY REV B','LIGHT ARRAY REV C').replace('Populate the80 components','Populate the84 components')
s=s.replace('All external LEDs: PCB pad1=cathode, pad2=anode.', 'D2 VLMU3100 uses manufacturer numbering: pad1=ANODE, pad2=CATHODE. All other external LEDs use PCB pad1=CATHODE, pad2=ANODE. Verify A/K labels in assembly-top.pdf and the part drawing; placement rotation alone does not establish polarity.')
s=s.replace('D11 PLCC2 pin1 is cathode.', 'D11 PLCC2 pin1 is cathode, but its physical chamfer identifies the ANODE side. D3 has a cathode dot. D1/D4/D5 require the top-view polarity orientation shown in their drawings.')
s=s.replace('AT25SF041B read-JEDEC-ID command0x9F should return1F8401. Use single-SPI mode, QE disabled, no protection bits.', 'U7 is SST25PF040C-40I/SN, an explicitly listed AS7265x-compatible flash. Read-JEDEC-ID command0x9F returns FOUR bytes: 62 06 13 00 (Microchip DS20005397E Table5-3). Use single-SPI mode0 or3, clear block protection using the specified status-register procedure, and verify status/readback; do not assume an unprotected power-up state.')
s=s.replace('AT25SF041B is the current B-revision part; the original reference design used older compatible SPI flash. The serial command compatibility is checked against its datasheet, but boot compatibility with this exact assembled combination still requires the physical acceptance test.', 'SST25PF040C is explicitly listed in AS7265x datasheet Figure56. This improves reference-design compatibility, but the assembled combination still requires the physical boot acceptance test.')
s=s.replace('BSS138 translation on both SCL/SDA.', 'PCA9306DCTR translation on both SCL/SDA. U12 must be the DCT8 package. VREF2 and EN join at I2C_BIAS, connected through R26=200k to3.3V, with C26=100pF to ground. R27=1.5k is a mandatory1.8V rail bleed/minimum load; it must not be omitted. C23/C24 are4.7uF nominal and must retain at least1uF effective capacitance at operating bias. C27 is local1uF at U4; C28 adds the LTR390 recommended4.7uF.')
s=s.replace('REXT=1.07k1%, IREF=0xFF gives about17.5mA', 'REXT=1.69k1%, IREF=0xFF gives about11.1mA')
s=s.replace('Continuous simultaneous operation of all emitters requires thermal verification; it is not the default acquisition mode.', 'Use one external emitter at a time and a provisional local ambient range of5-40C. The white LED is limited to20mA and70mW at25C and derates with temperature. A15% engineering current allowance plus resistor tolerance gives approximately12.9mA, but this is not a manufacturer-guaranteed worst-case limit at this operating current. Measure actual current/voltage/temperature on the first article. Continuous simultaneous operation requires separate thermal verification.')
s=s.replace('and ADC values.', 'and ADC values, estimated analog supply, equivalent photocurrent and a separate tia_near_rail flag.')
s=s.replace('so also check TP5 versus the supply rails.', 'so the driver flags amplifier headroom separately; also check TP5 versus the supply rails with an instrument.')
s=s.replace('within sensor limits1.71-1.98V', 'nominal target1.773-1.827V at room temperature and always within the AS7343 recommended1.7-1.98V range')
s=s.replace('Expect roughly17.5mA per DC channel; allow component tolerances and driver overhead.', 'Expect roughly11.1mA LED current per DC channel; measure the channel or subtract driver baseline rather than treating total supply current as LED current. Stop and investigate any channel exceeding13mA. Verify white-LED actual current, forward voltage, power and local temperature against its derating curves. Record365nm LED compliance/headroom at minimum4.75V input and temperature extremes of the intended5-40C prototype range.')
s=s.replace('Rev B reduces the central opening from 18 mm to 9 mm.', 'Rev C retains the Rev B9mm opening, reduced from the original18mm opening.')
s=s.replace('SOURCE DOCUMENTS\n', 'PROCUREMENT HOLD\nU5 LTR-390UV-01 is obsolete/discontinued. Schukat lists EOL02.07.2025, and DigiKey/Mouser list discontinued/obsolete status. Confirm genuine traceable stock before ordering assembly; the BOM allowance is not proof of availability. Do not substitute a different UV sensor without an electrical, firmware and footprint redesign.\n\nSOURCE DOCUMENTS\n')
s=s.replace('The actual ERC/DRC and net audit reports are included.', 'The actual ERC/DRC, independent pin/net audit, manufacturer-source review and fresh-release checks are included. Procurement is on HOLD for obsolete U5 until traceable stock is confirmed.')
s=s.replace('The software records dark plus eleven excitation captures', 'Sixteen simulated-transport tests also run with Python optimization enabled; identity and readback checks remain active. The software records dark plus eleven excitation captures')
s=s.replace('Start the host bus at100kHz.', 'Start the host bus at100kHz, with total bus capacitance targeted below200pF and equivalent external/board pullups no lower than2.2k. Verify actual rise times. Power the board and host together; this design is not qualified for hot insertion or a powered host driving an unpowered board.')
p.write_text(s)
(root/'REVISION-C.txt').write_text("""LIGHT ARRAY REV C - ELECTRICAL AND ASSEMBLY REVIEW
2026-11-30. Supersedes Rev B for prototype procurement and assembly.
84 populated parts;104 footprints. Wreath geometry22.6mm, central hole9mm, board45x45x1.2mm retained.

CORRECTIONS
- Replaced discrete BSS138 translation with PCA9306DCTR using TI's200k bias circuit and100pF bias capacitor.
- Added mandatory1.5k1% rail bleed to meet the AP2112 minimum-load condition and absorb translator bias injection.
- Increased regulator input/output capacitors to4.7uF; added local AS7343 1uF and LTR390 4.7uF.
- Selected explicitly AS7265x-listed SST25PF040C-40I/SN flash; documented four-byte JEDEC ID62 06 13 00 and protection/programming procedure.
- Reduced external LED nominal DC current from17.5mA to11.1mA with R8=1.69k1%. One emitter at a time; first-article thermal/current verification required.
- Corrected D2 symbol/PCB numbering to manufacturer1=A,2=K; retained electrical polarity. Rebuilt D2-D5 lands to manufacturer dimensions, rerouted the affected850nm segment and checked DRC/parity again.
- Added explicit A/K assembly annotations and the D11 anode-chamfer warning.
- Replaced obsolete1uF/4.7uF capacitor candidates with current-production TDK/Murata parts.
- Strengthened host shutdown/readback checks and added separate TIA saturation/headroom detection;16 simulated protocol tests pass with and without Python optimization.

RELEASE LIMITS
CAD and source review are complete for a FIRST PROTOTYPE. No physical hardware has been powered or measured.
PROCUREMENT HOLD: LTR-390UV-01 is obsolete/discontinued; obtain genuine traceable stock before ordering assembly.
Firmware boot, currents, all sensor responses, amplifier stability, thermal behavior, optical overlap, calibration and enclosure fit require the recorded physical acceptance procedure.
See fabrication/Deep-review.pdf, Verification-summary.pdf and Assembly-and-test-guide.pdf.
""")
p=root/'PROCUREMENT-SOURCES.txt'
p.write_text("""REV C PROCUREMENT UPDATE -2026-11-30
U5 LTR-390UV-01: PROCUREMENT HOLD, obsolete/discontinued; no verified allocatable stock.
https://shop.schukat.com/de/en/EUR/Lite-On/LTR-390UV-01/p/47009
https://www.digikey.com/en/products/detail/lite-on-inc/LTR-390UV-01/7322497
U7 SST25PF040C-40I/SN replaces AT25SF041B; use the current BOM.
https://www.digikey.com/en/products/detail/microchip-technology/SST25PF040C-40I-SN/5844622
1uF: TDK C1608X7R1C105K080AC, current-production16VX7R0603.
https://product.tdk.com/en/search/capacitor/ceramic/mlcc/info?part_no=C1608X7R1C105K080AC
4.7uF: Murata GRM185R61C475KE11D, current16VX5R0603.
https://search.murata.co.jp/Ceramy/image/img/A01X/G101/ENG/GRM185R61C475KE11-01A.pdf
R8=1.69k1%; U12=PCA9306DCTR. Use Rev C BOM84parts/45MPNlines.
The following earlier price research is historical; exact replacements/quantities are in the current BOM. Obtain a current quote.

"""+p.read_text())
print('Updated Rev C guide, revision and procurement notes')

