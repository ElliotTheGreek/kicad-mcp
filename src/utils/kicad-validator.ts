/**
 * KiCad File Format Validator
 *
 * Validates KiCad S-expression content against format rules to prevent
 * parse errors when opening files in KiCad.
 *
 * See KICAD_FORMAT_SPEC.md for full documentation.
 */

import { v4 as uuidv4, validate as uuidValidate } from 'uuid';

// ============================================================================
// Types
// ============================================================================

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  code: string;
  message: string;
  line?: number;
  suggestion?: string;
}

export interface ValidationWarning {
  code: string;
  message: string;
  line?: number;
}

// ============================================================================
// Constants
// ============================================================================

/**
 * Valid layer names in KiCad
 */
export const VALID_LAYERS = [
  // Copper layers
  'F.Cu', 'B.Cu',
  'In1.Cu', 'In2.Cu', 'In3.Cu', 'In4.Cu', 'In5.Cu', 'In6.Cu',
  'In7.Cu', 'In8.Cu', 'In9.Cu', 'In10.Cu', 'In11.Cu', 'In12.Cu',
  'In13.Cu', 'In14.Cu', 'In15.Cu', 'In16.Cu', 'In17.Cu', 'In18.Cu',
  'In19.Cu', 'In20.Cu', 'In21.Cu', 'In22.Cu', 'In23.Cu', 'In24.Cu',
  'In25.Cu', 'In26.Cu', 'In27.Cu', 'In28.Cu', 'In29.Cu', 'In30.Cu',
  // Silkscreen
  'F.SilkS', 'B.SilkS',
  // Mask
  'F.Mask', 'B.Mask',
  // Paste
  'F.Paste', 'B.Paste',
  // Adhesive
  'F.Adhes', 'B.Adhes',
  // Courtyard
  'F.CrtYd', 'B.CrtYd',
  // Fabrication
  'F.Fab', 'B.Fab',
  // Mechanical
  'Edge.Cuts', 'Margin',
  // User layers
  'Dwgs.User', 'Cmts.User', 'Eco1.User', 'Eco2.User',
] as const;

export type ValidLayer = typeof VALID_LAYERS[number];

/**
 * Valid justify values for text elements
 * NOTE: 'center' is NOT valid in KiCad!
 */
export const VALID_JUSTIFY_VALUES = ['left', 'right', 'top', 'bottom', 'mirror'] as const;

export type ValidJustify = typeof VALID_JUSTIFY_VALUES[number];

/**
 * Invalid comment patterns that will cause parse errors
 */
const COMMENT_PATTERNS = [
  /^\s*;;/,        // Lisp-style comments
  /^\s*\/\//,      // C++ style comments
  /^\s*#(?!PWR)/,  // Shell/Python comments (but not #PWR power symbols)
  /\/\*[\s\S]*?\*\//, // C-style block comments
];

/**
 * Standard power net names
 */
export const STANDARD_POWER_NETS = [
  '+5V', '+3V3', '+3.3V', '+12V', '+9V', '+24V', '+48V',
  '-5V', '-12V', '-9V', '-24V',
  'VCC', 'VDD', 'V+', 'VBUS', 'VBAT',
  'GND', 'GNDA', 'GNDPWR', 'GNDREF', 'AGND', 'DGND',
  'VSS', 'VEE', 'V-',
] as const;

// ============================================================================
// UUID Functions
// ============================================================================

/**
 * Generate a valid KiCad UUID
 */
export function generateUUID(): string {
  return uuidv4();
}

/**
 * Validate UUID format (8-4-4-4-12 hex)
 */
export function isValidUUID(uuid: string): boolean {
  return uuidValidate(uuid);
}

/**
 * Check for duplicate UUIDs in content
 */
export function findDuplicateUUIDs(content: string): string[] {
  const uuidRegex = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
  const uuids = content.match(uuidRegex) || [];
  const seen = new Set<string>();
  const duplicates: string[] = [];

  for (const uuid of uuids) {
    const lower = uuid.toLowerCase();
    if (seen.has(lower)) {
      duplicates.push(lower);
    }
    seen.add(lower);
  }

  return [...new Set(duplicates)];
}

// ============================================================================
// Layer Functions
// ============================================================================

/**
 * Check if a layer name is valid
 */
