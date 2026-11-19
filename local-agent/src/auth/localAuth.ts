import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { Request, Response, NextFunction } from 'express';

const TOKEN_FILE_NAME = '.myraa-agent-token';
const TOKEN_FILE_PATH = path.join(os.homedir(), TOKEN_FILE_NAME);

export class LocalAuthManager {
  private static token: string | null = null;

  /**
   * Initializes or loads existing local authentication token.
   * Generates a 256-bit cryptographically secure token if none exists.
   */
  public static initializeToken(): string {
    if (this.token) {
      return this.token;
    }

    // 1. Check environment variable first
    const envToken = process.env.MYRAA_AGENT_TOKEN?.trim();
    if (envToken && envToken.length >= 16) {
      this.token = envToken;
      console.log('[LocalAuth] Using MYRAA_AGENT_TOKEN from environment.');
      return this.token;
    }

    try {
      if (fs.existsSync(TOKEN_FILE_PATH)) {
        const stored = fs.readFileSync(TOKEN_FILE_PATH, 'utf-8').trim();
        if (stored && stored.length >= 32) {
          this.token = stored;
          console.log('[LocalAuth] Reused existing local agent token from home directory.');
          return this.token;
        }
      }
    } catch (err) {
      console.warn('[LocalAuth] Could not read existing token file, generating fresh token:', err);
    }

    // Generate fresh random 64-character hex token
    this.token = crypto.randomBytes(32).toString('hex');

    try {
      fs.writeFileSync(TOKEN_FILE_PATH, this.token, { mode: 0o600 });
      console.log('[LocalAuth] Generated and securely stored new local agent token in home directory.');
    } catch (err) {
      console.warn('[LocalAuth] Could not write token to disk (in-memory only):', err);
    }

    try {
      const localTokenFile = path.join(process.cwd(), '.myraa-token');
      fs.writeFileSync(localTokenFile, this.token, { mode: 0o600 });
    } catch {
      // Ignore local write failure
    }

    return this.token;
  }

  /**
   * Returns current active agent token.
   */
  public static getToken(): string {
    if (!this.token) {
      return this.initializeToken();
    }
    return this.token;
  }

  /**
   * Validates provided token against active agent token.
   */
  public static validateToken(providedToken?: string | null): boolean {
    if (!providedToken) return false;
    const cleanProvided = String(providedToken).trim().replace(/^['"]|['"]$/g, '');
    const active = this.getToken().trim();
    if (cleanProvided.length !== active.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(cleanProvided), Buffer.from(active));
    } catch {
      return false;
    }
  }

  /**
   * Express middleware to verify token on all protected endpoints.
   */
  public static authMiddleware(req: Request, res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;
    let token = '';

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7).trim();
    } else if (req.headers['x-myraa-token']) {
      token = String(req.headers['x-myraa-token']).trim();
    } else if (req.query?.token) {
      token = String(req.query.token).trim();
    }

    if (LocalAuthManager.validateToken(token)) {
      return next();
    }

    res.status(401).json({
      success: false,
      error: 'Unauthorized: Invalid or missing local agent token. Please connect with your active Myraa agent token.',
    });
  }
}
