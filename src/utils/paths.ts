/**
 * Path utilities for cross-platform compatibility
 */

import path from 'path';

/**
 * Normalize a path for the current platform
 * Converts forward slashes to backslashes on Windows
 * Handles paths that may come from different environments
 */
export function normalizePath(inputPath: string): string {
  if (!inputPath) return inputPath;

  // If on Windows, convert forward slashes to backslashes
  if (process.platform === 'win32') {
    // Replace forward slashes with backslashes
    let normalized = inputPath.replace(/\//g, '\\');

    // Handle WSL-style paths like /mnt/c/Users/...
    const wslMatch = normalized.match(/^\\mnt\\([a-zA-Z])\\(.*)$/);
    if (wslMatch) {
      normalized = `${wslMatch[1].toUpperCase()}:\\${wslMatch[2]}`;
    }

    return normalized;
  }

  return inputPath;
}

/**
 * Validate that a path exists and is accessible
 */
export async function validatePath(inputPath: string): Promise<{
  valid: boolean;
  normalizedPath: string;
  error?: string;
}> {
  const fs = await import('fs/promises');
  const normalized = normalizePath(inputPath);

  try {
    await fs.access(normalized);
    return { valid: true, normalizedPath: normalized };
  } catch {
    return {
      valid: false,
      normalizedPath: normalized,
      error: `Path not accessible: ${normalized}`,
    };
  }
}

/**
 * Validate a path is a file with expected extension
 */
export async function validateFilePath(
  inputPath: string,
  expectedExtension?: string
): Promise<{
  valid: boolean;
  normalizedPath: string;
  error?: string;
}> {
  const fs = await import('fs/promises');
  const normalized = normalizePath(inputPath);

  try {
    const stats = await fs.stat(normalized);

    if (!stats.isFile()) {
      return {
        valid: false,
        normalizedPath: normalized,
        error: `Path is not a file: ${normalized}`,
      };
    }

    if (expectedExtension && !normalized.toLowerCase().endsWith(expectedExtension.toLowerCase())) {
      return {
        valid: false,
        normalizedPath: normalized,
        error: `File does not have expected extension ${expectedExtension}: ${normalized}`,
      };
    }

    return { valid: true, normalizedPath: normalized };
  } catch {
    return {
      valid: false,
      normalizedPath: normalized,
      error: `File not found: ${normalized}`,
    };
  }
}

/**
 * Ensure a directory exists, creating it if necessary
 */
export async function ensureDirectory(inputPath: string): Promise<{
  success: boolean;
  normalizedPath: string;
  error?: string;
}> {
  const fs = await import('fs/promises');
  const normalized = normalizePath(inputPath);

  try {
    await fs.mkdir(normalized, { recursive: true });
    return { success: true, normalizedPath: normalized };
  } catch (error) {
    return {
      success: false,
      normalizedPath: normalized,
      error: `Failed to create directory: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * Get the directory containing a file
 */
export function getDirectory(filePath: string): string {
  return path.dirname(normalizePath(filePath));
}

/**
 * Join path segments with platform-appropriate separator
 */
export function joinPaths(...segments: string[]): string {
  return path.join(...segments.map(normalizePath));
}