export function isValidLayer(layer: string): layer is ValidLayer {
  return VALID_LAYERS.includes(layer as ValidLayer);
}

/**
 * Get suggested layer name for common mistakes
 */
export function suggestLayerName(invalidLayer: string): string | null {
  const suggestions: Record<string, string> = {
    'top': 'F.Cu',
    'bottom': 'B.Cu',
    'front': 'F.Cu',
    'back': 'B.Cu',
    'f.cu': 'F.Cu',
    'b.cu': 'B.Cu',
    'silkscreen': 'F.SilkS',
    'silk': 'F.SilkS',
    'outline': 'Edge.Cuts',
    'edge': 'Edge.Cuts',
    'board': 'Edge.Cuts',
  };

  return suggestions[invalidLayer.toLowerCase()] || null;
}

// ============================================================================
// Text/Justify Functions
// ============================================================================

/**
 * Check if a justify value is valid
 */
export function isValidJustify(value: string): value is ValidJustify {
  return VALID_JUSTIFY_VALUES.includes(value as ValidJustify);
}

/**
 * Find invalid justify values in content
 */
export function findInvalidJustify(content: string): { line: number; value: string }[] {
  const results: { line: number; value: string }[] = [];
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const justifyMatch = line.match(/\(justify\s+([^)]+)\)/);

    if (justifyMatch) {
      const values = justifyMatch[1].trim().split(/\s+/);
      for (const value of values) {
        if (value && !isValidJustify(value)) {
          results.push({ line: i + 1, value });
        }
      }
    }
  }

  return results;
}

// ============================================================================
// Comment Detection
// ============================================================================

/**
 * Find lines containing invalid comments
 */
export function findComments(content: string): { line: number; text: string }[] {
  const results: { line: number; text: string }[] = [];
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    for (const pattern of COMMENT_PATTERNS) {
      if (pattern.test(line)) {
        results.push({ line: i + 1, text: line.trim() });
        break;
      }
    }
  }

  return results;
}

// ============================================================================
// PCB-Specific Validation
// ============================================================================

/**
 * Find gr_rect elements on Edge.Cuts layer (invalid for board outline)
 * Board outlines MUST use gr_line segments, not gr_rect
 */
export function findGrRectOnEdgeCuts(content: string): { line: number; text: string }[] {
  const results: { line: number; text: string }[] = [];
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Match gr_rect with Edge.Cuts layer
    if (line.includes('gr_rect') && line.includes('Edge.Cuts')) {
      results.push({ line: i + 1, text: line.trim() });
    }
  }

  return results;
}

/**
 * Find fp_rect and fp_circle elements missing the required fill parameter
 */
export function findMissingFillParameter(content: string): { line: number; element: string }[] {
  const results: { line: number; element: string }[] = [];
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check for fp_rect without fill
    if (line.includes('fp_rect') && !line.includes('(fill')) {
      results.push({ line: i + 1, element: 'fp_rect' });
    }

    // Check for fp_circle without fill
    if (line.includes('fp_circle') && !line.includes('(fill')) {
      results.push({ line: i + 1, element: 'fp_circle' });
    }
  }

  return results;
}

// ============================================================================
// String Escaping
// ============================================================================

/**
 * Escape a string for KiCad S-expression format
 */
export function escapeKicadString(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');
}

/**
 * Check if a string needs quoting
 */
