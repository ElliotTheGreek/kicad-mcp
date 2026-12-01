# QA report — 2026-11-30

The local workflow has completed the user's Gas Array Rev A design. Current regression: **108 passed, 0 failed, 0 skipped across 11 test files** (`.qa/gas-array-test-results.json`). The build, TypeScript checks, Python compilation, and Git whitespace checks passed. The earlier full npm audit reported **0 vulnerabilities**. This report describes software/tooling and CAD validation; no physical PCB has been fabricated or measured.

## Gas Array Rev A design validation

The [inspection project](designs/gas-array/README.md) has 46 physical footprints, 34 purchased parts, 372 track segments, 34 vias, four filled pours, and six unique sensor addresses on a 40 × 14 mm, 1.0 mm four-layer board. KiCad 10.0.8 reports zero ERC/DRC violations, unconnected items, or schematic-parity issues. The independent audit passes 226 checks covering manufacturer pin assignments, complete schematic-to-PCB net membership, address selection, power estimates, geometry, drilled holes, placement, and BOM membership. No individual rule violations were excluded to obtain a pass; default ignored categories remain visible in the reports.

The final schematic, PCB, and 3D assembly were inspected in native KiCad, and the live MCP read the actual design. The project includes Gerbers, separate PTH/NPTH drills, purchasing BOM, assembly placement/drawings, STEP, renders, and a documented prototype bring-up procedure. The MicroPython identity diagnostic passes three CRC reference vectors and nine host protocol/failure scenarios; it has not run on hardware.

The design exposed and added six saved-board capabilities: rule configuration, layout updates, vias, filled copper zones, UUID-based deletion, and 3D model assignment. Further fixes cover zero-pin mechanical symbols, power flags, BOM exclusions, project setting preservation, and label-stub geometry across all rotations/mirrors. The IPC timeout test now explicitly releases a late response while the next request is pending, avoiding dependence on subprocess startup timing. Current evidence is in `designs/gas-array/reports/validation-summary.json` and the linked reports.

## Environment and scope

- KiCad 10.0.8 installed per user at `C:/Users/Arcade/AppData/Local/Programs/KiCad/10.0` with symbol, footprint, and 3D libraries.
- Installer Authenticode signature verified as KiCad Services Corporation. Installer SHA-256: `5652b9ed52fca4aa63ec2ec61c8bfd4fab4f6a2fbfdb441def2972b0e9b2dfc7`.
- Native FreeRouting CLI 2.6.0 installed at `C:/Users/Arcade/AppData/Local/kicad-mcp/tools/freerouting-cli.exe`; no Java or cloud account needed. Download archive SHA-256: `2a93b1521468a2c8f27dadd2ac891b831448968e1ab8d5d3cf390d73b7fec263`.
- Node.js 22.20.0; bridge virtual environment uses kicad-python 0.9.2. File operations use KiCad's bundled Python/pcbnew.
- 59 registered tools: 56 local actions and 3 optional Nexar search actions. Local actions were exercised across automated and live checks. The credential-backed actions were checked for clear unconfigured errors; external service behavior was not tested.
- No accounts, API credentials, cloud autorouter, or CAD-provider login were used. Global host MCP settings were not changed; the real server was connected through stdio using the official MCP SDK.

