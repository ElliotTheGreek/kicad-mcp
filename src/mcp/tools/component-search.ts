/**
 * Component Search Tools
 *
 * Tools for searching electronic components via Nexar/Octopart API.
 */

import { ToolDefinition, ToolHandler } from './index.js';
import { getNexarClient } from '../../integrations/nexar/index.js';
import { logger } from '../../utils/logger.js';

// Tool: search_components
export const searchComponentsTool: ToolDefinition = {
  name: 'search_components',
  description: 'Search for electronic components using the Nexar/Octopart API. Returns parts with specifications, pricing, and availability.',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Search query (e.g., "3.3V voltage regulator", "100nF capacitor 0805", "STM32F4")',
      },
      manufacturer: {
        type: 'string',
        description: 'Filter by manufacturer name (optional)',
      },
      inStock: {
        type: 'boolean',
        description: 'Only show parts that are in stock',
        default: true,
      },
      limit: {
        type: 'number',
        description: 'Maximum number of results (1-20)',
        default: 10,
      },
    },
    required: ['query'],
  },
};

export const searchComponentsHandler: ToolHandler = async (args, _context) => {
  const query = args.query as string;
  const inStock = (args.inStock as boolean) ?? true;
  const limit = Math.min(Math.max((args.limit as number) || 10, 1), 20);

  const client = getNexarClient();

  if (!client.isConfigured()) {
    return {
      success: false,
      error: 'Nexar API not configured. Please set NEXAR_CLIENT_ID and NEXAR_CLIENT_SECRET in your environment.',
    };
  }

  try {
    const result = await client.searchParts({
      query,
      limit,
      filters: { inStock },
    });

    if (result.results.length === 0) {
      return {
        success: true,
        data: {
          message: `No components found for "${query}"`,
          query,
          hits: 0,
          results: [],
        },
      };
    }

    // Format results for display
    const formattedResults = result.results.map((part) => ({
      id: part.id,
      mpn: part.mpn,
      manufacturer: part.manufacturer.name,
      description: part.shortDescription,
      category: part.category?.name,
      price: part.medianPrice1000
        ? `${part.medianPrice1000.currency} ${part.medianPrice1000.price.toFixed(4)} (1000+)`
        : 'N/A',
      inStock: part.sellers?.some((s) => s.offers?.some((o) => o.inventoryLevel > 0)) || false,
      datasheet: part.bestDatasheet?.url,
    }));

    return {
      success: true,
      data: {
        query,
        hits: result.hits,
        returned: result.results.length,
        results: formattedResults,
      },
    };
  } catch (error) {
    logger.error('Component search failed', {
      query,
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      success: false,
      error: `Search failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

// Tool: search_by_mpn
export const searchByMpnTool: ToolDefinition = {
  name: 'search_by_mpn',
  description: 'Search for a component by exact Manufacturer Part Number (MPN). Returns detailed specifications and availability.',
  inputSchema: {
    type: 'object',
    properties: {
      mpn: {
        type: 'string',
        description: 'Manufacturer Part Number (e.g., "LM7805CT", "STM32F103C8T6", "TPS73633DBV")',
      },
    },
    required: ['mpn'],
  },
};

export const searchByMpnHandler: ToolHandler = async (args, _context) => {
  const mpn = args.mpn as string;

  const client = getNexarClient();

  if (!client.isConfigured()) {
    return {
      success: false,
      error: 'Nexar API not configured. Please set NEXAR_CLIENT_ID and NEXAR_CLIENT_SECRET in your environment.',
    };
  }

  try {
    const parts = await client.searchByMpn(mpn);

    if (parts.length === 0) {
      return {
        success: true,
        data: {
          message: `No component found with MPN "${mpn}"`,
          mpn,
          result: null,
        },
      };
    }

    const part = parts[0];

    // Get detailed specs
    const specs = part.specs?.map((s) => ({
      name: s.attribute.name,
      value: s.displayValue,
      group: s.attribute.group,
    })) || [];

    // Get best prices
    const offers: Array<{
      seller: string;
      sku: string;
      stock: number;
      price: string;
    }> = [];

    for (const seller of part.sellers || []) {
      for (const offer of seller.offers || []) {
        if (offer.inventoryLevel > 0 && offer.prices.length > 0) {
          offers.push({
            seller: seller.company.name,
            sku: offer.sku,
            stock: offer.inventoryLevel,
            price: `${offer.prices[0].currency} ${offer.prices[0].price.toFixed(4)} @ ${offer.prices[0].quantity}+`,
          });
        }
      }
    }

    return {
      success: true,
      data: {
        mpn,
        found: true,
        part: {
          id: part.id,
          mpn: part.mpn,
          manufacturer: part.manufacturer.name,
          description: part.shortDescription,
          category: part.category?.name,
          datasheet: part.bestDatasheet?.url,
          specs: specs.slice(0, 15), // Limit specs
          availability: offers.slice(0, 5), // Top 5 offers
        },
      },
    };
  } catch (error) {
    logger.error('MPN search failed', {
      mpn,
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      success: false,
      error: `Search failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

// Tool: get_component_details
export const getComponentDetailsTool: ToolDefinition = {
  name: 'get_component_details',
  description: 'Get detailed information about a component including full specifications, all sellers, and pricing tiers.',
  inputSchema: {
    type: 'object',
    properties: {
      partId: {
        type: 'string',
        description: 'Part ID from a previous search result',
      },
    },
    required: ['partId'],
  },
};

export const getComponentDetailsHandler: ToolHandler = async (args, _context) => {
  const partId = args.partId as string;

  const client = getNexarClient();

  if (!client.isConfigured()) {
    return {
      success: false,
      error: 'Nexar API not configured.',
    };
  }

  try {
    const part = await client.getPartDetails(partId);

    if (!part) {
      return {
        success: false,
        error: `Part not found: ${partId}`,
      };
    }

    return {
      success: true,
      data: {
        summary: client.formatPartSummary(part),
        part: {
          id: part.id,
          mpn: part.mpn,
          manufacturer: part.manufacturer,
          description: part.shortDescription,
          category: part.category,
          specs: part.specs,
          sellers: part.sellers?.slice(0, 10),
          datasheet: part.bestDatasheet,
          images: part.images?.slice(0, 3),
        },
      },
    };
  } catch (error) {
    return {
      success: false,
      error: `Failed to get details: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};
