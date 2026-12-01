# Gas Array Rev A

Six gas sensors on a **40 × 14 mm, four-layer board** with two parallel Qwiic sockets and four M1.6 mounting holes. The three BME688s form a straight row. This revision is ready for CAD inspection and prototype fabrication; electrical operation and gas performance still require an assembled-board test.

Open `hardware/gas-array.kicad_pro` in KiCad 10. The schematic, PCB, project-local symbols, custom footprints, and sensor models are included. Install KiCad's standard symbol, footprint, and 3D libraries for the remaining parts. `reports/top.png` and `reports/bottom.png` are actual KiCad renders. `concept/gas-array-concept.png` is illustrative concept art, not the fabrication definition.

## Sensor addresses and connections

| Reference | Sensor | Host I2C address | Native address | PCB center, mm |
| --- | --- | --- | --- | --- |
| U1 | BME688 | `0x76` | `0x76` | 12, 4 |
| U2 | BME688 | `0x77` | `0x77` | 20, 4 |
| U3 | BME688 | `0x36` | `0x76` | 28, 4 |
| U4 | SGP41 | `0x59` | `0x59` | 12, 10 |
| U5 | ENS160 | `0x52` | `0x52` | 20, 10 |
| U6 | BME690 | `0x37` | `0x77` | 28, 10 |

All addresses are **7-bit**. BME688 supports only two native I2C addresses. U7, an LTC4316, translates the downstream addresses of U3 and U6 with XOR mask `0x40`, giving each sensor a unique host address without channel-selection commands. XORL is grounded; XORH uses 1.00 MΩ above and 392 kΩ below, both 1%. The divider remains inside the manufacturer's selection window at both resistor tolerance extremes. See the [LTC4316 address translation tables](https://www.analog.com/media/en/technical-documentation/data-sheets/4316fa.pdf).

