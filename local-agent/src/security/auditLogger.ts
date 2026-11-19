import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { RiskLevel, ToolExecutionResult } from '../types.ts';

const LOG_FILE = path.join(os.homedir(), '.myraa-audit.log');

export interface AuditEntry {
  timestamp: string;
  tool: string;
  args: Record<string, any>;
  riskLevel: RiskLevel;
  confirmation: boolean;
  success: boolean;
  message?: string;
  error?: string;
}

export class AuditLogger {
  private static sanitizeArgs(args: Record<string, any>): Record<string, any> {
    const sanitized: Record<string, any> = {};
    for (const [key, value] of Object.entries(args)) {
      const lower = key.toLowerCase();
      if (
        lower.includes('token') ||
        lower.includes('password') ||
        lower.includes('secret') ||
        lower.includes('key') ||
        lower.includes('credential')
      ) {
        sanitized[key] = '***REDACTED***';
      } else if (typeof value === 'string' && value.length > 300) {
        sanitized[key] = `${value.slice(0, 300)}... (${value.length} chars)`;
      } else {
        sanitized[key] = value;
      }
    }
    return sanitized;
  }

  public static log(
    tool: string,
    args: Record<string, any>,
    riskLevel: RiskLevel,
    confirmation: boolean,
    result: ToolExecutionResult
  ): void {
    const entry: AuditEntry = {
      timestamp: new Date().toISOString(),
      tool,
      args: this.sanitizeArgs(args || {}),
      riskLevel,
      confirmation,
      success: result.success,
      message: result.message,
      error: result.error,
    };

    const line = JSON.stringify(entry) + '\n';

    // Asynchronously append to local user audit log
    fs.appendFile(LOG_FILE, line, 'utf-8', (err) => {
      if (err) {
        console.warn(`[AuditLogger] Failed to write audit record:`, err.message);
      }
    });
  }

  public static getRecentLogs(limit: number = 50): AuditEntry[] {
    try {
      if (!fs.existsSync(LOG_FILE)) return [];
      const content = fs.readFileSync(LOG_FILE, 'utf-8');
      const lines = content.trim().split('\n').filter(Boolean);
      return lines
        .slice(-limit)
        .map((l) => {
          try {
            return JSON.parse(l);
          } catch {
            return null;
          }
        })
        .filter(Boolean) as AuditEntry[];
    } catch {
      return [];
    }
  }
}
