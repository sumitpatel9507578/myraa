export type RiskLevel = 'SAFE' | 'LOW_RISK' | 'CONFIRMATION_REQUIRED' | 'BLOCKED';

export interface ToolExecutionResult {
  success: boolean;
  message?: string;
  data?: any;
  error?: string;
  errorCode?: string;
  requiresElevation?: boolean;
  requiresConfirmation?: boolean;
  actionId?: string;
  confirmationPrompt?: string;
  riskLevel?: RiskLevel;
}

export interface PendingAction {
  id: string;
  tool: string;
  args: Record<string, any>;
  riskLevel: RiskLevel;
  confirmationPrompt: string;
  createdAt: number;
  expiresAt: number;
}

export interface CommandGuardResult {
  allowed: boolean;
  riskLevel: RiskLevel;
  reason?: string;
  executable?: string;
  sanitizedCommand?: string;
  requiresConfirmation?: boolean;
  confirmationPrompt?: string;
}

export interface SystemStatus {
  platform: string;
  hostname: string;
  uptime: number;
  cpu: {
    cores: number;
    model: string;
    loadAverage: number[];
  };
  memory: {
    totalGB: number;
    freeGB: number;
    usedGB: number;
    usagePercent: number;
  };
  disks?: Array<{
    filesystem: string;
    size: string;
    used: string;
    available: string;
  }>;
  battery?: {
    hasBattery: boolean;
    isCharging?: boolean;
    percent?: number;
  };
}

export interface BackgroundProcessInfo {
  id: string;
  command: string;
  args: string[];
  pid?: number;
  startedAt: number;
  status: 'running' | 'completed' | 'failed' | 'terminated';
  exitCode: number | null;
  outputBuffer: string[];
}
