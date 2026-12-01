"""Headless KiCad file operations using the pcbnew shipped with KiCad 10.

Only this process imports pcbnew. The live IPC bridge uses kicad-python instead.
Mutations are written to a temporary file and replaced only after successful completion.
"""
import json
import math
import os
import pathlib
import shutil
import sys
import xml.etree.ElementTree as ET
import pcbnew as pcb


def number(value, minimum=None):
    if not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError('Expected a finite number')
    if minimum is not None and value < minimum:
        raise ValueError(f'Value must be >= {minimum}')
    return value


def point(x, y):
    return pcb.VECTOR2I(pcb.FromMM(number(x)), pcb.FromMM(number(y)))


def save(board, destination, overwrite=True):
    target = pathlib.Path(destination).resolve()
    if target.suffix.lower() != '.kicad_pcb':
        raise ValueError('Board output must have a .kicad_pcb extension')
    if target.exists() and not overwrite:
        raise ValueError(f'Refusing to overwrite {target}')
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_name(target.stem + '.mcp-tmp.kicad_pcb')
    # Board-only writes must preserve the existing project settings.
    if not pcb.SaveBoard(str(temporary), board, True):
        raise RuntimeError('KiCad failed to save the board')
    if not temporary.exists() or temporary.stat().st_size == 0:
        raise RuntimeError('KiCad did not save the board')
    if target.exists():
        shutil.copy2(target, str(target) + '.mcp-backup')
    os.replace(temporary, target)
    return str(target)


def setup(board, params):
    width, height = number(params['width'], 0.1), number(params['height'], 0.1)
    layers = params.get('layers', board.GetCopperLayerCount())
    if layers not in range(2, 33, 2) or width > 2000 or height > 2000:
        raise ValueError('Require even copper layers 2..32 and dimensions <=2000 mm')
    if layers < board.GetCopperLayerCount():
        raise ValueError('Refusing to remove existing copper layers')
    board.SetCopperLayerCount(layers)
    for drawing in list(board.GetDrawings()):
        if drawing.GetLayer() == pcb.Edge_Cuts:
            # Delete through KiCad; transferring SWIG ownership with Remove can
            # invalidate adjacent objects when the removed shapes are collected.
            board.Delete(drawing)
    x, y = params.get('originX', 0), params.get('originY', 0)
    points = [(x, y), (x + width, y), (x + width, y + height), (x, y + height)]
    for i in range(4):
        edge = pcb.PCB_SHAPE(board)
        edge.SetShape(pcb.SHAPE_T_SEGMENT)
        edge.SetStart(point(*points[i]))
        edge.SetEnd(point(*points[(i + 1) % 4]))
        edge.SetLayer(pcb.Edge_Cuts)
        edge.SetWidth(pcb.FromMM(0.05))
        board.Add(edge)


