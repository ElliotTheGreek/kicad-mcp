# Gas Array Rev C

40 × 14 mm, four-layer sensor board with three collinear BME688s, SGP41, ENS160, BME690, Qwiic in/out, four M1.6 mounting holes and an I²C-controlled 5 V / 0.2 A fan output. Rev A remains separately preserved in `../gas-array`.

**Ready for CAD inspection and prototype quotation. Physical operation is not yet proven.** KiCad 10.0.8 ERC/DRC and schematic parity pass with zero reported violations or unrouted connections. The independent export audit passes 400 checks; the MCP suite passes 108 tests. Host simulations cover 13 fan-driver cases and nine sensor diagnostic cases plus three CRC vectors. No prototype, fan or ESP32 was physically tested.

**Rev C supersedes the previously emailed Rev B ZIPs. Do not order Rev B.** Read `DEEP-REVIEW.txt` for the findings, corrections, manufacturer references and remaining prototype tests. The new independent pin/specification audit passes 409 checks covering all 185 logical pins (187 physical electrical pads). These checks overlap the export audit and are not physical proof.

Start with `MANUFACTURING.txt` (also supplied as a PDF). It gives order specifications, assembly handling, wire polarity, power requirements and the pending prototype acceptance procedure. `SHOP-COMPARISON.md` compares low-volume suppliers using current published information. `reports/validation-summary.json` records the evidence and scope.

Open `hardware/gas-array.kicad_pro` in KiCad 10 with the standard libraries installed. Custom symbols, footprints and models are included in `hardware/`. Inspect `reports/schematic.pdf`, the assembly PDFs and actual KiCad renders in `reports/top.png` and `bottom.png`.

## Wiring and fan operation

J1 and J2 are parallel Qwiic: **1 GND, 2 3.3 V, 3 SDA, 4 SCL**. Use one source; never put 5 V on Qwiic. Provide a regulated 3.3 V supply with **1 A available to this board**, plus separate allowance for the ESP32 and any other loads. A generic ESP32 board's 3.3 V pin is not necessarily sufficient. Use a short **28 AWG, current-rated cable**; JST specifies its 1 A rating with 28 AWG wire, for the total chain. Target 3.0–3.465 V at the board under load and scope for ringing. Avoid additional downstream loads until the power budget is measured.

J3 square pad 1, marked **5V+**, takes the fan's red wire. Round pad 2, marked **GND**, takes black. These are bare 0.8 mm plated solder holes, not a fitted header. The fan output is ON/OFF only; no tachometer or PWM. Disconnect power before attaching wires. Do not back-feed J3.

U9 TCA9536 at `0x41` drives separate input-power and boost enables. U10 TPS2553DBVR-1 provides input current limiting and latch-off; U11 TPS61023 boosts to approximately 5 V and disconnects its output when disabled. 1 kΩ pulldowns hold both enables OFF at power-up despite the expander's internal pull-ups. The fan driver writes the OFF latch before changing port directions. Communication loss retains the last hardware state; there is no watchdog. `Fan(i2c)` commands OFF even after an ESP32-only reset.

The 37.4 kΩ / 1% limit resistor gives an estimated 0.630–0.771 A input limit. A 5 V / 0.2 A load draws about 357 mA from 3.3 V assuming 85% conversion efficiency, before sensor and control loads. Efficiency and current estimates are not measurements. The unknown fan startup/locked-rotor current must be measured; nameplate current does not guarantee startup within the limiter. R15 discharges output capacitance after OFF; voltage does not vanish instantaneously.

```python
from fan import Fan
fan = Fan(i2c)  # i2c is a configured 100 kHz MicroPython machine.I2C
import bringup
bringup.run(i2c)
fan.on()
fan.poll()      # call regularly while operating
fan.off()
```

## Sensors and addresses

| Ref | Device | Host 7-bit address | Center mm |
| --- | --- | --- | --- |
| U1 | BME688 | 0x76 | 12, 4 |
| U2 | BME688 | 0x77 | 20, 4 |
| U3 | BME688 | 0x36 | 28, 4 |
| U4 | SGP41 | 0x59 | 12, 10 |
| U5 | ENS160 | 0x52 | 20, 10 |
| U6 | BME690 | 0x37 | 28, 10 |
| U9 | Fan controller | 0x41 | bottom |

BME688 only has two native addresses. LTC4316 translates U3 and U6 from native 0x76/0x77 using XOR 0x40. The 100 kΩ / 39.2 kΩ, 1% divider stays within the selection window with resistor tolerance, temperature coefficient and translator input leakage included. All six sensors therefore have distinct host addresses without selecting a multiplexer channel. Two identical boards would still conflict and need separate buses or another addressing arrangement.

Bosch and ENS160 VDD use regulated 1.8 V; digital I/O is 3.3 V. SGP41 uses 3.3 V with its 4.7 Ω / 4.7 µF logic-supply filter. Start I²C at 100 kHz. Normally bridged JP1 enables the main 4.7 kΩ pull-ups; the translated side has 10 kΩ. Cut JP1 only if the complete host/chain has adequate pull-ups. Check low voltage and rise times on both sides of the translator.