Release sources used during installation: [KiCad Windows download](https://www.kicad.org/download/windows/), [official winget package manifest](https://github.com/microsoft/winget-pkgs/blob/master/manifests/k/KiCad/KiCad/10.0.8/KiCad.KiCad.installer.yaml), and [FreeRouting 2.6.0 release](https://github.com/freerouting/freerouting/releases/tag/v2.6.0).

## Coverage

| Area | Evidence |
| --- | --- |
| Stdio MCP | Real SDK handshake; 59 tools, 8 resources, 5 prompts; schemas, tool errors, clean shutdown |
| IPC bridge | Concurrent/out-of-order responses, late responses, process crash, malformed JSON, missing interpreter, timeout, cancellation of pending work |
| Circuit graph | Alphanumeric pins, transitive nets, aliases, duplicate references/pins, invalid pin rejection, atomic rejection of named-net shorts |
| Library geometry | All 32 component shortcuts resolved; all quarter-turn/mirror combinations checked against KiCad-exported asymmetric pin connectivity |
| Multi-unit ICs | LM358 and LM324: every physical pin and unit exported correctly, including rotated and mirrored instances; ambiguous pin names rejected |
| Templates | All 10 built-in templates exported through KiCad; pattern and natural-language entry points exercised; invalid electrical parameters rejected |
| Custom symbols/libraries | Project-local library registration, custom alphanumeric pins, local symbol/footprint/model installation, overwrite protection, backup, nickname resolution after clearing in-memory paths |
| PCB generation | Real footprint loading, net/pad assignments, schematic UUID linkage, front/back placement, 2/4-layer setup, refusal to remove layers |
| Electrical checks | Real ERC/DRC; initial unrouted errors; deliberate copper short detection; malformed/missing data never considered clean; schematic parity |
| Report freshness | Board timestamp plus board/schematic/project/rule fingerprints; missing and stale reports are distinguished from clean results |
| Local routing | Real DSN export, native router execution, SES import, post-import DRC; cancellation, timeout, crash, bad/missing output, import failure, preservation of a board changed during routing |
| Fabrication/mechanical | Gerber copper layers, drill files, BOM, STEP assembly export, visually inspected KiCad top/bottom 3D renders |

## Complete board fixtures

The two-resistor fixture has two deliberately unrouted connections before routing. After import it has zero DRC violations, including zero unconnected items and zero schematic-parity issues. A separate copy with an intentionally shorting track fails DRC as expected.

The larger fixture has **9 components, 4 copper layers, 7 nets, and 19 initially unrouted connections**. It uses both units and the power unit of an LM358, a custom supply connector, SMT and through-hole footprints, a capacitor on the back side, and several rotations. It finishes with **zero ERC violations, zero DRC violations, and zero schematic-parity issues**. Gerbers, drill files, BOM, STEP assembly, and top/bottom 3D renders were generated successfully. This is an integration fixture, not a characterized production analog design.

The live stdio run exercised 18 tool names: connect/disconnect/status, board/components/nets, place/rotate, all three automatic placement strategies, alignment, supported natural-language adjustments, board setup, save, DSN export, local routing/status, SES import, and DRC. Side/orientation readback was verified. The dedicated fixture was restored and passed DRC/parity after testing. The schematic and PCB also opened successfully in KiCad's native editors. Subsequent 3D inspection used CLI renders and did not take control of the user's screen.

## Fixes established by testing

The original local stubs now perform real work. Additional corrections include real library pins/graphics, corrected regulator/TVS template pin names and LM317/level-shifter connectivity, valid installed library shortcuts, correct mirrored pin transforms, multi-unit symbol handling, correct library/project registration, real PCB construction, safe subprocess invocation, correct kicad-python API calls, proper request correlation, and counting all DRC categories. A KiCad/SWIG drawing-removal ownership crash was reproduced and fixed.

The custom-symbol ERC regression fixture originally labeled otherwise isolated pins. ERC correctly warned about those labels; the test was corrected to connect two actual components rather than suppressing the checker.

## Reproduction and evidence

- `npm test -- --maxWorkers=2 --reporter=default --reporter=json --outputFile=.qa/test-results.json`
- `npm run lint`
- `python -m py_compile python/kicad_bridge.py python/pcb_file.py`
- `npm audit --json`
- `npm run qa:mixed` creates a fresh fixture directory.
- `npm run qa:live` only permits the dedicated `.qa/smoke/qa.kicad_pcb` fixture in the live editor.

Local evidence retained under ignored `.qa/`: `test-results.json`, `live-stdio-results.json`, the mixed fixture's `qa-result.json`, schematics, XML netlists, board files, reports, fabrication files, `mixed-v3/mixed.step`, `mixed-v3/top.png`, and `mixed-v3/bottom.png`. Test artifacts and installers are excluded from Git.

## Scope for the real design

Gas Array Rev A has completed requirements and datasheet review, power and interface calculations, manufacturing constraints, placement/routing review, and ERC/DRC/parity checks. Prototype measurements remain: assembly quality, supply droop, I2C electrical margins, sensor communication/measurements, heater operation, thermal coupling, and gas response. Automatic placement and autorouting do not certify signal integrity, thermal performance, EMC, or component ratings. The MCP has no physical test equipment or built-in SPICE workflow.

Natural-language generation is limited to documented templates; more ambitious circuits use the explicit circuit-building tools. PCB setup currently provides rectangular outlines. File and live editing should use one writer at a time. Windows is the verified platform; other operating systems were not exercised.



## Gas Array Rev B fan extension � 2026-11-30

The separate `designs/gas-array-fan` release adds a TCA9536-controlled TPS2553-1/TPS61023 protected 5V/200mA output. Final KiCad 10.0.8 ERC/DRC/parity: zero violations and zero unrouted items. Independent pin/export/manufacturing audit: 394 checks. Full regression: 108 passed, zero failed/skipped; TypeScript lint passed. Fan host protocol: 13 cases. Sensor diagnostic: nine cases and three CRC vectors. Fresh ZIP extraction passes native ERC/DRC and source hashes. No hardware was tested. See `MANUFACTURING.txt` for the pending fan-startup, supply/cable, thermal and sensor acceptance work.

MCP changes exercised by real KiCad integration: inspect_pcb exposes track/via geometry, update_pcb_layout supports value-only edits, KiCad 10 via-width inspection uses a layer argument, and geometry mutations invalidate stale zone fills before connectivity rebuild to avoid assigning a new via to a stale pour net. Regression includes adding an opposite-net via inside an existing filled zone.


## Gas Array Rev C deep review - 2026-11-30

Rev C supersedes Rev B. Strict native ERC/DRC/parity: zero findings, all categories enabled. Independent export audit: 400 checks. Separate pin/specification audit: 409 checks, covering 185 logical pins and 187 physical electrical pads; checks overlap and are not physical proof. See designs/gas-array-fan/DEEP-REVIEW.txt for corrections and required prototype measurements.

Added fill_pcb_zones, bringing MCP to 60 tools (57 local, 3 credential-dependent). Saved fills and --check-zones Gerber export are covered by native regression. Full suite: 108 passed, no failures/skips, .qa/gas-array-deep-review-tests.json. Earlier tool counts and Rev B results above are historical.