export function needsQuoting(str: string): boolean {
  // Needs quotes if contains spaces, special chars, or is empty
  return /[\s"\\()]/.test(str) || str.length === 0;
}

/**
 * Quote a string if necessary
 */
export function quoteIfNeeded(str: string): string {
  if (needsQuoting(str)) {
    return `"${escapeKicadString(str)}"`;
  }
  return str;
}

// ============================================================================
// Net Name Validation
// ============================================================================

/**
 * Validate a net name
 */
export function isValidNetName(name: string): boolean {
  // Empty net is valid (unconnected)
  if (name === '') return true;

  // Standard power nets are always valid
  if (STANDARD_POWER_NETS.includes(name as typeof STANDARD_POWER_NETS[number])) {
    return true;
  }

  // Valid characters: alphanumeric, underscore, hyphen, plus, minus, forward slash, dot
  // Must not start with a number (unless it's a power net like +5V)
  const validPattern = /^[+\-]?[A-Za-z_/][A-Za-z0-9_\-+/.]*$/;
  const autoNetPattern = /^Net-\([A-Za-z0-9]+-Pad\d+\)$/;

  return validPattern.test(name) || autoNetPattern.test(name);
}

/**
 * Sanitize a net name to make it valid
 */
export function sanitizeNetName(name: string): string {
  // Replace invalid characters with underscores
  let sanitized = name.replace(/[^A-Za-z0-9_\-+/.]/g, '_');

  // Ensure it doesn't start with a number (unless power net)
  if (/^[0-9]/.test(sanitized) && !/^[+\-]/.test(name)) {
    sanitized = '_' + sanitized;
  }

  return sanitized;
}

// ============================================================================
// Coordinate Validation
// ============================================================================

/**
 * Validate coordinates are reasonable (in mm)
 */
export function isValidCoordinate(value: number): boolean {
  // KiCad supports coordinates roughly within +/- 2000mm
  return !isNaN(value) && isFinite(value) && Math.abs(value) < 5000;
}

/**
 * Format a coordinate value for KiCad (2 decimal places)
 */
export function formatCoordinate(value: number): string {
  return value.toFixed(2);
}

// ============================================================================
// Full Content Validation
// ============================================================================

/**
 * Validate complete KiCad file content
 */
export function validateKicadContent(
  content: string,
  fileType: 'schematic' | 'pcb' | 'project'
): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];

  // Check for comments (ERROR - will cause parse failure)
  const comments = findComments(content);
  for (const comment of comments) {
    errors.push({
      code: 'INVALID_COMMENT',
      message: `Line ${comment.line}: Comments are not allowed in KiCad files`,
      line: comment.line,
      suggestion: 'Remove the comment or use (comment ...) property in title_block',
    });
  }

  // Check for invalid justify values (ERROR)
  const invalidJustify = findInvalidJustify(content);
  for (const item of invalidJustify) {
    errors.push({
      code: 'INVALID_JUSTIFY',
      message: `Line ${item.line}: Invalid justify value "${item.value}"`,
      line: item.line,
      suggestion: `Use one of: ${VALID_JUSTIFY_VALUES.join(', ')} or omit for default`,
    });
  }

  // Check for duplicate UUIDs (ERROR)
  const duplicateUUIDs = findDuplicateUUIDs(content);
  for (const uuid of duplicateUUIDs) {
    errors.push({
      code: 'DUPLICATE_UUID',
      message: `Duplicate UUID found: ${uuid}`,
      suggestion: 'Each element must have a unique UUID',
    });
  }

  // Check for invalid UUIDs (ERROR)
  const uuidMatches = content.match(/\(uuid\s+"([^"]+)"\)/g) || [];
  for (const match of uuidMatches) {
    const uuidMatch = match.match(/"([^"]+)"/);
    if (uuidMatch && !isValidUUID(uuidMatch[1])) {
      errors.push({
        code: 'INVALID_UUID',
        message: `Invalid UUID format: ${uuidMatch[1]}`,
        suggestion: 'Use 8-4-4-4-12 hexadecimal format',
      });
    }
  }

  // Check for invalid layer names (WARNING for schematic, ERROR for PCB)
  const layerMatches = content.match(/\(layer\s+"([^"]+)"\)/g) || [];
  for (const match of layerMatches) {
    const layerMatch = match.match(/"([^"]+)"/);
    if (layerMatch && !isValidLayer(layerMatch[1])) {
      const suggestion = suggestLayerName(layerMatch[1]);
      if (fileType === 'pcb') {
        errors.push({
          code: 'INVALID_LAYER',
          message: `Invalid layer name: "${layerMatch[1]}"`,
          suggestion: suggestion ? `Did you mean "${suggestion}"?` : `Valid layers: F.Cu, B.Cu, F.SilkS, etc.`,
        });
      } else {
        warnings.push({
          code: 'INVALID_LAYER',
          message: `Possibly invalid layer name: "${layerMatch[1]}"`,
        });
      }
    }
  }

  // Check version header exists
  if (fileType === 'schematic' && !content.includes('(kicad_sch')) {
    errors.push({
      code: 'MISSING_HEADER',
      message: 'Missing schematic header (kicad_sch)',
      suggestion: 'File must start with (kicad_sch (version ...) ...)',
    });
  }

  if (fileType === 'pcb' && !content.includes('(kicad_pcb')) {
    errors.push({
      code: 'MISSING_HEADER',
      message: 'Missing PCB header (kicad_pcb)',
      suggestion: 'File must start with (kicad_pcb (version ...) ...)',
    });
  }

  // PCB-specific checks
  if (fileType === 'pcb') {
    // Check for gr_rect on Edge.Cuts (ERROR - board outline must use gr_line)
    const grRectOnEdgeCuts = findGrRectOnEdgeCuts(content);
    for (const item of grRectOnEdgeCuts) {
      errors.push({
        code: 'INVALID_BOARD_OUTLINE',
        message: `Line ${item.line}: gr_rect on Edge.Cuts is not valid for board outlines`,
        line: item.line,
        suggestion: 'Use gr_line segments to define board outline, not gr_rect',
      });
    }

    // Check for fp_rect/fp_circle without fill parameter (ERROR)
    const missingFill = findMissingFillParameter(content);
    for (const item of missingFill) {
      errors.push({
        code: 'MISSING_FILL_PARAMETER',
        message: `Line ${item.line}: ${item.element} is missing required (fill) parameter`,
        line: item.line,
        suggestion: 'Add (fill none) or (fill solid) to the element',
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// ============================================================================
// Builder Helpers
// ============================================================================

/**
 * Build a property element
 */
export function buildProperty(
  name: string,
  value: string,
  x: number,
  y: number,
  options?: {
    rotation?: number;
    hide?: boolean;
    fontSize?: number;
  }
): string {
  const rotation = options?.rotation ?? 0;
  const fontSize = options?.fontSize ?? 1.27;
  const hideStr = options?.hide ? ' hide' : '';

  return `    (property "${escapeKicadString(name)}" "${escapeKicadString(value)}"
      (at ${formatCoordinate(x)} ${formatCoordinate(y)} ${rotation})
      (effects (font (size ${fontSize} ${fontSize}))${hideStr})
    )`;
}

/**
 * Build a text element (gr_text for PCB)
 */
export function buildGrText(
  text: string,
  x: number,
  y: number,
  layer: ValidLayer,
  options?: {
    rotation?: number;
    fontSize?: number;
    thickness?: number;
    justify?: ValidJustify;
  }
): string {
  const rotation = options?.rotation ?? 0;
  const fontSize = options?.fontSize ?? 1.0;
  const thickness = options?.thickness ?? 0.15;
  const justifyStr = options?.justify ? ` (justify ${options.justify})` : '';

  return `  (gr_text "${escapeKicadString(text)}"
    (at ${formatCoordinate(x)} ${formatCoordinate(y)} ${rotation})
    (layer "${layer}")
    (uuid "${generateUUID()}")
    (effects (font (size ${fontSize} ${fontSize}) (thickness ${thickness}))${justifyStr})
  )`;
}

/**
 * Build a wire element for schematic
 */
export function buildWire(
  startX: number,
  startY: number,
  endX: number,
  endY: number
): string {
  return `  (wire (pts
      (xy ${formatCoordinate(startX)} ${formatCoordinate(startY)})
      (xy ${formatCoordinate(endX)} ${formatCoordinate(endY)})
    )
    (stroke (width 0) (type default))
    (uuid "${generateUUID()}")
  )`;
}

/**
 * Build a PCB track segment
 */
export function buildTrack(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  layer: ValidLayer,
  netId: number,
  width: number = 0.25
): string {
  return `  (segment
    (start ${formatCoordinate(startX)} ${formatCoordinate(startY)})
    (end ${formatCoordinate(endX)} ${formatCoordinate(endY)})
    (width ${width})
    (layer "${layer}")
    (net ${netId})
    (uuid "${generateUUID()}")
  )`;
}

/**
 * Build a via
 */
export function buildVia(
  x: number,
  y: number,
  netId: number,
  options?: {
    size?: number;
    drill?: number;
    layers?: [ValidLayer, ValidLayer];
  }
): string {
  const size = options?.size ?? 0.8;
  const drill = options?.drill ?? 0.4;
  const layers = options?.layers ?? ['F.Cu', 'B.Cu'];

  return `  (via
    (at ${formatCoordinate(x)} ${formatCoordinate(y)})
    (size ${size})
    (drill ${drill})
    (layers "${layers[0]}" "${layers[1]}")
    (net ${netId})
    (uuid "${generateUUID()}")
  )`;
}

/**
 * Build board outline (Edge.Cuts rectangle)
 * NOTE: Board outlines MUST use gr_line segments, NOT gr_rect!
 */
export function buildBoardOutline(
  width: number,
  height: number,
  originX: number = 0,
  originY: number = 0
): string {
  const lines = [
    `  (gr_line (start ${formatCoordinate(originX)} ${formatCoordinate(originY)}) (end ${formatCoordinate(originX + width)} ${formatCoordinate(originY)}) (layer "Edge.Cuts") (stroke (width 0.1) (type default)) (uuid "${generateUUID()}"))`,
    `  (gr_line (start ${formatCoordinate(originX + width)} ${formatCoordinate(originY)}) (end ${formatCoordinate(originX + width)} ${formatCoordinate(originY + height)}) (layer "Edge.Cuts") (stroke (width 0.1) (type default)) (uuid "${generateUUID()}"))`,
    `  (gr_line (start ${formatCoordinate(originX + width)} ${formatCoordinate(originY + height)}) (end ${formatCoordinate(originX)} ${formatCoordinate(originY + height)}) (layer "Edge.Cuts") (stroke (width 0.1) (type default)) (uuid "${generateUUID()}"))`,
    `  (gr_line (start ${formatCoordinate(originX)} ${formatCoordinate(originY + height)}) (end ${formatCoordinate(originX)} ${formatCoordinate(originY)}) (layer "Edge.Cuts") (stroke (width 0.1) (type default)) (uuid "${generateUUID()}"))`,
  ];

  return lines.join('\n');
}

/**
 * Build a footprint rectangle (fp_rect)
 * IMPORTANT: Always includes required (fill) parameter
 */
export function buildFpRect(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  layer: ValidLayer,
  options?: {
    strokeWidth?: number;
    fill?: 'none' | 'solid';
  }
): string {
  const strokeWidth = options?.strokeWidth ?? 0.12;
  const fill = options?.fill ?? 'none';

  return `    (fp_rect (start ${formatCoordinate(startX)} ${formatCoordinate(startY)}) (end ${formatCoordinate(endX)} ${formatCoordinate(endY)}) (layer "${layer}") (stroke (width ${strokeWidth}) (type default)) (fill ${fill}) (uuid "${generateUUID()}"))`;
}

/**
 * Build a footprint circle (fp_circle)
 * IMPORTANT: Always includes required (fill) parameter
 */
export function buildFpCircle(
  centerX: number,
  centerY: number,
  radius: number,
  layer: ValidLayer,
  options?: {
    strokeWidth?: number;
    fill?: 'none' | 'solid';
  }
): string {
  const strokeWidth = options?.strokeWidth ?? 0.12;
  const fill = options?.fill ?? 'none';
  // KiCad uses (center x y) (end x y) where end defines a point on the circle
  const endX = centerX + radius;
  const endY = centerY;

  return `    (fp_circle (center ${formatCoordinate(centerX)} ${formatCoordinate(centerY)}) (end ${formatCoordinate(endX)} ${formatCoordinate(endY)}) (layer "${layer}") (stroke (width ${strokeWidth}) (type default)) (fill ${fill}) (uuid "${generateUUID()}"))`;
}

// ============================================================================
// Export
// ============================================================================

export default {
  // UUID functions
  generateUUID,
  isValidUUID,
  findDuplicateUUIDs,

  // Layer functions
  isValidLayer,
  suggestLayerName,
  VALID_LAYERS,

  // Justify functions
  isValidJustify,
  findInvalidJustify,
  VALID_JUSTIFY_VALUES,

  // Comment detection
  findComments,

  // PCB-specific validation
  findGrRectOnEdgeCuts,
  findMissingFillParameter,

  // String functions
  escapeKicadString,
  needsQuoting,
  quoteIfNeeded,

  // Net validation
  isValidNetName,
  sanitizeNetName,
  STANDARD_POWER_NETS,

  // Coordinate functions
  isValidCoordinate,
  formatCoordinate,

  // Full validation
  validateKicadContent,

  // Builder helpers
  buildProperty,
  buildGrText,
  buildWire,
  buildTrack,
  buildVia,
  buildBoardOutline,
  buildFpRect,
  buildFpCircle,
};
