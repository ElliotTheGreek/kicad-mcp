/**
 * PCB Layout Tools
 *
 * Tools for component placement and board configuration via KiCad IPC API.
 *
 * IMPORTANT: All coordinates are in millimeters (mm).
 * Layer names must be valid KiCad layers (see KICAD_FORMAT_SPEC.md).
 */

import { ToolDefinition, ToolHandler } from './index.js';
import { getKiCadClient } from '../../integrations/kicad/index.js';
import { logger } from '../../utils/logger.js';
import {
  isValidLayer,
  isValidCoordinate,
  formatCoordinate,
  suggestLayerName,
  VALID_LAYERS,
} from '../../utils/kicad-validator.js';

// Tool: place_component
export const placeComponentTool: ToolDefinition = {
  name: 'place_component',
  description: 'Place or move a component to a specific position on the PCB',
  inputSchema: {
    type: 'object',
    properties: {
      reference: {
        type: 'string',
        description: 'Component reference designator (e.g., "R1", "U1", "C5")',
      },
      x: {
        type: 'number',
        description: 'X position in mm',
      },
      y: {
        type: 'number',
        description: 'Y position in mm',
      },
      rotation: {
        type: 'number',
        description: 'Rotation angle in degrees (0, 90, 180, 270)',
        default: 0,
      },
      layer: {
        type: 'string',
        description: 'Layer to place on ("F.Cu" for front, "B.Cu" for back)',
        default: 'F.Cu',
      },
    },
    required: ['reference', 'x', 'y'],
  },
};

