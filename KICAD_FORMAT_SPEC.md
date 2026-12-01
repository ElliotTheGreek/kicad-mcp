# KiCad generation and validation notes

KiCad is the authoritative parser and electrical checker. The TypeScript validator checks structural S-expressions, file root/version, UUID declarations, and text justification; it is not a replacement for KiCad CLI validation.

## Schematics

- Embed actual library graphics and pin definitions. Pins retain package numbers, including alphanumeric numbers. Resolve names only when unambiguous.
- Library pin coordinates use a different Y convention from schematic sheet coordinates. Apply rotation, then the instance mirror transform. The regression suite exports every quarter-turn/mirror combination through KiCad and checks the resulting nets.
- Multi-unit components share a reference and footprint while each unit has its own stable UUID. Common graphics and alternate body representations must not create extra physical pins. Unit placements form a three-column group, spaced 50.8 mm apart.
- Custom symbols are embedded under an `MCP_<project>` nickname and saved in a matching project-local `.kicad_sym` and `sym-lib-table`. KiCad needs a sibling `.kicad_pro` to load this table; existing project settings are preserved.
- Connect exact pin endpoints with labels. Label text is escaped, and conflicting named nets are rejected rather than silently merged. Local labels acquire the sheet prefix (for example, `/GND`) in KiCad's exported netlist.
- Instance paths reference the root sheet UUID. A UUID referenced in a path is not a duplicate declaration.
- Hidden text belongs inside its `effects` element. Centered text uses the default justification; `center` is not an accepted explicit justification value.
- Generated files use the KiCad 9-compatible schematic format, which is accepted and upgraded on save by the tested KiCad 10 installation.

## Boards

- Build and modify boards through KiCad's `pcbnew` API in its bundled interpreter. The IPC bridge uses `kicad-python` separately.
- Board outlines can use rectangles, lines, and arcs supported by KiCad. The earlier assertion that `gr_rect` is invalid on `Edge.Cuts` was incorrect. The setup tool currently produces four connected straight segments.
- Layer IDs are version-dependent; use KiCad API names/constants rather than hard-coded numeric IDs.
- Footprints must come from installed libraries or explicitly supplied local assets. Copy pad connectivity from KiCad's actual XML netlist and reject missing pads.
- Link footprints to schematic UUID paths; multi-unit netlists list several UUIDs, not one UUID containing whitespace.
- Delete old drawing objects through KiCad's container API. Transferring ownership of removed objects to SWIG caused a native crash in KiCad 10 during QA.
- File mutations save to a temporary board, preserve an existing `.mcp-backup`, then replace the destination. File operations do not silently reduce copper layer count.

## Validation contract

1. Export a schematic through `kicad-cli sch export netlist` and compare its real pin-to-net graph with the intended graph.
2. Run ERC and retain the violations. Template subcircuits may legitimately report undriven external supply pins until integrated into a complete circuit.
3. Build the PCB with real footprints, route, and run DRC, including unconnected items and schematic parity when available.
4. DRC report readers count all three categories. Missing report arrays, CLI failures, and unreadable files are errors, never clean reports.
5. Report sidecars fingerprint the board/schematic, project, and custom rule inputs. Source changes invalidate the saved result. Reports from other producers without sidecars fall back to board modification time.
6. Check manufacturing constraints, part ratings, placement, and mechanical fit for the particular design. A successful format/DRC check is not a measurement of assembled hardware.
