/**
 * Nexar/Octopart GraphQL API Client
 *
 * Provides access to component search, specifications, pricing,
 * and CAD model downloads via the Nexar API (which includes Octopart).
 */

import { GraphQLClient } from 'graphql-request';
import { logger } from '../../utils/logger.js';
import { getConfig } from '../../config.js';
import type {
  NexarConfig,
  NexarAuthToken,
  Part,
  PartSearchResult,
  PartSearchParams,
  CadModel,
} from '../../types/nexar.js';

// GraphQL Queries
const SEARCH_MPN_QUERY = `
  query SearchByMpn($mpn: String!) {
    supSearchMpn(q: $mpn, limit: 10) {
      results {
        part {
          id
          mpn
          name
          manufacturer {
            id
            name
            homepageUrl
          }
          shortDescription
          category {
            id
            name
            path
          }
          specs {
            attribute {
              id
              name
              shortname
              group
            }
            displayValue
          }
          sellers(authorizedOnly: false) {
            company {
              id
              name
              homepageUrl
            }
            offers {
              id
              sku
              inventoryLevel
              moq
              packaging
              prices {
                quantity
                price
                currency
              }
              clickUrl
            }
          }
          bestDatasheet {
            url
            pageCount
          }
          medianPrice1000 {
            price
            currency
          }
        }
      }
    }
  }
`;

const SEARCH_PARTS_QUERY = `
  query SearchParts($query: String!, $limit: Int!, $inStock: Boolean) {
    supSearch(
      q: $query
      limit: $limit
      inStockOnly: $inStock
    ) {
      hits
      results {
        part {
          id
          mpn
          name
          manufacturer {
            id
            name
            homepageUrl
          }
          shortDescription
          category {
            id
            name
            path
          }
          specs {
            attribute {
              id
              name
              shortname
              group
            }
            displayValue
          }
          sellers(authorizedOnly: false) {
            company {
              id
              name
              homepageUrl
            }
            offers {
              id
              sku
              inventoryLevel
              moq
              packaging
              prices {
                quantity
                price
                currency
              }
              clickUrl
            }
          }
          bestDatasheet {
            url
            pageCount
          }
          medianPrice1000 {
            price
            currency
          }
        }
      }
    }
  }
`;

const GET_PART_DETAILS_QUERY = `
  query GetPartDetails($id: String!) {
    supParts(ids: [$id]) {
      id
      mpn
      name
      manufacturer {
        id
        name
        homepageUrl
      }
      shortDescription
      descriptions {
        text
        creditString
        creditUrl
      }
      category {
        id
        name
        path
        ancestorIds
      }
      specs {
        attribute {
          id
          name
          shortname
          group
        }
        displayValue
        value
        units
      }
      sellers(authorizedOnly: false) {
        company {
          id
          name
          homepageUrl
        }
        country
        offers {
          id
          sku
          inventoryLevel
          moq
          packaging
          prices {
            quantity
            price
            currency
            convertedPrice
            convertedCurrency
          }
          clickUrl
          updated
        }
      }
      bestDatasheet {
        url
        sourceUrl
        creditString
        creditUrl
        pageCount
      }
      images {
        url
        creditString
        creditUrl
      }
      medianPrice1000 {
        quantity
        price
        currency
      }
    }
  }
`;

export class NexarClient {
  private client: GraphQLClient;
  private token: NexarAuthToken | null = null;
  private config: NexarConfig;
  private tokenRefreshTimer: NodeJS.Timeout | null = null;

  constructor() {
    const appConfig = getConfig();

    this.config = {
      clientId: appConfig.nexar.clientId || '',
      clientSecret: appConfig.nexar.clientSecret || '',
      baseUrl: appConfig.nexar.apiUrl,
      tokenUrl: appConfig.nexar.tokenUrl,
    };

    this.client = new GraphQLClient(this.config.baseUrl);
  }

  /**
   * Check if the client is configured with credentials
   */
  isConfigured(): boolean {
    return !!(this.config.clientId && this.config.clientSecret);
  }