def info(board):
    components = []
    for fp in board.GetFootprints():
        components.append({'reference': fp.GetReference(), 'value': fp.GetValue(), 'footprint': fp.GetFPID().GetUniStringLibId(),
                           'position': {'x': pcb.ToMM(fp.GetPosition().x), 'y': pcb.ToMM(fp.GetPosition().y)},
                           'rotation': fp.GetOrientationDegrees(), 'layer': board.GetLayerName(fp.GetLayer()),
                           'models': [m.m_Filename for m in fp.Models()],
                           'pads': [{'number': p.GetNumber(), 'net': p.GetNetname(), 'x': pcb.ToMM(p.GetPosition().x),
                                     'y': pcb.ToMM(p.GetPosition().y), 'size': [pcb.ToMM(p.GetSize().x), pcb.ToMM(p.GetSize().y)],
                                     'drill': [pcb.ToMM(p.GetDrillSize().x), pcb.ToMM(p.GetDrillSize().y)],
                                     'attribute': int(p.GetAttribute())} for p in fp.Pads()]})
    outline = pcb.SHAPE_POLY_SET()
    valid_outline = board.GetBoardPolygonOutlines(outline, False)
    bounds = outline.BBox() if valid_outline else board.GetBoardEdgesBoundingBox()
    return {'width': pcb.ToMM(bounds.GetWidth()), 'height': pcb.ToMM(bounds.GetHeight()), 'validOutline': valid_outline,
            'layerCount': board.GetCopperLayerCount(), 'componentCount': len(components),
            'trackCount': len(board.GetTracks()), 'viaCount': sum(isinstance(t, pcb.PCB_VIA) for t in board.GetTracks()),
            'zoneCount': len(board.Zones()), 'thickness': pcb.ToMM(board.GetDesignSettings().GetBoardThickness()), 'components': components,
            'tracks': [{'uuid': t.m_Uuid.AsString(), 'type': 'via' if isinstance(t, pcb.PCB_VIA) else 'track',
                        'net': t.GetNetname(), 'layer': board.GetLayerName(t.GetLayer()),
                        'start': {'x': pcb.ToMM(t.GetStart().x), 'y': pcb.ToMM(t.GetStart().y)},
                        'end': {'x': pcb.ToMM(t.GetEnd().x), 'y': pcb.ToMM(t.GetEnd().y)},
                        'width': pcb.ToMM(t.GetWidth(t.GetLayer()) if isinstance(t, pcb.PCB_VIA) else t.GetWidth()),
                        'drill': pcb.ToMM(t.GetDrillValue()) if isinstance(t, pcb.PCB_VIA) else None}
                       for t in board.GetTracks()],
            'drawings': [{'uuid': d.m_Uuid.AsString(), 'layer': board.GetLayerName(d.GetLayer()),
                          'text': d.GetText() if isinstance(d, pcb.PCB_TEXT) else None} for d in board.GetDrawings()],
            'nets': [{'name': n.GetNetname(), 'code': n.GetNetCode()} for n in board.GetNetsByNetcode().values()]}


