/**
 * FreeRouting Cloud API Client
 *
 * Provides PCB auto-routing via the FreeRouting cloud service.
 * API documentation: https://freerouting.org/freerouting/using-with-kicad
 */

import { logger } from '../../utils/logger.js';
import { getConfig } from '../../config.js';
import type {
  FreeRoutingConfig,
  RoutingSession,
  RoutingJob,
  RoutingOptions,
  RoutingStatistics,
  JobStatus,
} from '../../types/freerouting.js';

export class FreeRoutingClient {
  private config: FreeRoutingConfig;
  private currentSession: RoutingSession | null = null;

  constructor() {
    const appConfig = getConfig();

    this.config = {
      baseUrl: appConfig.freerouting.apiUrl,
      apiKey: appConfig.freerouting.apiKey,
      timeout: appConfig.freerouting.timeout,
    };
  }

  /**
   * Get request headers
   */
  private getHeaders(): HeadersInit {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };

    // FreeRouting API requires profile identification
    // Use API key as profile email if provided, or use a default
    if (this.config.apiKey) {
      // If it looks like an email, use as profile email
      if (this.config.apiKey.includes('@')) {
        headers['Freerouting-Profile-Email'] = this.config.apiKey;
      } else {
        // Otherwise treat as profile ID (UUID)
        headers['Freerouting-Profile-ID'] = this.config.apiKey;
      }
    }

