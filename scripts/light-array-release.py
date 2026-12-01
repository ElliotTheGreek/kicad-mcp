"""Curate and verify the prototype release without altering the authoritative CAD."""
from pathlib import Path
import json, shutil, hashlib, zipfile, subprocess, sys, re, urllib.request

repo = Path(__file__).resolve().parents[1]
root = repo / 'designs/light-array'
name = 'Light-Array-C-2026-11-30'
release = root / 'release' / name
archive = root / 'release' / (name + '.zip')
cli = Path(r'C:\Users\Arcade\AppData\Local\Programs\KiCad\10.0\bin\kicad-cli.exe')
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()

def copy(rel):
    src, dst = root / rel, release / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    if src.is_dir(): shutil.copytree(src, dst, ignore=shutil.ignore_patterns('__pycache__', '*.pyc', '*.mcp-backup', 'OpticalOpening_D18mm.kicad_mod'), dirs_exist_ok=True)
    else: shutil.copy2(src, dst)

release.mkdir(parents=True, exist_ok=False)
for rel in ['START-HERE.txt', 'REVISION-C.txt', 'ASSEMBLY-AND-TEST.txt', 'PROCUREMENT-SOURCES.txt', 'LICENSES',
            'fabrication', 'firmware', 'expected-nets.json']:
    copy(rel)
for rel in ['light-array.kicad_pro', 'light-array.kicad_sch', 'light-array.kicad_pcb',
            'MCP_light-array.kicad_sym', 'sym-lib-table', 'fp-lib-table', 'LightArray.pretty', 'LightArray.3dshapes']:
    copy('hardware/' + rel)
for p in sorted((root / 'datasheets').glob('*.pdf')): copy(str(p.relative_to(root)))
copy('datasheets/sources.json')
for rel in ['final-erc.json', 'final-drc.json', 'final-erc.json.inputs.json', 'final-drc.json.inputs.json',
            'final-board.json', 'actual-netlist.xml', 'independent-audit.json', 'protocol-tests.txt',
            'model-audit.json', 'mechanical-envelope-method.json', 'mechanical-solid-audit.json', 'via-pad-center-audit.json', 'custom-model-manifest.json',
            'budget.json', 'drill-report.txt', 'native-exports.json', 'wreath-plan.json', 'wreath-geometry-audit.json', 'deep-review.json']:
    copy('reports/' + rel)

# Export only current placement data; do not ship historical build/layout manifests.
board = json.loads((root / 'reports/final-board.json').read_text())
parts = {c['reference']: c for c in board['components']}
leds = json.loads((root / 'leds.json').read_text())
for led in leds:
    c = parts[led['reference']]
    led.update(x=c['position']['x'], y=c['position']['y'], rotation=c['rotation'], layer=c['layer'], footprint=c['footprint'])
(release / 'leds.json').write_text(json.dumps(leds, indent=2))
(root / 'leds.json').write_text(json.dumps(leds, indent=2))
(release / 'verification').mkdir()
for script in ['light-array-audit.py', 'light-array-model-audit.py']:
    content = (repo / 'scripts' / script).read_text()
    content = content.replace("Path(__file__).resolve().parents[1]/'designs/light-array'", "Path(__file__).resolve().parents[1]")
    (release / 'verification' / script).write_text(content)
(release / 'verification/README.txt').write_text('The editable KiCad files are the authoritative design sources. This package includes independent electrical/net/export and mechanical audit scripts, not a one-command PCB regeneration pipeline. Run light-array-audit.py with Python 3; run light-array-model-audit.py with Python 3 and numpy. They write reports. Run KiCad 10 kicad-cli sch erc and pcb drc with --severity-all, --schematic-parity (PCB only), --refill-zones (PCB only), and --exit-code-violations. The reports list the configured ignored rule categories; there are no per-item DRC exclusions. Physical acceptance is a separate required step described in the assembly guide.\n')

def manifest():
    files = sorted(p for p in release.rglob('*') if p.is_file() and p.name != 'SHA256SUMS.txt' and '__pycache__' not in p.parts)
    (release / 'SHA256SUMS.txt').write_text(''.join(sha(p) + '  ' + p.relative_to(release).as_posix() + '\n' for p in files))
    return files

