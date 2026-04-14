/**
 * FreeRouting API type definitions
 */

export interface FreeRoutingConfig {
  baseUrl: string;
  apiKey?: string;
  timeout?: number;
}

export interface RoutingSession {
  id: string;
  createdAt: Date;
  status: SessionStatus;
  expiresAt?: Date;
}

export type SessionStatus = 'active' | 'expired' | 'closed';

export interface RoutingJob {
  id: string;
  sessionId: string;
  name: string;
  status: JobStatus;
  progress: number;
  priority: number;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  statistics?: RoutingStatistics;
  error?: string;
}

export type JobStatus =
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'timeout';

export interface RoutingStatistics {
  totalTraceLength: number;
  totalViaCount: number;
  completionPercentage: number;
  routedNets: number;
  totalNets: number;
  unroutedNets: string[];
  passes: number;
  timeElapsed: number;
}

export interface RoutingOptions {
  maxPasses?: number;
  fanoutEnabled?: boolean;
  optimizerEnabled?: boolean;
  preferredDirection?: RoutingDirection;
  viaCosts?: number;
  layerPreferences?: LayerPreference[];
}

export type RoutingDirection = 'horizontal' | 'vertical' | 'auto';

export interface LayerPreference {
  layer: string;
  direction: RoutingDirection;
  cost: number;
}

export interface DsnFile {
  filename: string;
  content: string;
  encoding: 'utf-8' | 'base64';
}

export interface SesFile {
  filename: string;
  content: string;
  encoding: 'utf-8' | 'base64';
}

// API Request/Response types
export interface CreateSessionRequest {
  // No parameters needed
}

export interface CreateSessionResponse {
  id: string;
  created_at: string;
  status: string;
}

export interface EnqueueJobRequest {
  session_id: string;
  name: string;
  priority?: number;
}

export interface EnqueueJobResponse {
  id: string;
  session_id: string;
  name: string;
  status: string;
  priority: number;
  created_at: string;
}

export interface JobInputRequest {
  filename: string;
  data: string;  // Base64 encoded
}

export interface JobInputResponse {
  success: boolean;
  filename: string;
  size: number;
}

export interface StartJobRequest {
  // No body, just PUT request
}

export interface StartJobResponse {
  id: string;
  status: string;
  started_at: string;
}

export interface JobStatusResponse {
  id: string;
  session_id: string;
  name: string;
  status: string;
  progress: number;
  created_at: string;
  started_at?: string;
  completed_at?: string;
  statistics?: {
    trace_length: number;
    via_count: number;
    completion: number;
    routed_nets: number;
    total_nets: number;
    unrouted_nets: string[];
    passes: number;
    time_ms: number;
  };
  error?: string;
}

export interface JobOutputResponse {
  filename: string;
  data: string;  // Base64 encoded
  size: number;
}

export interface CancelJobRequest {
  // No body, just DELETE request
}

export interface CancelJobResponse {
  id: string;
  status: string;
  cancelled_at: string;
}

// DSN format types (Specctra Design format)
export interface DsnStructure {
  parser: DsnParser;
  resolution: DsnResolution;
  unit: DsnUnit;
  structure: DsnBoardStructure;
  placement: DsnPlacement;
  library: DsnLibrary;
  network: DsnNetwork;
  wiring?: DsnWiring;
}

export interface DsnParser {
  stringQuote: string;
  spaceInQuotedTokens: boolean;
  hostCad: string;
  hostVersion: string;
}

export interface DsnResolution {
  unit: string;
  value: number;
}

export type DsnUnit = 'mm' | 'mil' | 'inch';

export interface DsnBoardStructure {
  layers: DsnLayer[];
  boundary: DsnPath;
  via: string;
  rules: DsnRule[];
}

export interface DsnLayer {
  name: string;
  type: 'signal' | 'power' | 'mixed';
  property?: Record<string, string>;
}

export interface DsnPath {
  layer: string;
  width: number;
  points: [number, number][];
}

export interface DsnRule {
  width: number;
  clearances: DsnClearance[];
}

export interface DsnClearance {
  type: string;
  value: number;
}

export interface DsnPlacement {
  components: DsnComponent[];
}

export interface DsnComponent {
  name: string;
  place: {
    refdes: string;
    x: number;
    y: number;
    side: 'front' | 'back';
    rotation: number;
  };
}

export interface DsnLibrary {
  images: DsnImage[];
  padstacks: DsnPadstack[];
}

export interface DsnImage {
  name: string;
  outlines: DsnPath[];
  pins: DsnPin[];
}

export interface DsnPin {
  name: string;
  padstack: string;
  x: number;
  y: number;
  rotation?: number;
}

export interface DsnPadstack {
  name: string;
  shapes: DsnShape[];
  attach?: string;
}

export interface DsnShape {
  layer: string;
  type: 'circle' | 'rect' | 'polygon' | 'path';
  dimensions: number[];
}

export interface DsnNetwork {
  nets: DsnNet[];
  classes: DsnClass[];
}

export interface DsnNet {
  name: string;
  pins: string[];  // "component-pin" format
}

export interface DsnClass {
  name: string;
  nets: string[];
  rules: DsnRule;
}

export interface DsnWiring {
  wires: DsnWire[];
  vias: DsnVia[];
}

export interface DsnWire {
  path: DsnPath;
  net: string;
  type?: 'fix' | 'route' | 'protect';
}

export interface DsnVia {
  padstack: string;
  x: number;
  y: number;
  net: string;
}

// SES format types (Specctra Session format)
export interface SesStructure {
  routes: SesRoute[];
  placementStatus?: string;
}

export interface SesRoute {
  net: string;
  wires: SesWire[];
  vias: SesVia[];
}

export interface SesWire {
  path: {
    layer: string;
    width: number;
    points: [number, number][];
  };
}

export interface SesVia {
  padstack: string;
  x: number;
  y: number;
}