  /**
   * Authenticate with Nexar using OAuth2 Client Credentials flow
   */
  async authenticate(): Promise<boolean> {
    if (!this.isConfigured()) {
      logger.warn('Nexar API not configured - missing client ID or secret');
      return false;
    }

    try {
      logger.info('Authenticating with Nexar API');

      const response = await fetch(this.config.tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.error('Nexar authentication failed', {
          status: response.status,
          error: errorText,
        });
        return false;
      }

      const data = await response.json();

      this.token = {
        accessToken: data.access_token,
        tokenType: data.token_type,
        expiresIn: data.expires_in,
        expiresAt: new Date(Date.now() + data.expires_in * 1000),
      };

      // Set authorization header
      this.client.setHeader('Authorization', `Bearer ${this.token.accessToken}`);

      // Schedule token refresh before expiry
      this.scheduleTokenRefresh();

      logger.info('Nexar authentication successful', {
        expiresIn: data.expires_in,
      });

      return true;
    } catch (error) {
      logger.error('Nexar authentication error', {
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }

  /**
   * Schedule token refresh before expiry
   */
  private scheduleTokenRefresh(): void {
    if (this.tokenRefreshTimer) {
      clearTimeout(this.tokenRefreshTimer);
    }

    if (this.token) {
      // Refresh 5 minutes before expiry
      const refreshIn = Math.max(0, this.token.expiresIn - 300) * 1000;

      this.tokenRefreshTimer = setTimeout(() => {
        logger.info('Refreshing Nexar token');
        this.authenticate();
      }, refreshIn);
    }
  }

  /**
   * Ensure we have a valid token
   */
  private async ensureAuthenticated(): Promise<void> {
    if (!this.token || this.token.expiresAt <= new Date()) {
      const success = await this.authenticate();
      if (!success) {
        throw new Error('Failed to authenticate with Nexar API');
      }
    }
  }

  /**
   * Search for parts by MPN (Manufacturer Part Number)
   */
  async searchByMpn(mpn: string): Promise<Part[]> {
    await this.ensureAuthenticated();

    try {
      logger.info('Searching Nexar by MPN', { mpn });

      const data = await this.client.request<{
        supSearchMpn: { results: Array<{ part: Part }> };
      }>(SEARCH_MPN_QUERY, { mpn });

      const parts = data.supSearchMpn.results.map((r) => r.part);

      logger.info('MPN search completed', { mpn, resultCount: parts.length });

      return parts;
    } catch (error) {
      logger.error('MPN search failed', {
        mpn,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Search for parts with a general query
   */
  async searchParts(params: PartSearchParams): Promise<PartSearchResult> {
    await this.ensureAuthenticated();

    try {
      logger.info('Searching Nexar parts', { query: params.query });

      const data = await this.client.request<{
        supSearch: { hits: number; results: Array<{ part: Part }> };
      }>(SEARCH_PARTS_QUERY, {
        query: params.query,
        limit: params.limit || 10,
        inStock: params.filters?.inStock ?? true,
      });

      const result: PartSearchResult = {
        hits: data.supSearch.hits,
        results: data.supSearch.results.map((r) => r.part),
      };

      logger.info('Parts search completed', {
        query: params.query,
        hits: result.hits,
        returned: result.results.length,
      });

      return result;
    } catch (error) {
      logger.error('Parts search failed', {
        query: params.query,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get detailed information about a specific part
   */
  async getPartDetails(partId: string): Promise<Part | null> {
    await this.ensureAuthenticated();

    try {
      logger.info('Getting part details', { partId });

      const data = await this.client.request<{
        supParts: Part[];
      }>(GET_PART_DETAILS_QUERY, { id: partId });

      if (data.supParts.length === 0) {
        return null;
      }

      return data.supParts[0];
    } catch (error) {
      logger.error('Get part details failed', {
        partId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get CAD models (symbols, footprints) for a part
   * Note: This typically requires additional API access or integration
   * with SnapEDA/UltraLibrarian
   */
  async getCadModels(partId: string): Promise<CadModel[]> {
    // Nexar doesn't directly provide CAD model downloads in the API
    // They're available through the Octopart marketplace via web links
    // For actual downloads, integration with SnapEDA or UltraLibrarian APIs is needed

    logger.info('Getting CAD models for part', { partId });

    throw new Error('Provider CAD downloads are not available through Nexar. Supply local assets to install_component_library.');
  }

  /**
   * Format part for display
   */
  formatPartSummary(part: Part): string {
    const lines: string[] = [];

    lines.push(`**${part.mpn}** by ${part.manufacturer.name}`);
    lines.push(part.shortDescription || 'No description');

    if (part.category) {
      lines.push(`Category: ${part.category.name}`);
    }

    // Key specs
    const keySpecs = part.specs?.slice(0, 5) || [];
    if (keySpecs.length > 0) {
      lines.push('Key Specs:');
      for (const spec of keySpecs) {
        lines.push(`  - ${spec.attribute.name}: ${spec.displayValue}`);
      }
    }

    // Pricing
    if (part.medianPrice1000) {
      lines.push(
        `Median price (1000+): ${part.medianPrice1000.currency} ${part.medianPrice1000.price.toFixed(4)}`
      );
    }

    // Availability
    const inStockSellers = part.sellers?.filter((s) =>
      s.offers?.some((o) => o.inventoryLevel > 0)
    );
    if (inStockSellers && inStockSellers.length > 0) {
      lines.push(`In stock at ${inStockSellers.length} seller(s)`);
    }

    // Datasheet
    if (part.bestDatasheet?.url) {
      lines.push(`Datasheet: ${part.bestDatasheet.url}`);
    }

    return lines.join('\n');
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    if (this.tokenRefreshTimer) {
      clearTimeout(this.tokenRefreshTimer);
      this.tokenRefreshTimer = null;
    }
    this.token = null;
  }
}

// Singleton instance
let clientInstance: NexarClient | null = null;

/**
 * Get the Nexar client instance (singleton)
 */
export function getNexarClient(): NexarClient {
  if (!clientInstance) {
    clientInstance = new NexarClient();
  }
  return clientInstance;
}

/**
 * Reset client (for testing)
 */
export function resetNexarClient(): void {
  if (clientInstance) {
    clientInstance.destroy();
  }
  clientInstance = null;
}
