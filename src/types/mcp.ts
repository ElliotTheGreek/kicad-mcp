/**
 * MCP (Model Context Protocol) type definitions
 */

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  category: ToolCategory;
}

export type ToolCategory =
  | 'component-search'
  | 'library-management'
  | 'project'
  | 'schematic'
  | 'pcb-layout'
  | 'routing'
  | 'validation'
  | 'adjustment'
  | 'export';

export interface JsonSchema {
  type: 'object';
  properties: Record<string, JsonSchemaProperty>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface JsonSchemaProperty {
  type: JsonSchemaType;
  description?: string;
  default?: unknown;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  items?: JsonSchemaProperty;
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
}

export type JsonSchemaType =
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'array'
  | 'object'
  | 'null';

export interface McpResource {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

export interface McpResourceTemplate {
  uriTemplate: string;
  name: string;
  description: string;
  mimeType: string;
}

export interface McpPrompt {
  name: string;
  description: string;
  arguments: PromptArgument[];
}

export interface PromptArgument {
  name: string;
  description: string;
  required: boolean;
}

export interface ToolExecutionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  warnings?: string[];
  duration?: number;
}

export interface ToolExecutionContext {
  projectPath?: string;
  kicadConnected: boolean;
  sessionId?: string;
}

// Tool handler types
export type ToolHandler<TInput = unknown, TOutput = unknown> = (
  input: TInput,
  context: ToolExecutionContext
) => Promise<ToolExecutionResult<TOutput>>;

export interface RegisteredTool<TInput = unknown, TOutput = unknown> {
  definition: McpToolDefinition;
  handler: ToolHandler<TInput, TOutput>;
}

// Resource handler types
export type ResourceHandler<T = unknown> = (
  uri: string,
  context: ToolExecutionContext
) => Promise<ResourceContent<T>>;

export interface ResourceContent<T = unknown> {
  uri: string;
  mimeType: string;
  content: T;
  metadata?: Record<string, unknown>;
}

// Prompt handler types
export type PromptHandler = (
  args: Record<string, string>
) => Promise<PromptContent>;

export interface PromptContent {
  messages: PromptMessage[];
}

export interface PromptMessage {
  role: 'user' | 'assistant';
  content: TextContent | ImageContent | ResourceContent;
}

export interface TextContent {
  type: 'text';
  text: string;
}

export interface ImageContent {
  type: 'image';
  data: string;  // Base64 encoded
  mimeType: string;
}

// Server capability types
export interface ServerCapabilities {
  tools?: ToolCapabilities;
  resources?: ResourceCapabilities;
  prompts?: PromptCapabilities;
}

export interface ToolCapabilities {
  listChanged?: boolean;
}

export interface ResourceCapabilities {
  subscribe?: boolean;
  listChanged?: boolean;
}

export interface PromptCapabilities {
  listChanged?: boolean;
}

// Progress notification types
export interface ProgressNotification {
  progressToken: string | number;
  progress: number;
  total?: number;
  message?: string;
}

// Logging types
export interface LogMessage {
  level: LogLevel;
  logger?: string;
  data?: unknown;
  message: string;
}

export type LogLevel = 'debug' | 'info' | 'warning' | 'error';

// Error types
export interface McpError {
  code: McpErrorCode;
  message: string;
  data?: unknown;
}

export type McpErrorCode =
  | -32700  // Parse error
  | -32600  // Invalid request
  | -32601  // Method not found
  | -32602  // Invalid params
  | -32603  // Internal error
  | -32000  // Server error (custom)
  | -32001  // KiCad not connected
  | -32002  // Project not open
  | -32003  // Invalid component
  | -32004  // API error (external)
  | -32005; // Routing error