export const placeComponentHandler: ToolHandler = async (args, context) => {
  const reference = args.reference as string;
  const x = args.x as number;
  const y = args.y as number;
  const rotation = (args.rotation as number) || 0;
  const layer = (args.layer as string) || 'F.Cu';

  if (!context.kicadConnected) {
    return {
      success: false,
      error: 'KiCad not connected. Please open a PCB in KiCad first.',
    };
  }

  // Validate coordinates (must be in mm, reasonable range)
  if (!isValidCoordinate(x) || !isValidCoordinate(y)) {
    return {
      success: false,
      error: `Invalid coordinates: (${x}, ${y}). Coordinates must be in mm within reasonable range.`,
      hint: 'KiCad uses millimeters. Typical board coordinates are 0-500mm.',
    };
  }

  // Validate layer name
  if (!isValidLayer(layer) || !['F.Cu', 'B.Cu'].includes(layer)) {
    const suggestion = suggestLayerName(layer);
    return {
      success: false,
      error: `Invalid layer name: "${layer}"`,
      hint: suggestion
        ? `Did you mean "${suggestion}"?`
        : `Valid layers: ${VALID_LAYERS.slice(0, 10).join(', ')}...`,
      validLayers: ['F.Cu', 'B.Cu', 'F.SilkS', 'B.SilkS', 'Edge.Cuts'],
    };
  }

  try {
    const client = getKiCadClient();
    const success = await client.placeComponent(reference, { x, y }, rotation, layer);

    if (success) {
      return {
        success: true,
        data: {
          message: `Component ${reference} placed at (${formatCoordinate(x)}, ${formatCoordinate(y)}) mm`,
          reference,
          position: { x: formatCoordinate(x), y: formatCoordinate(y) },
          rotation,
          layer,
        },
      };
    } else {
      return {
        success: false,
        error: `Failed to place component ${reference}`,
      };
    }
  } catch (error) {
    logger.error('Place component failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      success: false,
      error: `Failed to place component: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

// Tool: rotate_component
export const rotateComponentTool: ToolDefinition = {
  name: 'rotate_component',
  description: 'Rotate a component by a specified angle',
  inputSchema: {
    type: 'object',
    properties: {
      reference: {
        type: 'string',
        description: 'Component reference designator',
      },
      angle: {
        type: 'number',
        description: 'Rotation angle in degrees (positive = counterclockwise)',
      },
    },
    required: ['reference', 'angle'],
  },
};

export const rotateComponentHandler: ToolHandler = async (args, context) => {
  const reference = args.reference as string;
  const angle = args.angle as number;

  if (!context.kicadConnected) {
    return {
      success: false,
      error: 'KiCad not connected. Please open a PCB in KiCad first.',
    };
  }

  try {
    const client = getKiCadClient();
    const success = await client.rotateComponent(reference, angle);

    if (success) {
      return {
        success: true,
        data: {
          message: `Component ${reference} rotated by ${angle}°`,
          reference,
          angle,
        },
      };
    } else {
      return {
        success: false,
        error: `Failed to rotate component ${reference}`,
      };
    }
  } catch (error) {
    return {
      success: false,
      error: `Failed to rotate component: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

// Tool: get_components
export const getComponentsTool: ToolDefinition = {
  name: 'get_components',
  description: 'Get all components on the current PCB with their positions and properties',
  inputSchema: {
    type: 'object',
    properties: {
      filter: {
        type: 'string',
        description: 'Optional filter by reference prefix (e.g., "R" for resistors, "U" for ICs)',
      },
    },
  },
};

export const getComponentsHandler: ToolHandler = async (args, context) => {
  const filter = args.filter as string | undefined;

  if (!context.kicadConnected) {
    return {
      success: false,
      error: 'KiCad not connected. Please open a PCB in KiCad first.',
    };
  }

  try {
    const client = getKiCadClient();
    let components = await client.getComponents();

    if (filter) {
      components = components.filter((c) =>
        c.reference.toUpperCase().startsWith(filter.toUpperCase())
      );
    }

    return {
      success: true,
      data: {
        count: components.length,
        components: components.map((c) => ({
          reference: c.reference,
          value: c.value,
          footprint: c.footprint,
          position: c.position,
          rotation: c.rotation,
          layer: c.layer,
        })),
      },
    };
  } catch (error) {
    return {
      success: false,
      error: `Failed to get components: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

// Tool: get_board_info
export const getBoardInfoTool: ToolDefinition = {
  name: 'get_board_info',
  description: 'Get information about the current PCB (dimensions, layers, component count)',
  inputSchema: {
    type: 'object',
    properties: {},
  },
};

export const getBoardInfoHandler: ToolHandler = async (_args, context) => {
  if (!context.kicadConnected) {
    return {
      success: false,
      error: 'KiCad not connected. Please open a PCB in KiCad first.',
    };
  }

  try {
    const client = getKiCadClient();
    const info = await client.getBoardInfo();

    if (info) {
      return {
        success: true,
        data: {
          dimensions: {
            width: `${info.width} mm`,
            height: `${info.height} mm`,
          },
          layerCount: info.layerCount,
          componentCount: info.componentCount,
          netCount: info.netCount,
          trackCount: info.trackCount,
        },
      };
    } else {
      return {
        success: false,
        error: 'Failed to get board information',
      };
    }
  } catch (error) {
    return {
      success: false,
      error: `Failed to get board info: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

// Tool: get_nets
export const getNetsTool: ToolDefinition = {
  name: 'get_nets',
  description: 'Get all nets on the PCB with their connections',
  inputSchema: {
    type: 'object',
    properties: {
      filter: {
        type: 'string',
        description: 'Optional filter by net name pattern',
      },
    },
  },
};

export const getNetsHandler: ToolHandler = async (args, context) => {
  const filter = args.filter as string | undefined;

  if (!context.kicadConnected) {
    return {
      success: false,
      error: 'KiCad not connected. Please open a PCB in KiCad first.',
    };
  }

  try {
    const client = getKiCadClient();
    let nets = await client.getNets();

    if (filter) {
      const filterLower = filter.toLowerCase();
      nets = nets.filter((n) => n.name.toLowerCase().includes(filterLower));
    }

    return {
      success: true,
      data: {
        count: nets.length,
        nets: nets.slice(0, 50).map((n) => ({
          name: n.name,
          id: n.code,
          nodes: n.nodes,
          padCount: n.nodes.length,
        })),
        note: nets.length > 50 ? `Showing first 50 of ${nets.length} nets` : undefined,
      },
    };
  } catch (error) {
    return {
      success: false,
      error: `Failed to get nets: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

// Tool: auto_place_components
export const autoPlaceComponentsTool: ToolDefinition = {
  name: 'auto_place_components',
  description: 'Automatically arrange components on the PCB in a grid or clustered layout',
  inputSchema: {
    type: 'object',
    properties: {
      strategy: {
        type: 'string',
        enum: ['grid', 'clustered', 'functional'],
        description: 'Placement strategy: "grid", "clustered", or "functional"',
        default: 'grid',
      },
      startX: {
        type: 'number',
        description: 'Starting X position in mm',
        default: 10,
      },
      startY: {
        type: 'number',
        description: 'Starting Y position in mm',
        default: 10,
      },
      spacing: {
        type: 'number',
        description: 'Spacing between components in mm',
        default: 10,
      },
      maxWidth: {
        type: 'number',
        description: 'Maximum board width before wrapping to next row',
        default: 100,
      },
    },
  },
};

export const autoPlaceComponentsHandler: ToolHandler = async (args, context) => {
  const strategy = (args.strategy as string) || 'grid';
  const startX = (args.startX as number) ?? 10;
  const startY = (args.startY as number) ?? 10;
  const spacing = (args.spacing as number) ?? 10;
  const maxWidth = (args.maxWidth as number) ?? 100;

  if (!context.kicadConnected) {
    return {
      success: false,
      error: 'KiCad not connected. Please open a PCB in KiCad first.',
    };
  }

  // Validate starting coordinates
  if (!isValidCoordinate(startX) || !isValidCoordinate(startY)) {
    return {
      success: false,
      error: `Invalid starting coordinates: (${startX}, ${startY})`,
      hint: 'Coordinates must be in millimeters, typically 0-500mm range.',
    };
  }

  // Validate spacing
  if (spacing <= 0 || spacing > 100) {
    return {
      success: false,
      error: `Invalid spacing: ${spacing}mm`,
      hint: 'Spacing should be a positive value, typically 5-50mm for most components.',
    };
  }

  try {
    const client = getKiCadClient();
    let components = await client.getComponents();
    if (components.some(c => c.locked)) throw new Error('Unlock components before automatic placement');
    if (maxWidth < startX || !isValidCoordinate(maxWidth)) throw new Error('maxWidth must be a valid right boundary at or beyond startX');
    if (strategy === 'functional') {
      // Breadth-first order follows signal connectivity; shared supplies do not join every group.
      const adjacency = new Map(components.map(c => [c.reference, new Set<string>()]));
      for (const net of await client.getNets()) {
        if (!net.name || /(?:GND|VCC|VDD|VSS|VBUS|VBAT|\+\d+V)/i.test(net.name)) continue;
        const refs = [...new Set(net.nodes.map(n => n.reference))];
        for (const a of refs) for (const b of refs) if (a !== b) adjacency.get(a)?.add(b);
      }
      const ordered: typeof components = [];
      const seen = new Set<string>();
      for (const seed of components) {
        const queue = [seed.reference];
        while (queue.length) {
          const ref = queue.shift()!;
          if (seen.has(ref)) continue;
          seen.add(ref);
          const component = components.find(c => c.reference === ref);
          if (component) ordered.push(component);
          queue.push(...adjacency.get(ref) || []);
        }
      }
      components = ordered;
    }

    if (components.length === 0) {
      return {
        success: false,
        error: 'No components found on the board',
      };
    }

    // Group components by type for better organization
    const grouped: Record<string, typeof components> = {};
    for (const comp of components) {
      const prefix = comp.reference.replace(/\d+$/, '');
      if (!grouped[prefix]) {
        grouped[prefix] = [];
      }
      grouped[prefix].push(comp);
    }

    // Calculate placements - all coordinates in mm
    const placements: Array<{
      reference: string;
      x: string;
      y: string;
      success: boolean;
    }> = [];

    let currentX = startX;
    let currentY = startY;

    if (strategy === 'clustered') {
      // Place components by type in clusters
      for (const [, comps] of Object.entries(grouped)) {
        for (const comp of comps) {
          const success = await client.placeComponent(
            comp.reference,
            { x: currentX, y: currentY },
            comp.rotation,
            comp.layer
          );

          placements.push({
            reference: comp.reference,
            x: formatCoordinate(currentX),
            y: formatCoordinate(currentY),
            success,
          });

          currentX += spacing;
          if (currentX > maxWidth) {
            currentX = startX;
            currentY += spacing;
          }
        }
        // Add extra spacing between groups
        currentY += spacing / 2;
        currentX = startX;
      }
    } else {
      // Grid placement
      for (const comp of components) {
        const success = await client.placeComponent(
          comp.reference,
          { x: currentX, y: currentY },
          comp.rotation,
          comp.layer
        );

        placements.push({
          reference: comp.reference,
          x: formatCoordinate(currentX),
          y: formatCoordinate(currentY),
          success,
        });

        currentX += spacing;
        if (currentX > maxWidth) {
          currentX = startX;
          currentY += spacing;
        }
      }
    }

    const successCount = placements.filter((p) => p.success).length;

    return {
      success: true,
      data: {
        message: `Auto-placed ${successCount}/${components.length} components using ${strategy} strategy`,
        strategy,
        totalComponents: components.length,
        successfulPlacements: successCount,
        boardArea: {
          width: `${formatCoordinate(maxWidth)} mm`,
          height: `${formatCoordinate(currentY + spacing)} mm`,
        },
        placements: placements.slice(0, 20),
        note: placements.length > 20
          ? `Showing first 20 of ${placements.length} placements`
          : undefined,
        coordinateSystem: 'All coordinates in millimeters (mm)',
      },
    };
  } catch (error) {
    return {
      success: false,
      error: `Auto-placement failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

// Tool: align_components
export const alignComponentsTool: ToolDefinition = {
  name: 'align_components',
  description: 'Align multiple components horizontally or vertically',
  inputSchema: {
    type: 'object',
    properties: {
      references: {
        type: 'array',
        items: { type: 'string' },
        description: 'Array of component references to align (e.g., ["R1", "R2", "R3"])',
      },
      axis: {
        type: 'string',
        description: '"horizontal" or "vertical"',
      },
      position: {
        type: 'number',
        description: 'Position to align to (Y for horizontal, X for vertical) in mm',
      },
      spacing: {
        type: 'number',
        description: 'Spacing between components in mm (optional)',
      },
    },
    required: ['references', 'axis'],
  },
};

export const alignComponentsHandler: ToolHandler = async (args, context) => {
  const references = args.references as string[];
  const axis = args.axis as string;
  const position = args.position as number | undefined;
  const spacing = args.spacing as number | undefined;

  if (!context.kicadConnected) {
    return {
      success: false,
      error: 'KiCad not connected. Please open a PCB in KiCad first.',
    };
  }

  if (references.length < 2) {
    return {
      success: false,
      error: 'At least 2 components required for alignment',
    };
  }

  // Validate axis
  if (axis !== 'horizontal' && axis !== 'vertical') {
    return {
      success: false,
      error: `Invalid axis: "${axis}"`,
      hint: 'Use "horizontal" or "vertical"',
    };
  }

  // Validate position if provided
  if (position !== undefined && !isValidCoordinate(position)) {
    return {
      success: false,
      error: `Invalid alignment position: ${position}`,
      hint: 'Position must be in millimeters, typically 0-500mm range.',
    };
  }

  // Validate spacing if provided
  if (spacing !== undefined && (spacing <= 0 || spacing > 100)) {
    return {
      success: false,
      error: `Invalid spacing: ${spacing}mm`,
      hint: 'Spacing should be a positive value, typically 5-50mm.',
    };
  }

  try {
    const client = getKiCadClient();
    const components = await client.getComponents();

    // Find the selected components
    const selected = components.filter((c) =>
      references.includes(c.reference)
    );
    if (selected.some(c => c.locked)) throw new Error('Unlock selected components before alignment');

    if (selected.length !== references.length) {
      const found = selected.map((c) => c.reference);
      const missing = references.filter((r) => !found.includes(r));
      return {
        success: false,
        error: `Components not found: ${missing.join(', ')}`,
      };
    }

    // Calculate alignment position (in mm)
    let alignPosition = position;
    if (alignPosition === undefined) {
      // Use average position
      if (axis === 'horizontal') {
        alignPosition =
          selected.reduce((sum, c) => sum + c.position.y, 0) / selected.length;
      } else {
        alignPosition =
          selected.reduce((sum, c) => sum + c.position.x, 0) / selected.length;
      }
    }

    // Sort by current position for spacing
    const sorted = [...selected].sort((a, b) => {
      if (axis === 'horizontal') {
        return a.position.x - b.position.x;
      } else {
        return a.position.y - b.position.y;
      }
    });

    // Place components
    const placements: Array<{ reference: string; position: { x: string; y: string }; success: boolean }> = [];
    let offset = 0;

    for (const comp of sorted) {
      let newX = comp.position.x;
      let newY = comp.position.y;

      if (axis === 'horizontal') {
        newY = alignPosition;
        if (spacing) {
          newX = sorted[0].position.x + offset;
          offset += spacing;
        }
      } else {
        newX = alignPosition;
        if (spacing) {
          newY = sorted[0].position.y + offset;
          offset += spacing;
        }
      }

      const success = await client.placeComponent(
        comp.reference,
        { x: newX, y: newY },
        comp.rotation,
        comp.layer
      );

      placements.push({
        reference: comp.reference,
        position: { x: formatCoordinate(newX), y: formatCoordinate(newY) },
        success,
      });
    }

    return {
      success: true,
      data: {
        message: `Aligned ${references.length} components ${axis}ly at ${formatCoordinate(alignPosition)} mm`,
        axis,
        alignPosition: `${formatCoordinate(alignPosition)} mm`,
        spacing: spacing ? `${formatCoordinate(spacing)} mm` : undefined,
        placements,
        coordinateSystem: 'All coordinates in millimeters (mm)',
      },
    };
  } catch (error) {
    return {
      success: false,
      error: `Alignment failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};