BME690 was selected as the additional compact MOX sensor. It provides a newer Bosch response channel with the same small package; its response chemistry is related to BME688, so it should not be treated as an independent selective gas analyzer. [Bosch BME690](https://www.bosch-sensortec.com/products/environmental-sensors/gas-sensors/bme690/).

Either JST socket may connect to the host; the other continues the bus. Both use **pin 1 GND, pin 2 3.3 V, pin 3 SDA, pin 4 SCL**. Use a Qwiic cable and a 3.3 V host. These sockets have no power-direction switching, reverse-polarity protection, or separate 5 V input. Use one power source on the chain. Other devices can share the chain if their addresses and pull-ups are compatible. A second identical Gas Array A would repeat these addresses and needs a separate host bus or an additional addressing arrangement.

## Power and I2C setup

U8 regulates the incoming 3.3 V to 1.8 V for the four Bosch VDD pins and ENS160 VDD. Their digital I/O supplies remain at 3.3 V. SGP41 uses 3.3 V, with the specified 4.7 Ω / 1 µF filter on its logic supply and a separate heater bypass capacitor. Each Bosch supply has its own bypass capacitor. ENS160 has local 10 µF on VDD and 100 nF on VDDIO.

Provide at least **200 mA of available 3.3 V supply capacity for this board**, in addition to the ESP32 and other chained loads. The estimated standard-scan operating current is about 48 mA; continuous Bosch heating can raise the estimate to about 86 mA. A simultaneous transient estimate is about 162 mA. These are design calculations, not measurements or guaranteed worst-case limits: the ENS160 datasheet's 79 mA startup figure is typical, not a specified maximum. Measure rail droop with the intended host and cable before enabling all heaters. The 1.8 V rail must remain between 1.71 and 1.98 V, including transients. Sources: [ENS160](https://www.sciosense.com/wp-content/uploads/2023/12/ENS160-Datasheet.pdf), [BME688](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme688-ds000.pdf), [SGP41](https://admin.sensirion.com/media/documents/5FE8673C/61E96F50/Sensirion_Gas_Sensors_Datasheet_SGP41.pdf), [AP2112](https://www.diodes.com/datasheet/download/AP2112.pdf).

Start at **100 kHz**. JP1 is a normally bridged copper solder jumper that enables the two 4.7 kΩ main-bus pull-ups. The translated side has fixed 10 kΩ pull-ups. Their approximate combined resistance is 3.20 kΩ, or 1.90 kΩ with an additional pair of 4.7 kΩ host pull-ups. Cut JP1 only when the complete host/chain supplies adequate pull-ups; both lines are disconnected from the board's 4.7 kΩ supply by that one cut. Rebridge with solder to restore them. Verify the resulting low voltage and rise times on both sides of U7. The simple RC estimate gives about 369 pF for a 1 µs rise at 100 kHz and 111 pF for a 300 ns rise at 400 kHz; actual translator behavior, cables, and pin capacitance still need measurement.

## Fabrication and assembly

`fabrication/pcb/` contains the nine required copper/mask/silkscreen/outline Gerbers, a Gerber job, **separate PTH and NPTH drill files**, and drill maps. Use `gas-array-rev-a-fabrication.zip` for the board shop. The larger review ZIP also contains the editable project, assembly information, renders, and reports.

| Item | Specification |
| --- | --- |
| Board outline | 40 × 14 mm at Edge.Cuts centerline |
| Board thickness | 1.0 mm nominal |
| Layer order | F.Cu, In1.Cu, In2.Cu, B.Cu |
| Copper | Nominal 35 µm per layer; FR-4 dielectric |
| Main inner pours | In1 GND; In2 3.3 V, with routed copper clearances |
| Minimum trace / clearance | 0.20 / 0.15 mm |
| Through vias | 0.60 mm land, 0.30 mm drill; 34 vias |
| Mounting holes | Four 1.80 mm NPTH, centers (3.6,1.7), (36.4,1.7), (3.6,12.3), (36.4,12.3) mm |
| Minimum copper to edge | 0.30 mm |
| Surface finish | ENIG preferred for the small LGA lands; finish is an order parameter |
| Assembly | Components on both sides; all six gas sensors on top |

The Gerber job's approximate bounding-box size may read 40.05 × 14.05 mm because it includes the 0.05 mm outline stroke. The finished board follows the 40 × 14 mm centerline. Exact dielectric prepreg/core distribution may follow the fabricator's 1.0 mm four-layer stack; this board has no controlled-impedance requirement.

Use **M1.6 screws with heads no larger than 3.0 mm** and suitable standoffs. Oversized washers are not allowed in the available clearance. The STEP assembly envelope is approximately 40 × 14 × 5.59 mm before cables, screws, tolerances, and enclosure clearance. Allow space for outward cable insertion, an open airflow path, and access to the bottom test pads. The ENS160 model is a simplified dimensional envelope; the SGP4x package model comes from Sensirion; other models are from KiCad. Use component drawings for final enclosure tolerances.

`fabrication/purchasing-bom.csv` specifies **17 BOM lines / 34 purchased parts**, with manufacturer part numbers and ratings. `assembly-positions.csv` lists only those purchased parts. H1–H4, TP1–TP7, and JP1 are fabricated board features and require no placed component. Coordinates are KiCad millimeters with positive X to the right and negative Y downward in the exported placement file; bottom X is not negated. The assembly PDFs show the top from above and the bottom from below. Confirm pick-and-place rotation conventions and pin-1 marks with the assembler. Distributor inventory and pricing are not reserved.

The custom ENS160 and SGP41 lands were checked against their manufacturer package drawings. Have the assembler inspect exposed-pad soldering and pin-1 orientation, especially ENS160's 3 × 3 land grid and SGP41's chamfered central pad. Use a qualified reflow assembly process; 0402 parts and these gas-sensor packages are unsuitable for casual hand assembly. For SGP41, Sensirion recommends a 125–150 µm stencil, no-clean paste, and a 245 °C reflow peak for up to 30 seconds. Assemble the sensor side in the final reflow pass. Do not wash or ultrasonically clean the populated gas sensors, cover their ports with conformal coating, or use vapor-phase/manual soldering for SGP41. The assembler must reconcile the common profile with every selected part's handling instructions. [SGP41 soldering instructions, sections 5.3–5.4](https://admin.sensirion.com/media/documents/5FE8673C/61E96F50/Sensirion_Gas_Sensors_Datasheet_SGP41.pdf).

## Prototype bring-up

1. Inspect polarity, solder bridges, hidden pads, connector orientation, and the four NPTH holes. With power disconnected, check for shorts between GND, 3.3 V, and 1.8 V. Allow bypass capacitors to charge when interpreting a resistance reading.
2. Power only this board from a current-limited 3.3 V supply with the host disconnected. An initial 25 mA limit is suitable for checking idle rails; do not interpret current-limit-induced brownout as a functional failure. Stop if current remains at the limit or a part heats unexpectedly. Measure TP1 against TP2 and TP3 against TP2 before raising the available current for heater tests.
3. Confirm nominal 3.3 V and 1.8 V rails. Raise the available limit to 200 mA for operation after inspection, and verify the supply remains in voltage regulation. TP5, RDY, should rise when U7 has initialized. It is diagnostic only; the firmware can also retry after a short startup delay.
4. Connect the powered-down ESP32 and board using one common 3.3 V source, SDA, SCL, and ground. Select I2C-capable pins appropriate to that ESP32 board and start at 100 kHz. Check both supply rails again after connection.
5. With MicroPython installed, copy `firmware/bringup.py` to the ESP32. Construct a `machine.I2C` instance using the chosen pins and call `bringup.run(i2c)`. Expected scan: `36 37 52 59 76 77` in hex. Bosch chip ID is `0x61`; U1/U2/U3 variant is `0x01`, U6 variant is `0x02`; ENS160 part ID is `0x0160`. The script also checks SGP41 serial-number CRCs and its two-pixel self-test, then requests heater-off. It reports failures explicitly. The script's CRC vectors and failure handling were tested on the host; it has not run on physical hardware.
6. Integrate the manufacturer measurement drivers with one independent Bosch instance per host address. Read calibration data separately for each device. First test one heater at a time, then all together while scoping 3.3 V and 1.8 V at the board. Verify 1.8 V never drops below 1.71 V, I2C edges meet timing, and the actual current stays within the supply/cable capability. Confirm read stability over at least 1,000 cycles per sensor, including repeated cold starts and reconnects.
7. Observe SGP41's 10-second conditioning period before continuous VOC/NOx measurements and use the prescribed cadence. Honor ENS160 validity/warm-up indicators. Record raw sensor outputs, heater settings, temperature, humidity, timestamps, and validity flags before applying classifiers. Check gas response and recovery using controlled, documented samples and clean-air baselines.

| Bottom test pad | Signal | PCB coordinate, mm |
| --- | --- | --- |
| TP1 | 3.3 V | 17, 7 |
| TP2 | GND | 19, 7 |
| TP3 | 1.8 V | 22, 9 |
| TP4 | ENS160 interrupt | 31, 9.5 |
| TP5 | LTC4316 READY | 31, 4 |
| TP6 | Main SDA | 17, 9 |
| TP7 | Main SCL | 19, 9 |

These MOX sensors produce cross-sensitive gas responses. Gas identity and concentration require suitable calibration/training and validation; ENS160 eCO2 is an equivalent estimate, not a direct CO2 measurement. Closely spaced heaters, the regulator, copper, airflow, and an enclosure will bias temperature and humidity readings. Compare each sensor with neighbors off/on, use an external ambient reference during characterization, and shield the SGP41 from strong light while preserving airflow. The first prototype is intended for indoor, non-condensing evaluation; U7's commercial grade and SGP41 limit the common nominal component temperature range to 0–55 °C.

## Verification and reproduction

KiCad 10.0.8 passes ERC and DRC with **zero reported errors, warnings, unconnected items, or schematic-parity issues**. The independent exported-net/PCB/manufacturing audit passes 226 checks. The MCP regression suite passes 108 tests, with no skipped tests on this machine. The native schematic editor, PCB editor, 3D viewer, and live MCP connection were exercised on this project. See `reports/validation-summary.json`, `independent-audit.json`, `final-erc.json`, `final-drc.json`, and `firmware-host-tests.json` for evidence and scope. KiCad's default ignored check categories are listed explicitly in its reports; no individual violations were excluded to obtain a pass.

To check existing CAD from the repository root:

```powershell
node scripts/gas-array-export.mjs
node scripts/gas-array-native-exports.mjs
python scripts/gas-array-audit.py
python scripts/gas-array-bom.py
python scripts/gas-array-firmware-test.py
```

Source construction is captured in `scripts/gas-array-library.mjs`, `gas-array-build.mjs`, `gas-array-route.mjs`, `gas-array-planes.mjs`, `gas-array-presentation.mjs`, `gas-array-labels.mjs`, and `gas-array-schematic-polish.mjs`. Rebuilding replaces the routed board, so use a separate checkout for that operation. The polish step changes schematic presentation while retaining symbol UUIDs; re-export and compare connectivity afterward. The shipped schematic was also saved by the native KiCad 10 editor.

The CAD and software evidence do not establish physical gas response, thermal accuracy, soldering quality, rail transients, or field reliability. Those are the acceptance tasks for the first assembled prototype.
