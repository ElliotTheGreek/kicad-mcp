/**
 * Nexar/Octopart API type definitions
 */

export interface NexarConfig {
  clientId: string;
  clientSecret: string;
  baseUrl: string;
  tokenUrl: string;
}

export interface NexarAuthToken {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  expiresAt: Date;
}

export interface PartSearchParams {
  query: string;
  limit?: number;
  start?: number;
  filters?: PartFilters;
}

export interface PartFilters {
  category?: string;
  manufacturer?: string;
  inStock?: boolean;
  minQuantity?: number;
  currency?: string;
  country?: string;
}

export interface PartSearchResult {
  hits: number;
  results: Part[];
}

export interface Part {
  id: string;
  mpn: string;
  name: string;
  manufacturer: Manufacturer;
  shortDescription: string;
  category: Category;
  specs: PartSpec[];
  descriptions: PartDescription[];
  sellers: Seller[];
  cadModels: CadModel[];
  images: PartImage[];
  datasheets: Datasheet[];
  bestDatasheet?: Datasheet;
  medianPrice1000?: PricePoint;
}

export interface Manufacturer {
  id: string;
  name: string;
  homepageUrl?: string;
}

export interface Category {
  id: string;
  name: string;
  path: string[];
  ancestorIds: string[];
}

export interface PartSpec {
  attribute: {
    id: string;
    name: string;
    shortname: string;
    group: string;
  };
  displayValue: string;
  value?: string | number;
  units?: string;
  minValue?: number;
  maxValue?: number;
}

export interface PartDescription {
  text: string;
  creditString?: string;
  creditUrl?: string;
}

export interface Seller {
  company: {
    id: string;
    name: string;
    homepageUrl?: string;
    isAuthorized: boolean;
    isDistributor: boolean;
  };
  country: string;
  offers: Offer[];
}

export interface Offer {
  id: string;
  sku: string;
  inventoryLevel: number;
  moq: number;
  packaging?: string;
  prices: PricePoint[];
  clickUrl?: string;
  updated: Date;
}

export interface PricePoint {
  quantity: number;
  price: number;
  currency: string;
  convertedPrice?: number;
  convertedCurrency?: string;
}

export interface CadModel {
  provider: CadProvider;
  formats: CadFormat[];
}

export type CadProvider = 'SnapEDA' | 'UltraLibrarian' | 'Samacsys' | 'Octopart';

export interface CadFormat {
  name: string;
  extension: string;
  downloadUrl: string;
  contentType?: string;
}

export interface PartImage {
  url: string;
  creditString?: string;
  creditUrl?: string;
}

export interface Datasheet {
  url: string;
  sourceUrl?: string;
  creditString?: string;
  creditUrl?: string;
  pageCount?: number;
}

export interface KiCadLibraryDownload {
  symbol?: DownloadedFile;
  footprint?: DownloadedFile;
  model3d?: DownloadedFile;
}

export interface DownloadedFile {
  filename: string;
  content: string | Buffer;
  format: string;
  path: string;
}

// GraphQL query response types
export interface SupSearchMpnResponse {
  supSearchMpn: {
    results: SupSearchMpnResult[];
  };
}

export interface SupSearchMpnResult {
  part: Part;
}

export interface SupSearchResponse {
  supSearch: {
    hits: number;
    results: SupSearchResult[];
  };
}

export interface SupSearchResult {
  part: Part;
}