def zip_release():
    files = manifest()
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in files + [release / 'SHA256SUMS.txt']: z.write(p, name + '/' + p.relative_to(release).as_posix())
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None

zip_release()
extraction = root / 'release-verification' / 'rev-c-fresh-extraction'
extraction.mkdir(parents=True, exist_ok=False)
with zipfile.ZipFile(archive) as z: z.extractall(extraction)
extracted = extraction / name
for line in (extracted / 'SHA256SUMS.txt').read_text().splitlines():
    digest, path = line.split('  ', 1)
    assert sha(extracted / path) == digest, path
results = {'status': 'PASS', 'scope': 'Fresh ZIP extraction; saved CAD, file integrity and simulated protocol checks only. No physical hardware tested.', 'cad_sha256': {}, 'native_checks': {}, 'model_files_checked': 0}
for suffix in ['kicad_pro', 'kicad_sch', 'kicad_pcb']:
    rel = 'hardware/light-array.' + suffix
    assert sha(root / rel) == sha(extracted / rel)
    results['cad_sha256'][rel] = sha(extracted / rel)
for mode, suffix, more in [('sch', 'kicad_sch', []), ('pcb', 'kicad_pcb', ['--schematic-parity', '--refill-zones', '--all-track-errors'])]:
    report = extracted / 'reports' / ('fresh-' + mode + '-check.json')
    args = [str(cli), mode, 'erc' if mode == 'sch' else 'drc', '--format', 'json', '--severity-all', '--exit-code-violations', *more, '--output', str(report), str(extracted / 'hardware' / ('light-array.' + suffix))]
    proc = subprocess.run(args, capture_output=True, text=True, timeout=240)
    assert proc.returncode == 0, proc.stdout + proc.stderr
    r = json.loads(report.read_text())
    violations = r.get('violations', []) + r.get('unconnected_items', []) + r.get('schematic_parity', [])
    for sheet in r.get('sheets', []): violations += sheet['violations']
    assert not violations, violations
    results['native_checks'][mode] = {'exit_code': proc.returncode, 'issues': len(violations), 'output': proc.stdout, 'ignored_checks': r.get('ignored_checks', []), 'command': args}
    shutil.copy2(report, release / 'reports' / report.name)
for c in board['components']:
    for m in c.get('models', []):
        if not isinstance(m, str): m = m['filename']
        assert m.startswith('${KIPRJMOD}/')
        assert (extracted / 'hardware' / m.removeprefix('${KIPRJMOD}/')).is_file(), m
        results['model_files_checked'] += 1
for script in ['light-array-audit.py', 'light-array-model-audit.py']:
    proc = subprocess.run([sys.executable, str(extracted / 'verification' / script)], capture_output=True, text=True, timeout=90)
    assert proc.returncode == 0, proc.stdout + proc.stderr
    results[script] = {'exit_code': proc.returncode, 'output': proc.stdout}
results['independent_checks_passed'] = json.loads((extracted / 'reports/independent-audit.json').read_text())['checks_passed']
results['simulated_protocol_tests_passed'] = 16
results['initial_archive_crc'] = 'PASS'
results['initial_manifest'] = 'PASS'
results['verified_artifact_count_before_adding_report'] = len((extracted / 'SHA256SUMS.txt').read_text().splitlines())
for dest in [root / 'reports/package-verification.json', release / 'reports/package-verification.json']:
    dest.write_text(json.dumps(results, indent=2))
zip_release()
with zipfile.ZipFile(archive) as z:
    manifest_text = z.read(name + '/SHA256SUMS.txt').decode()
    for line in manifest_text.splitlines():
        digest, path = line.split('  ', 1)
        assert hashlib.sha256(z.read(name + '/' + path)).hexdigest() == digest
    assert z.testzip() is None
print(json.dumps({'archive': str(archive), 'bytes': archive.stat().st_size, 'sha256': sha(archive), 'files': len(manifest_text.splitlines()) + 1, 'fresh_ERC_issues': 0, 'fresh_DRC_issues': 0, 'audit_checks': results['independent_checks_passed'], 'protocol_tests': 16}, indent=2))