    return headers;
  }

  /**
   * Make an API request
   */
  private async request<T>(
    method: string,
    endpoint: string,
    body?: unknown
  ): Promise<T> {
    const url = `${this.config.baseUrl}${endpoint}`;

    const options: RequestInit = {
      method,
      headers: this.getHeaders(),
    };

    if (body) {
      options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`FreeRouting API error: ${response.status} - ${errorText}`);
    }

    return response.json();
  }

  /**
   * Create a new routing session
   */
  async createSession(): Promise<RoutingSession> {
    logger.info('Creating FreeRouting session');

    const response = await this.request<{
      id: string;
      created_at: string;
      status: string;
    }>('POST', '/sessions/create');

    this.currentSession = {
      id: response.id,
      createdAt: new Date(response.created_at),
      status: response.status as 'active' | 'expired',
    };

    logger.info('FreeRouting session created', { sessionId: this.currentSession.id });

    return this.currentSession;
  }

  /**
   * Get current session or create one
   */
  async ensureSession(): Promise<RoutingSession> {
    if (!this.currentSession || this.currentSession.status === 'expired') {
      return this.createSession();
    }
    return this.currentSession;
  }

  /**
   * Enqueue a new routing job
   */
  async enqueueJob(name: string, priority: number = 1): Promise<RoutingJob> {
    const session = await this.ensureSession();

    logger.info('Enqueueing routing job', { sessionId: session.id, name });

    const response = await this.request<{
      id: string;
      session_id: string;
      name: string;
      status: string;
      priority: number;
      created_at: string;
    }>('POST', '/jobs/enqueue', {
      session_id: session.id,
      name,
      priority,
    });

    const job: RoutingJob = {
      id: response.id,
      sessionId: response.session_id,
      name: response.name,
      status: response.status as JobStatus,
      progress: 0,
      priority: response.priority,
      createdAt: new Date(response.created_at),
    };

    logger.info('Routing job enqueued', { jobId: job.id });

    return job;
  }

  /**
   * Upload DSN file to a job
   */
  async uploadDsnFile(jobId: string, dsnContent: string): Promise<void> {
    logger.info('Uploading DSN file', { jobId, size: dsnContent.length });

    const base64Content = Buffer.from(dsnContent).toString('base64');

    await this.request('POST', `/jobs/${jobId}/input`, {
      filename: 'board.dsn',
      data: base64Content,
    });

    logger.info('DSN file uploaded', { jobId });
  }

  /**
   * Start a routing job
   */
  async startJob(jobId: string, options?: RoutingOptions): Promise<void> {
    logger.info('Starting routing job', { jobId, options });

    await this.request('PUT', `/jobs/${jobId}/start`, options || {});

    logger.info('Routing job started', { jobId });
  }

  /**
   * Get job status
   */
  async getJobStatus(jobId: string): Promise<RoutingJob> {
    const response = await this.request<{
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
    }>('GET', `/jobs/${jobId}`);

    const job: RoutingJob = {
      id: response.id,
      sessionId: response.session_id,
      name: response.name,
      status: response.status as JobStatus,
      progress: response.progress,
      priority: 1,
      createdAt: new Date(response.created_at),
      startedAt: response.started_at ? new Date(response.started_at) : undefined,
      completedAt: response.completed_at ? new Date(response.completed_at) : undefined,
      error: response.error,
    };

    if (response.statistics) {
      job.statistics = {
        totalTraceLength: response.statistics.trace_length,
        totalViaCount: response.statistics.via_count,
        completionPercentage: response.statistics.completion,
        routedNets: response.statistics.routed_nets,
        totalNets: response.statistics.total_nets,
        unroutedNets: response.statistics.unrouted_nets,
        passes: response.statistics.passes,
        timeElapsed: response.statistics.time_ms,
      };
    }

    return job;
  }

  /**
   * Poll job until completion
   */
  async waitForCompletion(
    jobId: string,
    pollInterval: number = 2000,
    onProgress?: (job: RoutingJob) => void
  ): Promise<RoutingJob> {
    logger.info('Waiting for routing job completion', { jobId });

    while (true) {
      const job = await this.getJobStatus(jobId);

      if (onProgress) {
        onProgress(job);
      }

      if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
        logger.info('Routing job finished', {
          jobId,
          status: job.status,
          statistics: job.statistics,
        });
        return job;
      }

      await new Promise((resolve) => setTimeout(resolve, pollInterval));
    }
  }

  /**
   * Get the routed output (SES file)
   */
  async getOutput(jobId: string): Promise<string> {
    logger.info('Getting routing output', { jobId });

    const response = await this.request<{
      filename: string;
      data: string;
      size: number;
    }>('GET', `/jobs/${jobId}/output`);

    const sesContent = Buffer.from(response.data, 'base64').toString('utf-8');

    logger.info('Routing output retrieved', { jobId, size: sesContent.length });

    return sesContent;
  }

  /**
   * Cancel a running job
   */
  async cancelJob(jobId: string): Promise<void> {
    logger.info('Cancelling routing job', { jobId });

    // Use PUT with cancel action (DELETE returns 405)
    await this.request('PUT', `/jobs/${jobId}/cancel`);

    logger.info('Routing job cancelled', { jobId });
  }

  /**
   * Full routing workflow: upload DSN, route, get SES
   */
  async routeBoard(
    dsnContent: string,
    options?: RoutingOptions,
    onProgress?: (job: RoutingJob) => void
  ): Promise<{
    success: boolean;
    sesContent?: string;
    job: RoutingJob;
  }> {
    try {
      // Create job
      const job = await this.enqueueJob('kicad-mcp-routing');

      // Upload DSN
      await this.uploadDsnFile(job.id, dsnContent);

      // Start routing
      await this.startJob(job.id, options);

      // Wait for completion
      const completedJob = await this.waitForCompletion(job.id, 2000, onProgress);

      if (completedJob.status !== 'completed') {
        return {
          success: false,
          job: completedJob,
        };
      }

      // Get output
      const sesContent = await this.getOutput(job.id);

      return {
        success: true,
        sesContent,
        job: completedJob,
      };
    } catch (error) {
      logger.error('Routing workflow failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Format routing statistics for display
   */
  formatStatistics(stats: RoutingStatistics): string {
    const lines: string[] = [];

    lines.push(`Completion: ${stats.completionPercentage.toFixed(1)}%`);
    lines.push(`Routed: ${stats.routedNets}/${stats.totalNets} nets`);
    lines.push(`Total trace length: ${(stats.totalTraceLength / 1000).toFixed(2)} mm`);
    lines.push(`Via count: ${stats.totalViaCount}`);
    lines.push(`Passes: ${stats.passes}`);
    lines.push(`Time: ${(stats.timeElapsed / 1000).toFixed(1)} seconds`);

    if (stats.unroutedNets.length > 0) {
      lines.push(`Unrouted nets: ${stats.unroutedNets.join(', ')}`);
    }

    return lines.join('\n');
  }
}

// Singleton instance
let clientInstance: FreeRoutingClient | null = null;

/**
 * Get the FreeRouting client instance (singleton)
 */
export function getFreeRoutingClient(): FreeRoutingClient {
  if (!clientInstance) {
    clientInstance = new FreeRoutingClient();
  }
  return clientInstance;
}

/**
 * Reset client (for testing)
 */
export function resetFreeRoutingClient(): void {
  clientInstance = null;
}
