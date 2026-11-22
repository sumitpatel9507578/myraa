import type { CommandGuardResult, RiskLevel } from '../types.ts';

export class CommandGuard {
  // Configured safe developer executables
  private static readonly ALLOWED_BASE_EXECUTABLES = new Set([
    'flutter',
    'dart',
    'adb',
    'gradle',
    'gradlew',
    'java',
    'javac',
    'kotlinc',
    'node',
    'npm',
    'npx',
    'git',
    'code',
    'python',
    'py',
    'pip',
    'cargo',
    'rustc',
    'go',
    'pnpm',
    'yarn',
    'tsc',
    'vite',
    'echo',
    'dir',
    'ls',
    'pwd',
  ]);

  // Commands that are unconditionally blocked due to destructive or malicious risk
  private static readonly DANGEROUS_PATTERNS = [
    /\bformat\b/i,
    /\bdiskpart\b/i,
    /\bcdpsvc\b/i,
    /\bbcdedit\b/i,
    /\bvssadmin\b/i,
    /\bshutdown\b/i,
    /\brestart-computer\b/i,
    /\bdel\s+.*\/s\b/i,
    /\brmdir\s+.*\/s\b/i,
    /\bremove-item\s+.*-recurse\b/i,
    /\brm\s+-rf\s+[\/\\]/i,
    /\breg\s+(add|delete|copy|save|restore)\b/i,
    /\bnet\s+user\b/i,
    /\bnet\s+localgroup\b/i,
    /\bdisable-netfirewallrule\b/i,
    /\bset-mppreference\s+-disablerealtimemonitoring\b/i,
    /\bpowershell.*-enc\b/i,
    /\bpowershell.*-encodedcommand\b/i,
    /\bcurl\s+.*\|\s*(sh|bash|powershell|cmd)\b/i,
    /\bwget\s+.*\|\s*(sh|bash|powershell|cmd)\b/i,
    /\bmimikatz\b/i,
    /\bprocdump\b/i,
  ];

  /**
   * Validates and inspects a requested shell command before execution.
   */
  public static inspectCommand(rawCommand: string): CommandGuardResult {
    const trimmed = (rawCommand || '').trim();

    if (!trimmed) {
      return {
        allowed: false,
        riskLevel: 'BLOCKED',
        reason: 'Empty command received.',
      };
    }

    // 1. Check against dangerous / destructive patterns
    for (const pattern of this.DANGEROUS_PATTERNS) {
      if (pattern.test(trimmed)) {
        console.warn(`[CommandGuard] BLOCKED dangerous command pattern: "${trimmed}"`);
        return {
          allowed: false,
          riskLevel: 'BLOCKED',
          reason: `Security Violation: Command contains dangerous or destructive instructions matching security guard rules (${pattern}).`,
        };
      }
    }

    // 2. Extract base executable (first token)
    const tokens = trimmed.split(/\s+/);
    let baseExe = tokens[0].toLowerCase();

    // Strip leading path / quotes if present
    baseExe = baseExe.replace(/^["']|["']$/g, '');
    const exeMatch = baseExe.match(/[^\\/]+$/);
    if (exeMatch) {
      baseExe = exeMatch[0].replace(/\.(exe|cmd|bat|ps1)$/i, '');
    }

    // 3. Evaluate risk level and authorization
    if (this.ALLOWED_BASE_EXECUTABLES.has(baseExe)) {
      // Safe development tool command (e.g. flutter pub get, git status, npm install)
      // Check for potentially high-risk flags (e.g. git reset --hard, npm publish)
      if (trimmed.includes('git reset --hard') || trimmed.includes('git clean -fd')) {
        return {
          allowed: true,
          riskLevel: 'CONFIRMATION_REQUIRED',
          executable: baseExe,
          sanitizedCommand: trimmed,
          requiresConfirmation: true,
          confirmationPrompt: `This git command will discard uncommitted changes. Should I execute "${trimmed}"?`,
        };
      }

      return {
        allowed: true,
        riskLevel: 'SAFE',
        executable: baseExe,
        sanitizedCommand: trimmed,
        requiresConfirmation: false,
      };
    }

    // Unlisted executable: requires confirmation by default for user safety
    return {
      allowed: true,
      riskLevel: 'CONFIRMATION_REQUIRED',
      executable: baseExe,
      sanitizedCommand: trimmed,
      requiresConfirmation: true,
      confirmationPrompt: `Do you want me to run the system command "${trimmed}"?`,
    };
  }
}
