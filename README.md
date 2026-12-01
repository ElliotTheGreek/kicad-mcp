# KiCad MCP Server

Local PCB design tools for KiCad 10: circuit construction, schematic export, real netlist-to-PCB generation, live editor control, local autorouting, ERC/DRC, and fabrication exports. The tested workflow requires no external accounts.

## Setup

Tested on Windows with KiCad 10.0.8, Node.js 22.20.0, kicad-python 0.9.2, and native FreeRouting CLI 2.6.0. KiCad's bundled Python handles file operations; a separate virtual environment runs the IPC client.

```powershell
npm ci
python -m venv python/.venv
python/.venv/Scripts/python.exe -m pip install -r python/requirements.txt
npm run build
```

Install KiCad with its symbols, footprints, and 3D models. Put the native FreeRouting executable at `%LOCALAPPDATA%/kicad-mcp/tools/freerouting-cli.exe`, or set `FREEROUTING_PATH`. This machine already has these dependencies installed.

For live control, enable KiCad's IPC API in Preferences > Common > API, then open the intended PCB in the editor. File operations and CLI checks work without an open editor. See `.env.example` for optional path overrides. The KiCad application path is its `bin` directory.

## MCP connection

Run `node` directly rather than an npm command so stdout contains only MCP protocol messages. For this checkout, a stdio client can use:

```json
{
  "mcpServers": {
    "kicad": {
      "command": "node",
      "args": ["C:/Users/Arcade/kicad-mcp-server/dist/index.js"]
    }
  }
}
```

This is a client configuration example, not a claim that a host's global MCP configuration was changed. The QA suite connects to this server through the official MCP SDK and real stdio transport. Server logs go to stderr.

## Design workflow

1. Start a `circuit_start_session`, add installed library parts or define custom symbols, and connect actual numbered pins with `circuit_connect` / `circuit_create_net`.
2. Place symbols and call `circuit_generate_schematic`. Generated custom symbols receive a project-local library and table; an absent project file is created without replacing existing project settings. Multi-unit ICs are emitted as all their units under one component reference. Use pin numbers when a name is ambiguous between units.
3. Run `run_erc` and `export_netlist`. Check the exported pin-to-net assignments against the intended circuit. Pattern generation provides ten limited topologies, not arbitrary circuit synthesis.
4. Assign installed, library-qualified footprints and call `build_pcb` with dimensions, copper layer count, and placements. Missing pads or footprints are errors. Existing board files require explicit `overwrite: true`.
5. Use the live placement tools after `connect_to_kicad`, or work with saved boards. `open_project` selects a saved project and disconnects the live bridge. Avoid editing the same board concurrently through a live editor and file operations.
6. Call `auto_route_board`; poll `get_routing_status`. Saved-file routing normally imports its result and runs DRC. Live routing returns a session file to import explicitly with `import_ses`. A board edited during routing is not overwritten. Cancellation is available during routing, before import begins.
7. Run `run_drc`. It refills zones in memory and checks schematic parity when a sibling schematic exists. Inspect `passed`, `summary`, and `schematicParityChecked`; successful tool execution alone does not mean the circuit passed.
8. Export Gerbers/drill files with `export_gerber` and the BOM with `export_bom`.

All placement dimensions are millimeters. Board setup creates/replaces a rectangular outline and refuses removal of existing copper layers. Automatic placement is an initial arrangement; electrical, mechanical, thermal, and routing constraints still belong to the actual board design.

`install_component_library` installs supplied `.kicad_sym`, `.pretty`/`.kicad_mod`, and STEP/WRL assets and registers the library tables. 3D model files are copied as supplied; footprint model references must match their installed paths. Stock/pricing search through Nexar and provider CAD downloads are outside the account-free workflow; unavailable services return errors rather than fabricated results.

Natural-language PCB adjustments support explicit move, rotate, align, and spread commands documented in their tool schema. Unsupported instructions fail clearly. Inspect schemas with MCP `tools/list`; 60 tools are registered, including three optional credential-backed search tools.

Saved-board fabrication tools include `configure_pcb`, `update_pcb_layout`, `add_vias`, `add_copper_zones`, `remove_pcb_items`, and `set_pcb_3d_models`. They support explicit manufacturing rules, layout updates, filled pours, vias, UUID-targeted deletion, and local 3D assets. Inspect the board after changes and rerun DRC before exporting fabrication files.

## Gas Array Rev A

The [completed gas-sensor project](designs/gas-array/README.md) contains a routed 40 × 14 mm four-layer board: three BME688s in a row, SGP41, ENS160, BME690, two Qwiic sockets, and four M1.6 mounting holes. An LTC4316 provides six unique host addresses. Editable KiCad files, Gerbers, BOM, placement, assembly drawings, STEP, renders, and an ESP32/MicroPython identity diagnostic are included.

KiCad 10.0.8 reports zero ERC/DRC violations, unconnected items, and schematic-parity issues. The independent design audit passes 226 checks; the current MCP suite passes 108 tests across 11 test files with no skips. The project is ready for inspection and prototype fabrication. Physical operation, thermal behavior, and gas response await an assembled prototype.

## Verification

```powershell
npm test
npm run lint
npm audit
npm run qa:mixed
```

`npm test` builds fresh JavaScript before testing the stdio server. KiCad integration tests run when KiCad is installed; they are skipped on machines without it. Routing integration tests require local FreeRouting. Outputs go under the ignored `.qa` directory. `qa:mixed` creates a new disposable four-layer, nine-component fixture with an eight-pin dual op-amp, a custom power connector, SMT and through-hole footprints, and components on both sides.

`npm run qa:live` is an opt-in mutation test. It refuses any open PCB other than this checkout's dedicated `.qa/smoke/qa.kicad_pcb` fixture, restores its component placement/outline, and checks the result. Do not run it against a production board.

See [QA_REPORT.md](QA_REPORT.md) for measured results and [KICAD_FORMAT_SPEC.md](KICAD_FORMAT_SPEC.md) for format and connectivity rules.


The completed fan-control revision is in [designs/gas-array-fan](designs/gas-array-fan/README.md), including CAD, protected 5V/200mA fan output, firmware diagnostics, assembly STEP/STL and a verified manufacturing handoff. Physical prototype acceptance remains pending.
