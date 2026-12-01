"""Package the verified CAD and test a clean extraction with native KiCad."""
from pathlib import Path
from datetime import datetime, timezone
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import zipfile

repo = Path(__file__).resolve().parents[1]
root = repo / 'designs/gas-array'
reports = root / 'reports'
cli = Path(os.environ['LOCALAPPDATA']) / 'Programs/KiCad/10.0/bin/kicad-cli.exe'
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
read = lambda p: json.loads(p.read_text(encoding='utf-8-sig'))
def write(p, data):
    p.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')

audit = read(reports / 'independent-audit.json')
assert audit['passed'] and audit['check_count'] == 226
for name, digest in audit['inputs_sha256'].items():
    assert sha(root / name) == digest, f'Stale audit: {name}'
for name in ['final-erc.json', 'final-drc.json']:
    for filename, digest in read(reports / (name + '.inputs.json')).items():
        p = Path(filename)
        assert (sha(p) if p.exists() else 'missing') == digest, f'Stale report: {filename}'
    d = read(reports / name)
    violations = d.get('violations', []) + d.get('unconnected_items', []) + d.get('schematic_parity', [])
    for sheet in d.get('sheets', []):
        violations += sheet['violations']
    assert not violations, name

tests = read(repo / '.qa/gas-array-test-results.json')
assert tests['success'] and tests['numPassedTests'] == 108 and tests['numFailedTests'] == tests['numPendingTests'] == 0
fw = read(reports / 'firmware-host-tests.json')
assert fw['passed'] and fw['crc_reference_vectors'] == 3 and len(fw['protocol_cases']) == 9
shutil.copy2(repo / '.qa/gas-array-test-results.json', reports / 'mcp-regression-tests.json')
design = read(root / 'design.json')
design['status'] = 'CAD VERIFIED - READY FOR INSPECTION AND PROTOTYPE FABRICATION; PHYSICAL VALIDATION PENDING'
design['confirmed']['maximum_screw_head_diameter_mm'] = 3.0
write(root / 'design.json', design)
summary = {
    'design': design['name'], 'status': design['status'],
    'generated_utc': datetime.now(timezone.utc).isoformat(), 'kicad': '10.0.8',
    'erc': {'violations': 0, 'report': 'final-erc.json'},
    'drc': {'violations': 0, 'unconnected_items': 0, 'schematic_parity_issues': 0, 'report': 'final-drc.json'},
    'independent_audit': {'passed': True, 'checks': audit['check_count'], 'report': 'independent-audit.json'},
    'mcp_regression': {'passed': 108, 'failed': 0, 'skipped': 0, 'test_files': len(tests['testResults']), 'registered_tools': 59, 'report': 'mcp-regression-tests.json'},
    'firmware_host_tests': {'passed': True, 'crc_vectors': 3, 'protocol_cases': 9, 'hardware_tested': False},
    'board': {'width_mm': 40, 'height_mm': 14, 'thickness_mm': 1, 'copper_layers': 4, 'footprints': 46, 'purchased_parts': 34, 'bom_lines': 17, 'track_segments': 372, 'vias': 34, 'filled_pours': 4},
    'visual_review': ['native KiCad schematic editor', 'native KiCad PCB editor and 3D viewer', 'actual top/bottom renders', 'schematic PDF', 'top/bottom assembly PDFs'],
    'live_mcp_evidence': 'live-read-mcp.json', 'inputs_sha256': audit['inputs_sha256'],
    'physical_validation': {'performed': False, 'required': design['physical_validation_required']},
    'limits': ['Default ignored KiCad check categories are recorded in ERC/DRC reports; no individual exclusions were added.', 'Power figures are estimates, including typical startup values, not measured or guaranteed maxima.', 'Firmware currently checks identities, CRC and self-test; measurement integration and gas characterization require the prototype.'],
}
write(reports / 'validation-summary.json', summary)

stencils = root / 'fabrication/stencils'
stencils.mkdir(exist_ok=True)
for name in ['gas-array-F_Paste.gtp', 'gas-array-B_Paste.gbp']:
    shutil.copy2(root / 'fabrication/gerbers' / name, stencils / name)
(stencils / 'README.txt').write_text('Top and bottom paste layers exported from the final electrical PCB.\nAssembler must review paste apertures, exposed pads, stencil thickness and the common reflow profile.\nSGP41 guidance: 125-150 um stencil, no-clean paste, sensor side in final reflow pass.\nSee the project README and manufacturer handling instructions.\n', encoding='utf-8')
(root / 'fabrication/pcb/README.txt').write_text('GAS ARRAY REV A - PROTOTYPE PCB FABRICATION\n40 x 14 mm at Edge.Cuts centerline; 1.0 mm nominal FR-4; four copper layers.\nLayer order: F.Cu / In1.Cu / In2.Cu / B.Cu; nominal 35 um copper per layer.\nMinimum trace 0.20 mm; clearance 0.15 mm; copper to edge 0.30 mm.\n34 plated 0.30 mm via drills; four 1.80 mm NPTH mounting holes.\nSeparate PTH and NPTH drill files; drill maps are reference drawings.\nENIG finish preferred. No controlled impedance requirement.\nSilkscreen and solder mask on both sides.\nPCB shop may use its standard 1.0 mm four-layer dielectric stack.\nElectrical CAD checks passed; assembled-board testing remains pending.\n', encoding='utf-8')

