#!/usr/bin/env python3
"""JSON-lines bridge to the real KiCad IPC API. stdout is protocol only."""
import argparse
import json
import math
import os
import pathlib
import subprocess
import sys


class KiCadBridge:
    def __init__(self, socket_path=None, token=None):
        self.socket_path, self.token = socket_path, token
        self.kicad = None

    def connect(self, socket_path=None):
        from kipy import KiCad
        self.kicad = KiCad(socket_path=socket_path or self.socket_path,
                           kicad_token=self.token or os.getenv('KICAD_API_TOKEN'),
                           client_name='kicad-mcp-server', timeout_ms=10000)
        version = self.kicad.get_version()  # Construction alone does not contact KiCad.
        return {'connected': True, 'version': str(version)}

    def board(self):
        if self.kicad is None:
            raise RuntimeError('Not connected to KiCad')
        return self.kicad.get_board()  # Refresh the document; do not retain a stale board.

    @staticmethod
    def board_path(board):
        return str(pathlib.Path(board.document.project.path) / board.name)

    def get_board_info(self):
        from kipy.board_types import BoardLayer
        board = self.board()
        edges = [s for s in board.get_shapes() if s.layer == BoardLayer.BL_Edge_Cuts]
        points = [p for s in edges if hasattr(s, 'start') and hasattr(s, 'end') for p in (s.start, s.end)]
        width = (max(p.x for p in points) - min(p.x for p in points)) / 1e6 if points else 0
        height = (max(p.y for p in points) - min(p.y for p in points)) / 1e6 if points else 0
        return {'path': self.board_path(board), 'width': width, 'height': height,
                'layerCount': board.get_copper_layer_count(), 'componentCount': len(board.get_footprints()),
                'netCount': len(board.get_nets()), 'trackCount': len(board.get_tracks())}

    def get_components(self):
        board = self.board()
        return {'components': [
            {'reference': fp.reference_field.text.value, 'value': fp.value_field.text.value,
             'footprint': str(fp.definition.id), 'position': {'x': fp.position.x / 1e6, 'y': fp.position.y / 1e6},
             'rotation': fp.orientation.degrees, 'layer': board.get_layer_name(fp.layer), 'locked': fp.locked}
            for fp in board.get_footprints()]}

    def get_nets(self):
        board = self.board()
        return {'nets': [{'name': net.name, 'code': net.code, 'nodes': [
            {'reference': fp.reference_field.text.value, 'pin': pad.number}
            for fp in board.get_footprints() for pad in fp.definition.pads if pad.net.name == net.name]}
            for net in board.get_nets()]}

    def footprint(self, board, reference):
        matches = [fp for fp in board.get_footprints() if fp.reference_field.text.value == reference]
        if len(matches) != 1:
            raise ValueError(f'Expected one footprint {reference}, found {len(matches)}')
        if matches[0].locked:
            raise ValueError(f'Footprint {reference} is locked')
        return matches[0]

    def place_component(self, reference, x, y, rotation=0, layer='F.Cu'):
        from kipy.geometry import Vector2, Angle
        if not all(isinstance(v, (int, float)) and math.isfinite(v) for v in (x, y, rotation)):
            raise ValueError('Coordinates and rotation must be finite numbers')
        if layer not in ('F.Cu', 'B.Cu'):
            raise ValueError('Footprints can only be placed on F.Cu or B.Cu')
        board = self.board()
        fp = self.footprint(board, reference)
        commit = board.begin_commit()
        try:
            if board.get_layer_name(fp.layer) != layer:
                flipped = board.flip_items(fp)
                if len(flipped) != 1:
                    raise RuntimeError('KiCad did not flip the footprint')
                fp = flipped[0]
            fp.position = Vector2.from_xy_mm(x, y)
            fp.orientation = Angle.from_degrees(rotation)
            if len(board.update_items(fp)) != 1:
                raise RuntimeError('KiCad did not update the footprint')
            board.push_commit(commit, f'MCP: place {reference}')
        except Exception:
            board.drop_commit(commit)
            raise
        return {'reference': reference, 'position': {'x': x, 'y': y}, 'rotation': rotation, 'layer': layer}

    def rotate_component(self, reference, angle):
        board = self.board()
        fp = self.footprint(board, reference)
        return self.place_component(reference, fp.position.x / 1e6, fp.position.y / 1e6,
                                    fp.orientation.degrees + angle, board.get_layer_name(fp.layer))

    def setup_board(self, width, height, layers=None, originX=0, originY=0):
        from kipy.board_types import BoardLayer, BoardSegment, is_copper_layer
        from kipy.geometry import Vector2
        board = self.board()
        layers = layers if layers is not None else board.get_copper_layer_count()
        if not (0 < width <= 2000 and 0 < height <= 2000 and layers in range(2, 33, 2)):
            raise ValueError('Require positive dimensions <=2000 mm and an even layer count 2..32')
        if layers < board.get_copper_layer_count():
            raise ValueError('Refusing to remove existing copper layers; this can delete board content')
        enabled = board.get_enabled_layers()
        board.set_enabled_layers(layers, [layer for layer in enabled if not is_copper_layer(layer)])
        commit = board.begin_commit()
        try:
            board.remove_items([s for s in board.get_shapes() if s.layer == BoardLayer.BL_Edge_Cuts])
            points = [(originX, originY), (originX + width, originY),
                      (originX + width, originY + height), (originX, originY + height)]
            edges = []
            for i in range(4):
                edge = BoardSegment()
                edge.start = Vector2.from_xy_mm(*points[i])
                edge.end = Vector2.from_xy_mm(*points[(i + 1) % 4])
                edge.layer = BoardLayer.BL_Edge_Cuts
                edge.attributes.stroke.width = 50000
                edges.append(edge)
            if len(board.create_items(edges)) != 4:
                raise RuntimeError('KiCad did not create the complete outline')
            board.push_commit(commit, 'MCP: board outline')
        except Exception:
            board.drop_commit(commit)
            raise
        return self.get_board_info()

    def save_board(self):
        board = self.board()
        board.save()
        return {'path': self.board_path(board)}

    def file_operation(self, command, **params):
        board = self.board()
        board.save()
        binary = pathlib.Path(self.kicad.get_kicad_binary_path('kicad-cli'))
        python = os.getenv('KICAD_PCB_PYTHON_PATH') or str(binary.parent / 'python.exe')
        request = {'command': command, 'params': {'pcbPath': self.board_path(board), **params}}
        result = subprocess.run([python, str(pathlib.Path(__file__).with_name('pcb_file.py'))],
                                input=json.dumps(request), capture_output=True, text=True, timeout=120)
        if result.returncode:
            raise RuntimeError(result.stderr or result.stdout)
        response = json.loads(result.stdout)
        if not response['success']:
            raise RuntimeError(response['error'])
        if command == 'import_ses':
            board.revert()
        return response['data']

    def run_drc(self):
        board = self.board()
        board.save()
        report = str(pathlib.Path(self.board_path(board)).with_suffix('.drc.json'))
        cli = self.kicad.get_kicad_binary_path('kicad-cli')
        subprocess.run([cli, 'pcb', 'drc', '--format', 'json', '--severity-all', '-o', report, self.board_path(board)],
                       check=True, capture_output=True, text=True, timeout=120)
        data = json.loads(pathlib.Path(report).read_text())
        violations = data['violations'] + data['unconnected_items'] + data['schematic_parity']
        return {'violations': violations, 'errorCount': sum(v['severity'] == 'error' for v in violations),
                'warningCount': sum(v['severity'] == 'warning' for v in violations)}

    def handle(self, command, params):
        if command == 'disconnect':
            self.kicad = None
            return {'connected': False}
        if command == 'get_board':
            return self.get_board_info()
        if command == 'export_dsn':
            return self.file_operation(command, outputPath=params['output_path'])
        if command == 'import_ses':
            return self.file_operation(command, sesPath=params['ses_path'])
        allowed = {'connect', 'get_board_info', 'get_components', 'get_nets', 'place_component',
                   'rotate_component', 'run_drc', 'setup_board', 'save_board'}
        if command not in allowed:
            raise ValueError(f'Unknown command: {command}')
        return getattr(self, command)(**params)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--socket')
    args = parser.parse_args()
    bridge = KiCadBridge(args.socket)
    for line in sys.stdin:
        request = {}
        try:
            request = json.loads(line)
            if not isinstance(request, dict) or not isinstance(request.get('params', {}), dict):
                raise ValueError('Expected a request object with object params')
            data = bridge.handle(request.get('command', ''), request.get('params', {}))
            response = {'id': request.get('id'), 'success': True, 'data': data}
        except Exception as error:
            response = {'id': request.get('id') if isinstance(request, dict) else None,
                        'success': False, 'error': str(error)}
        print(json.dumps(response), flush=True)

if __name__ == '__main__':
    main()