Sensor-only estimates are 48 mA for a standard scan, 86 mA continuous heating and 162 mA simultaneous transient; some source figures are typical, not maximum. The 1.8 V rail must remain 1.71–1.98 V through fan starts and heater transitions, with Bosch VDD ripple no greater than 50 mV peak-to-peak. Scope both supplies at the sensors. The six MOX responses are cross-sensitive; gas identification needs calibration/training. ENS160 eCO2 is not direct CO2. The boost, heaters and fan airflow can bias temperature/humidity and gas baselines. Honor SGP41 conditioning/cadence and ENS160 warm-up flags; validate the enclosed system with an external ambient reference. Intended initial environment: indoor, non-condensing, **0–50 °C local sensor temperature**. Self-heating can require a lower ambient limit; verify in the final enclosure.

## Manufacturing and 3D files

The board has 66 footprints, 53 purchased parts on 25 BOM lines, 584 track segments, 52 vias and four ground/power pours plus 178 via-only keepout areas over component SMT lands. Layer order is F.Cu / In1.Cu / In2.Cu / B.Cu; In1 is primarily 3.3 V and In2 is primarily GND under the bottom converter. Four mounting holes are 1.8 mm NPTH. Use M1.6 screw heads at most 3.0 mm. Both sides carry components; sensors must be protected from assembly contamination.

`fabrication/gas-array.step` and `fabrication/gas-array-assembly.stl` represent the populated board, approximately **40 × 14 × 6.14 mm** before tolerances, cables, fan, screws and enclosure clearances. STEP is preferred for CAD. The STL contains separate touching/overlapping solids and is not one watertight printable part. ENS160 and L1 use simplified dimensional envelopes; SGP4x is a manufacturer model and remaining models are KiCad library models. Final enclosure design must use component tolerances.

Bottom test pads: TP1 3.3 V at (23,12.6), TP2 GND (25.2,12.6), TP3 1.8 V (27.4,12.6), TP4 ENS interrupt (30,13), TP5 translator READY (31.8,2.3), TP6 SDA (34.2,3.8), TP7 SCL (33.7,12.7), all mm. TP7 intentionally includes a via in the bare test pad; no filled-via assembly process is needed there.

## Evidence and reproduction

From the repository root, set `GAS_ARRAY_DIR=designs/gas-array-fan` and `GAS_ARRAY_FAN=1`, then run `gas-array-export.mjs`, `gas-array-native-exports.mjs`, `gas-array-audit.py`, `gas-array-bom.py`, `gas-array-firmware-test.py`, `gas-array-fan-firmware-test.py` and `gas-array-fan-model-check.py`, `gas-array-deep-review-native.py` (with `GAS_REVIEW_OUT` set to `reports/deep-review/final` under this design), and `gas-array-deep-audit.py` from `scripts/`. Construction/routing scripts replace or modify CAD; do not replay them over the delivered board. Final saved CAD is the fabrication authority.

The fan work extended MCP board inspection to return track/via geometry and placement editing to preserve wiring while updating values. It also fixed KiCad 10 via-width inspection and invalidates stale zone fills before geometry edits so a new via cannot acquire a stale pour's net. Regression tests exercise those cases. The deeper review also added a saved-zone refill action and made Gerber exports check/refill pours. All DRC categories, including the normally ignored categories, are enabled; there are no ignored checks or individual exclusions.

Primary electrical/assembly references are linked per component in `fabrication/purchasing-bom.csv`, including [TPS61023](https://www.ti.com/lit/ds/symlink/tps61023.pdf), [TPS2553](https://www.ti.com/lit/ds/symlink/tps2553.pdf), [TCA9536](https://www.ti.com/lit/ds/symlink/tca9536.pdf), [Coilcraft XFL4020](https://www.coilcraft.com/getmedia/50632d43-da1b-4cdb-8ab4-3029cab51df3/xfl4020.pdf), [LTC4316](https://www.analog.com/media/en/technical-documentation/data-sheets/4316fa.pdf), [BME688](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme688-ds000.pdf), [BME690](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme690-ds001.pdf), [SGP41](https://admin.sensirion.com/media/documents/5FE8673C/61E96F50/Sensirion_Gas_Sensors_Datasheet_SGP41.pdf) and [ENS160](https://www.sciosense.com/wp-content/uploads/2023/12/ENS160-Datasheet.pdf).

Rev C changes: no drilled vias in component solder lands; C9/C10 upgraded to 4.7 µF 0603; C9/C10/C14 use current Murata GRM188R61C475KE11D; C20/C21 upgraded to 22 µF 0805; lower-impedance address divider; local converter ground stitching; corrected local-symbol footprint filters; saved copper fills and refreshed fabrication/3D files. The static PWM feedback calculation is not a PFM/no-load voltage guarantee. Prototype acceptance must cover the entire load range and switching transients.

The shared Sensirion SGP4x model is oriented with its gas opening upward. It carries cosmetic SGP40 lettering; the specified device is SGP41-D-R4, with the same package envelope.