hardware = [root / 'hardware' / name for name in ['gas-array.kicad_pro', 'gas-array.kicad_sch', 'gas-array.kicad_pcb', 'MCP_gas-array.kicad_sym', 'fp-lib-table', 'sym-lib-table']]
for dirname in ['GasArray.pretty', 'GasArray.3dshapes']:
    hardware += [p for p in (root / 'hardware' / dirname).rglob('*') if p.is_file()]
report_names = ['final-erc.json', 'final-drc.json', 'final-erc.json.inputs.json', 'final-drc.json.inputs.json', 'independent-audit.json', 'validation-summary.json', 'actual-netlist.xml', 'final-board.json', 'mcp-regression-tests.json', 'firmware-host-tests.json', 'live-read-mcp.json', 'drill-report.txt', 'assembly-envelope.json', 'schematic.pdf', 'schematic.png', 'top.png', 'bottom.png', 'assembly-top.png', 'assembly-bottom.png']
fabrication = [p for p in (root / 'fabrication/pcb').iterdir() if p.is_file()]
review = hardware + [root / n for n in ['README.md', 'design.json', 'expected-nets.json', 'components.json', 'firmware/bringup.py', 'concept/gas-array-concept.png', 'concept/prompt.txt']]
review += [reports / n for n in report_names] + fabrication
review += [root / 'fabrication' / n for n in ['purchasing-bom.csv', 'purchasing-bom.json', 'kicad-bom.csv', 'assembly-positions.csv', 'positions-all.csv', 'assembly-top.pdf', 'assembly-bottom.pdf', 'gas-array.step']]
review += list(stencils.iterdir())
def archive(name, paths, base):
    destination = root / name
    with zipfile.ZipFile(destination, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        manifest = []
        for p in sorted(set(paths)):
            assert p.is_file() and p.stat().st_size > 0, p
            arcname = p.relative_to(base).as_posix()
            z.write(p, arcname)
            manifest.append(f'{sha(p)}  {arcname}')
        z.writestr('SHA256SUMS.txt', '\n'.join(manifest) + '\n')
    with zipfile.ZipFile(destination) as z:
        assert z.testzip() is None
        for row in z.read('SHA256SUMS.txt').decode().splitlines():
            digest, name = row.split('  ', 1)
            assert hashlib.sha256(z.read(name)).hexdigest() == digest
    return destination

fab_zip = archive('gas-array-rev-a-fabrication.zip', fabrication, root / 'fabrication/pcb')
review_zip = archive('gas-array-rev-a-review.zip', review, root)
extracted = Path(tempfile.mkdtemp(prefix='gas-array-package-', dir=repo / '.qa'))
with zipfile.ZipFile(review_zip) as z:
    z.extractall(extracted)
checks = {}
for kind in ['erc', 'drc']:
    output = extracted / f'package-{kind}.json'
    args = [str(cli), 'sch' if kind == 'erc' else 'pcb', kind, '--format', 'json', '--severity-all', '--exit-code-violations', '--output', str(output)]
    if kind == 'drc':
        args += ['--schematic-parity', '--refill-zones']
    args += [str(extracted / 'hardware' / ('gas-array.kicad_sch' if kind == 'erc' else 'gas-array.kicad_pcb'))]
    result = subprocess.run(args, capture_output=True, text=True, timeout=120, creationflags=subprocess.CREATE_NO_WINDOW)
    assert result.returncode == 0, (kind, result.stdout, result.stderr)
    d = read(output)
    v = d.get('violations', []) + d.get('unconnected_items', []) + d.get('schematic_parity', [])
    for sheet in d.get('sheets', []):
        v += sheet['violations']
    assert not v, (kind, v)
    checks[kind] = {'passed': True, 'violations': 0, 'native_output': result.stdout.strip()}
    shutil.copy2(output, reports / output.name)
for filename, digest in audit['inputs_sha256'].items():
    assert sha(extracted / filename) == digest
package_check = {'passed': True, 'archive_crc_and_sha256': True, 'fresh_extraction_checks': checks, 'extracted_cad_matches_audited_sources': True, 'requires': 'KiCad 10 with standard libraries installed; project-local custom symbols/footprints/models included'}
write(reports / 'package-verification.json', package_check)
summary['package_verification'] = package_check
write(reports / 'validation-summary.json', summary)
review += [reports / n for n in ['package-verification.json', 'package-erc.json', 'package-drc.json']]
review_zip = archive('gas-array-rev-a-review.zip', review, root)
(root / 'SHA256SUMS.txt').write_text('\n'.join(f'{sha(p)}  {p.name}' for p in [fab_zip, review_zip]) + '\n', encoding='utf-8')
print(json.dumps({'passed': True, 'fresh_extraction_erc_drc': checks, 'archives': [{'name': p.name, 'bytes': p.stat().st_size, 'sha256': sha(p)} for p in [fab_zip, review_zip]]}, indent=2))