def build(params):
    root = ET.parse(params['netlistPath']).getroot()
    board = pcb.BOARD()
    setup(board, params)
    footprints = {}
    placements = {p['reference']: p for p in params.get('placements', [])}
    for index, component in enumerate(root.findall('./components/comp')):
        ref = component.attrib['ref']
        lib_id = params.get('footprints', {}).get(ref) or component.findtext('footprint')
        if not lib_id or ':' not in lib_id:
            raise ValueError(f'{ref} needs a library-qualified footprint assignment')
        library, name = lib_id.split(':', 1)
        if any(c in library + name for c in '/\\'):
            raise ValueError('Invalid footprint identifier')
        candidates = [pathlib.Path(p) / (library + '.pretty') for p in params.get('footprintPaths', [])]
        if library in params.get('footprintTable', {}):
            candidates.insert(0, pathlib.Path(params['footprintTable'][library]))
        directory = next((p for p in candidates if (p / (name + '.kicad_mod')).is_file()), None)
        if directory is None:
            raise ValueError(f'Footprint {lib_id} not installed')
        fp = pcb.FootprintLoad(str(directory), name)
        if fp is None:
            raise ValueError(f'KiCad could not load {lib_id}')
        fp.SetFPID(pcb.LIB_ID(library, name))
        fp.SetReference(ref)
        fp.SetValue(component.findtext('value') or '')
        # Match the schematic's BOM flag instead of inheriting a library
        # footprint default (test pads/jumpers often differ).
        excluded = any(p.get('name') == 'exclude_from_bom' for p in component.findall('property'))
        attributes = fp.GetAttributes() & ~pcb.FP_EXCLUDE_FROM_BOM
        if excluded:
            attributes |= pcb.FP_EXCLUDE_FROM_BOM
        fp.SetAttributes(attributes)
        sheet = component.find('sheetpath')
        # A multi-unit symbol lists one UUID per unit; a footprint links to one
        # of those symbol instances, not to the whitespace-separated string.
        unit_ids = (component.findtext('tstamps') or '').split()
        timestamps = ((sheet.get('tstamps', '/') if sheet is not None else '/') + '/' + (unit_ids[0] if unit_ids else '')).split('/')
        symbol_path = pcb.KIID_PATH()
        for stamp in timestamps:
            if stamp:
                symbol_path.push_back(pcb.KIID(stamp))
        fp.SetPath(symbol_path)
        placement = placements.get(ref, {'x': 10 + (index % 4) * 10, 'y': 10 + (index // 4) * 10})
        fp.SetPosition(point(placement['x'], placement['y']))
        board.Add(fp)
        if placement.get('layer', 'F.Cu') == 'B.Cu':
            fp.Flip(fp.GetPosition(), False)
        elif placement.get('layer', 'F.Cu') != 'F.Cu':
            raise ValueError('Footprint layer must be F.Cu or B.Cu')
        fp.SetOrientationDegrees(placement.get('rotation', 0))
        footprints[ref] = fp
    for net in root.findall('./nets/net'):
        net_info = pcb.NETINFO_ITEM(board, net.attrib['name'])
        board.Add(net_info)
        for node in net.findall('node'):
            ref, pin = node.attrib['ref'], node.attrib['pin']
            if ref not in footprints:
                raise ValueError(f'Unknown component in netlist: {ref}')
            pads = [p for p in footprints[ref].Pads() if p.GetNumber() == pin]
            if not pads:
                raise ValueError(f'Footprint pin mismatch: {ref}.{pin} has no pad')
            for pad in pads:
                if pad.GetNetCode() and pad.GetNetname() != net_info.GetNetname():
                    raise ValueError(f'Conflicting pad net assignment: {ref}.{pin}')
                pad.SetNet(net_info)
    if not footprints:
        raise ValueError('Netlist has no components')
    unknown = set(placements) - set(footprints)
    if unknown:
        raise ValueError(f'Unknown placement references: {sorted(unknown)}')
    board.BuildConnectivity()
    output = save(board, params['outputPath'], params.get('overwrite', False))
    return {**info(board), 'outputPath': output}


RULES = {
    'clearance': ('min_clearance', 'm_MinClearance'),
    'trackWidth': ('min_track_width', 'm_TrackMinWidth'),
    'viaDiameter': ('min_via_diameter', 'm_ViasMinSize'),
    'viaDrill': ('min_through_hole_diameter', 'm_MinThroughDrill'),
    'edgeClearance': ('min_copper_edge_clearance', 'm_CopperEdgeClearance'),
    'holeClearance': ('min_hole_clearance', 'm_HoleClearance'),
    'silkClearance': ('min_silk_clearance', 'm_SilkClearance'),
    'silkTextHeight': ('min_text_height', 'm_MinSilkTextHeight'),
    'silkTextThickness': ('min_text_thickness', 'm_MinSilkTextThickness'),
}
CLASS_FIELDS = {'clearance': ('clearance', 'SetClearance'), 'trackWidth': ('track_width', 'SetTrackWidth'),
                'viaDiameter': ('via_diameter', 'SetViaDiameter'), 'viaDrill': ('via_drill', 'SetViaDrill')}


def project_settings(board, filename, changes=None):
    project_file = pathlib.Path(filename).with_suffix('.kicad_pro')
    project = json.loads(project_file.read_text(encoding='utf-8-sig')) if project_file.exists() else {}
    changes = changes or {}
    rules = project.setdefault('board', {}).setdefault('design_settings', {}).setdefault('rules', {})
    settings = board.GetDesignSettings()
    for key, (field, attribute) in RULES.items():
        if key in changes:
            rules[field] = number(changes[key], 0)
        if field in rules:
            setattr(settings, attribute, pcb.FromMM(rules[field]))
    ns = project.setdefault('net_settings', {})
    ns.setdefault('meta', {'version': 5})
    classes = ns.setdefault('classes', [])
    default = next((c for c in classes if c.get('name') == 'Default'), None)
    if default is None:
        default = {'name': 'Default', 'clearance': 0.2, 'track_width': 0.2, 'via_diameter': 0.6, 'via_drill': 0.3,
                   'microvia_diameter': 0.3, 'microvia_drill': 0.1, 'diff_pair_width': 0.2, 'diff_pair_gap': 0.25,
                   'diff_pair_via_gap': 0.25, 'wire_width': 6, 'bus_width': 12, 'line_style': 0}
        classes.append(default)
    nc = settings.m_NetSettings.GetDefaultNetclass()
    for key, (field, setter) in CLASS_FIELDS.items():
        if key in changes:
            default[field] = number(changes[key], 0.01)
        if field in default:
            getattr(nc, setter)(pcb.FromMM(default[field]))
    if default['via_diameter'] <= default['via_drill']:
        raise ValueError('Via diameter must exceed drill diameter')
    if 'thickness' in changes:
        settings.SetBoardThickness(pcb.FromMM(number(changes['thickness'], 0.1)))
    return project_file, project


def layout(board, params):
    footprints = {fp.GetReference(): fp for fp in board.GetFootprints()}
    for edit in params.get('placements', []):
        if edit['reference'] not in footprints:
            raise ValueError('Unknown footprint reference: ' + edit['reference'])
        fp = footprints[edit['reference']]
        if fp.IsLocked() and any(k in edit for k in ('x', 'y', 'rotation', 'layer')):
            raise ValueError('Refusing to move locked footprint: ' + edit['reference'])
    for fp in footprints.values():
        if params.get('hideValues'):
            fp.Value().SetVisible(False)
        if params.get('hideReferences'):
            fp.Reference().SetVisible(False)
    for edit in params.get('placements', []):
        fp = footprints[edit['reference']]
        if 'value' in edit:
            fp.SetValue(edit['value'])
        current = fp.GetPosition()
        fp.SetPosition(point(edit.get('x', pcb.ToMM(current.x)), edit.get('y', pcb.ToMM(current.y))))
        if 'layer' in edit:
            if edit['layer'] not in ('F.Cu', 'B.Cu'):
                raise ValueError('Footprint layer must be F.Cu or B.Cu')
            if board.GetLayerName(fp.GetLayer()) != edit['layer']:
                fp.Flip(fp.GetPosition(), False)
        if 'rotation' in edit:
            fp.SetOrientationDegrees(number(edit['rotation']))
        ref = fp.Reference()
        if 'showReference' in edit:
            ref.SetVisible(edit['showReference'])
        if 'referenceX' in edit or 'referenceY' in edit:
            p = ref.GetPosition()
            ref.SetPosition(point(edit.get('referenceX', pcb.ToMM(p.x)), edit.get('referenceY', pcb.ToMM(p.y))))
        if 'referenceSize' in edit:
            ref.SetTextSize(point(edit['referenceSize'], edit['referenceSize']))
            ref.SetTextThickness(pcb.FromMM(edit['referenceSize'] / 7))
        if 'referenceAngle' in edit:
            ref.SetTextAngle(pcb.EDA_ANGLE(edit['referenceAngle'], pcb.DEGREES_T))
    for item in params.get('texts', []):
        text = pcb.PCB_TEXT(board)
        text.SetText(item['text'])
        text.SetPosition(point(item['x'], item['y']))
        layer = board.GetLayerID(item.get('layer', 'F.SilkS'))
        if layer not in (pcb.F_SilkS, pcb.B_SilkS, pcb.F_Fab, pcb.B_Fab):
            raise ValueError('Text layer must be silk or fabrication')
        text.SetLayer(layer)
        text.SetMirrored(layer in (pcb.B_SilkS, pcb.B_Fab))
        size = number(item.get('size', 0.8), 0.1)
        text.SetTextSize(point(size, size))
        text.SetTextThickness(pcb.FromMM(number(item.get('thickness', 0.12), 0.01)))
        text.SetTextAngle(pcb.EDA_ANGLE(item.get('angle', 0), pcb.DEGREES_T))
        board.Add(text)


def copper_zones(board, params):
    nets = {n.GetNetname(): n for n in board.GetNetsByNetcode().values()}
    names = set()
    for item in params['zones']:
        if item['name'] in names:
            raise ValueError('Duplicate zone name in request')
        names.add(item['name'])
        if item['net'] not in nets or not item['net']:
            raise ValueError('Unknown zone net: ' + item['net'])
        layer = board.GetLayerID(item['layer'])
        if not pcb.IsCopperLayer(layer) or not board.IsLayerEnabled(layer):
            raise ValueError('Zone requires enabled copper layer')
        existing = [z for z in board.Zones() if z.GetZoneName() == item['name']]
        if existing and not item.get('replace'):
            raise ValueError('Zone name exists; explicitly set replace')
        for old in existing:
            board.Delete(old)
        zone = pcb.ZONE(board)
        zone.SetZoneName(item['name'])
        zone.SetLayer(layer)
        zone.SetNet(nets[item['net']])
        zone.SetLocalClearance(pcb.FromMM(number(item.get('clearance', 0.2), 0.01)))
        zone.SetMinThickness(pcb.FromMM(number(item.get('minThickness', 0.15), 0.01)))
        zone.SetThermalReliefGap(pcb.FromMM(number(item.get('thermalGap', 0.2), 0.01)))
        zone.SetThermalReliefSpokeWidth(pcb.FromMM(number(item.get('thermalSpokeWidth', 0.2), 0.01)))
        zone.SetPadConnection(pcb.ZONE_CONNECTION_FULL if item.get('connection') == 'solid' else pcb.ZONE_CONNECTION_THERMAL)
        zone.SetAssignedPriority(item.get('priority', 0))
        polygon = item['polygon']
        if len(polygon) < 3:
            raise ValueError('Zone polygon needs at least 3 points')
        area = sum(a['x'] * b['y'] - b['x'] * a['y'] for a, b in zip(polygon, polygon[1:] + polygon[:1]))
        if abs(area) < 0.00001:
            raise ValueError('Zone polygon has zero area')
        outline = zone.Outline()
        outline.NewOutline()
        for vertex in polygon:
            outline.Append(pcb.FromMM(number(vertex['x'])), pcb.FromMM(number(vertex['y'])))
        board.Add(zone)
    board.BuildConnectivity()
    pcb.ZONE_FILLER(board).Fill(board.Zones())


def main(command, params):
    if command == 'build_pcb':
        return build(params)
    filename = str(pathlib.Path(params['pcbPath']).resolve())
    if not pathlib.Path(filename).is_file() or pathlib.Path(filename).suffix.lower() != '.kicad_pcb':
        raise ValueError('Expected an existing .kicad_pcb file')
    board = pcb.LoadBoard(filename)
    if board is None:
        raise ValueError('KiCad could not read board')
    project_settings(board, filename)
    if command == 'inspect_pcb':
        return info(board)
    # Filled polygons describe the old geometry. KiCad can otherwise infer a
    # newly added via's net from a stale pour that has not cleared around it.
    # Mutations invalidate fills. DRC refills only its in-memory board;
    # fill_pcb_zones persists refreshed copper before viewing/exporting sources.
    if command in ('add_vias', 'add_tracks', 'update_pcb_layout', 'remove_pcb_items', 'import_ses'):
        for zone in board.Zones():
            zone.UnFill()
    if command == 'fill_pcb_zones':
        for zone in board.Zones():
            if not zone.GetIsRuleArea():
                zone.UnFill()
        board.BuildConnectivity()
        if not pcb.ZONE_FILLER(board).Fill(board.Zones()):
            raise RuntimeError('KiCad zone filling failed')
    elif command == 'setup_board':
        setup(board, params)
    elif command == 'configure_pcb':
        project_file, project = project_settings(board, filename, params)
        output = save(board, filename)
        temporary = project_file.with_suffix('.kicad_pro.tmp')
        temporary.write_text(json.dumps(project, indent=2) + '\n', encoding='utf-8')
        if project_file.exists():
            shutil.copy2(project_file, str(project_file) + '.mcp-backup')
        os.replace(temporary, project_file)
        return {**info(board), 'outputPath': output, 'projectPath': str(project_file), 'rules': project['board']['design_settings']['rules']}
    elif command == 'update_pcb_layout':
        layout(board, params)
    elif command == 'remove_pcb_items':
        requested = params['uuids']
        if len(set(requested)) != len(requested):
            raise ValueError('Duplicate item UUID')
        available = {item.m_Uuid.AsString(): item for item in [*board.GetTracks(), *board.GetDrawings(), *board.Zones()]}
        missing = set(requested) - available.keys()
        if missing:
            raise ValueError('Unknown or unsupported item UUIDs: ' + ', '.join(sorted(missing)))
        for uuid in requested:
            board.Delete(available[uuid])
    elif command == 'set_pcb_3d_models':
        fp = next((f for f in board.GetFootprints() if f.GetReference() == params['reference']), None)
        if fp is None:
            raise ValueError('Unknown footprint reference')
        models = []
        for item in params['models']:
            source = item['filename']
            resolved = source.replace('${KIPRJMOD}', str(pathlib.Path(filename).parent))
            if not pathlib.Path(resolved).is_absolute() or not pathlib.Path(resolved).is_file():
                raise ValueError('3D model must exist at an absolute or ${KIPRJMOD} path: ' + source)
            model = pcb.FP_3DMODEL()
            model.m_Filename = source.replace('\\', '/')
            for field, attr, default in [('offset', 'm_Offset', 0), ('rotation', 'm_Rotation', 0), ('scale', 'm_Scale', 1)]:
                vector = item.get(field, dict(x=default, y=default, z=default))
                values = [number(vector[axis]) for axis in ('x', 'y', 'z')]
                if field == 'scale' and min(values) <= 0:
                    raise ValueError('3D model scale must be positive')
                setattr(model, attr, pcb.VECTOR3D(*values))
            models.append(model)
        fp.Models().clear()
        for model in models:
            fp.Models().push_back(model)
    elif command == 'add_copper_zones':
        copper_zones(board, params)
    elif command == 'add_vias':
        nets = {n.GetNetname(): n for n in board.GetNetsByNetcode().values()}
        for item in params['vias']:
            if item['net'] not in nets or not item['net']:
                raise ValueError('Unknown via net: ' + item['net'])
            diameter, drill = number(item.get('diameter', 0.6), 0.1), number(item.get('drill', 0.3), 0.05)
            if diameter <= drill:
                raise ValueError('Via diameter must exceed drill diameter')
            via = pcb.PCB_VIA(board)
            via.SetPosition(point(item['x'], item['y']))
            via.SetViaType(pcb.VIATYPE_THROUGH)
            via.SetLayerPair(pcb.F_Cu, pcb.B_Cu)
            via.SetWidth(pcb.FromMM(diameter))
            via.SetDrill(pcb.FromMM(drill))
            via.SetNet(nets[item['net']])
            board.Add(via)
    elif command == 'export_dsn':
        output = pathlib.Path(params['outputPath']).resolve()
        output.parent.mkdir(parents=True, exist_ok=True)
        if output == pathlib.Path(filename):
            raise ValueError('Output must differ from source')
        if not pcb.ExportSpecctraDSN(board, str(output)) or not output.is_file():
            raise RuntimeError('KiCad DSN export failed')
        return {'outputPath': str(output), 'bytes': output.stat().st_size}
    elif command == 'import_ses':
        if not pathlib.Path(params['sesPath']).is_file():
            raise ValueError('SES file not found')
        if not pcb.ImportSpecctraSES(board, params['sesPath']):
            raise RuntimeError('KiCad SES import failed')
    elif command == 'add_tracks':
        nets = {n.GetNetname(): n for n in board.GetNetsByNetcode().values()}
        for segment in params['segments']:
            if segment['net'] not in nets or not segment['net']:
                raise ValueError(f'Unknown net: {segment["net"]}')
            layer = board.GetLayerID(segment.get('layer', 'F.Cu'))
            if not pcb.IsCopperLayer(layer) or not board.IsLayerEnabled(layer):
                raise ValueError('Track requires an enabled copper layer')
            track = pcb.PCB_TRACK(board)
            track.SetStart(point(segment['start']['x'], segment['start']['y']))
            track.SetEnd(point(segment['end']['x'], segment['end']['y']))
            track.SetWidth(pcb.FromMM(number(segment.get('width', 0.25), 0.01)))
            track.SetLayer(layer)
            track.SetNet(nets[segment['net']])
            board.Add(track)
    else:
        raise ValueError(f'Unknown file command: {command}')
    board.BuildConnectivity()
    output = save(board, params.get('outputPath', filename))
    return {**info(board), 'outputPath': output}


if __name__ == '__main__':
    try:
        request = json.load(sys.stdin)
        data = main(request['command'], request.get('params', {}))
        print(json.dumps({'success': True, 'data': data}))
    except Exception as error:
        print(json.dumps({'success': False, 'error': str(error)}))
