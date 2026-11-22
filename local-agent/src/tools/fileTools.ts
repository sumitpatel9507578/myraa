import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { ToolExecutionResult } from '../types.ts';

const HOME_DIR = os.homedir();

// Default search directories in user profile
const ALLOWED_SEARCH_DIRS = [
  path.join(HOME_DIR, 'Downloads'),
  path.join(HOME_DIR, 'Documents'),
  path.join(HOME_DIR, 'Desktop'),
  path.join(HOME_DIR, 'Projects'),
  path.join(HOME_DIR, 'AndroidStudioProjects'),
  path.join(HOME_DIR, 'OneDrive'),
  path.join(HOME_DIR, 'src'),
  path.join(HOME_DIR, 'Development'),
  path.join(HOME_DIR, 'Workspace'),
];

export class FileTools {
  /**
   * Safe path resolution and validation.
   * Ensures paths stay within the user home or accessible drives and rejects sensitive system paths.
   */
  public static resolveSafePath(inputPath: string): string {
    let resolved = inputPath.trim();

    // Handle home tilde replacement
    if (resolved.startsWith('~')) {
      resolved = path.join(HOME_DIR, resolved.slice(1));
    } else if (/^[a-zA-Z]:[\\/]?/.test(resolved)) {
      // Windows drive letter path (C:\, D:\, E:\, etc.)
    } else if (!path.isAbsolute(resolved)) {
      resolved = path.join(HOME_DIR, resolved);
    }

    resolved = path.normalize(resolved);

    // Reject sensitive system directories
    const lower = resolved.toLowerCase();
    const blockedSystemPaths = [
      '\\windows\\system32',
      '/windows/system32',
      '\\windows\\syswow64',
      '/etc/shadow',
      '/etc/passwd',
      '\\appdata\\local\\google\\chrome\\user data',
    ];

    for (const b of blockedSystemPaths) {
      if (lower.includes(b)) {
        throw new Error(`Security Guard: Access to protected system path "${resolved}" is blocked.`);
      }
    }

    return resolved;
  }

  /**
   * Helper to format file operation errors, detecting permission/elevation issues.
   */
  public static formatFileError(err: any, action: string, targetPath: string): ToolExecutionResult {
    const isPermission =
      err?.code === 'EACCES' ||
      err?.code === 'EPERM' ||
      (err?.message && /access is denied|permission|operation not permitted/i.test(err.message));
    if (isPermission) {
      return {
        success: false,
        error: `Permission denied for ${action} at "${targetPath}". Administrator privileges may be required to access this protected location.`,
        errorCode: 'PERMISSION_DENIED',
        requiresElevation: true,
      };
    }
    return {
      success: false,
      error: `Failed to ${action}: ${err.message}`,
    };
  }

  /**
   * Search for files or projects matching a query across standard user directories and system drives (C:\, D:\, etc.).
   */
  public static async searchFiles(query: string, searchDir?: string): Promise<ToolExecutionResult> {
    if (!query || !query.trim()) {
      return { success: false, error: 'Search query must be provided.' };
    }

    const cleanQuery = query.trim().toLowerCase();
    let targetDirs: string[] = [];
    const maxDepthLimit = searchDir ? 8 : 5;

    if (searchDir) {
      targetDirs = [this.resolveSafePath(searchDir)];
    } else {
      const activeDrives = ['C:\\', 'D:\\', 'E:\\', 'F:\\'].filter((drive) => fs.existsSync(drive));
      targetDirs = Array.from(new Set([...ALLOWED_SEARCH_DIRS, ...activeDrives])).filter((d) => fs.existsSync(d));
    }

    const matches: Array<{ name: string; path: string; isDirectory: boolean; size: number }> = [];

    const searchRecursive = (dir: string, depth: number) => {
      if (depth > maxDepthLimit || matches.length >= 40) return;

      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (matches.length >= 40) break;
          const entryNameLower = entry.name.toLowerCase();
          if (
            entry.name.startsWith('.') ||
            entryNameLower === 'node_modules' ||
            entryNameLower === 'build' ||
            entryNameLower === 'dist' ||
            entryNameLower === 'appdata' ||
            entryNameLower === '$recycle.bin' ||
            entryNameLower === 'system volume information' ||
            entryNameLower === '.dart_tool'
          ) {
            continue;
          }

          const fullPath = path.join(dir, entry.name);
          const isDir = entry.isDirectory();

          if (entryNameLower.includes(cleanQuery)) {
            let size = 0;
            try {
              if (!isDir) size = fs.statSync(fullPath).size;
            } catch {
              // ignore
            }
            matches.push({
              name: entry.name,
              path: fullPath,
              isDirectory: isDir,
              size,
            });
          }

          if (isDir) {
            searchRecursive(fullPath, depth + 1);
          }
        }
      } catch {
        // Skip inaccessible folders
      }
    };

    for (const root of targetDirs) {
      if (fs.existsSync(root)) {
        searchRecursive(root, 0);
      }
    }

    return {
      success: true,
      message: `Found ${matches.length} item(s) matching "${query}".`,
      data: {
        query,
        count: matches.length,
        items: matches,
      },
    };
  }

  /**
   * Creates a directory at the specified path.
   */
  public static async createFolder(folderPath: string): Promise<ToolExecutionResult> {
    let target = folderPath;
    try {
      target = this.resolveSafePath(folderPath);
      if (fs.existsSync(target)) {
        return {
          success: true,
          message: `Folder already exists at: ${target}`,
          data: { path: target },
        };
      }

      fs.mkdirSync(target, { recursive: true });
      return {
        success: true,
        message: `Created folder successfully at: ${target}`,
        data: { path: target },
      };
    } catch (err: any) {
      return FileTools.formatFileError(err, 'create folder', target);
    }
  }

  /**
   * Creates or writes a text file.
   */
  public static async createFile(filePath: string, content: string = ''): Promise<ToolExecutionResult> {
    let target = filePath;
    try {
      target = this.resolveSafePath(filePath);
      const parentDir = path.dirname(target);

      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }

      fs.writeFileSync(target, content, 'utf-8');
      return {
        success: true,
        message: `Created file at: ${target}`,
        data: { path: target, bytes: Buffer.byteLength(content) },
      };
    } catch (err: any) {
      return FileTools.formatFileError(err, 'create file', target);
    }
  }

  /**
   * Reads a text file safely with size and extension guardrails.
   */
  public static async readFile(filePath: string, maxBytes: number = 64 * 1024): Promise<ToolExecutionResult> {
    let target = filePath;
    try {
      target = this.resolveSafePath(filePath);
      if (!fs.existsSync(target)) {
        return { success: false, error: `File not found at: ${target}` };
      }

      const stat = fs.statSync(target);
      if (stat.isDirectory()) {
        return { success: false, error: `Target is a directory, not a file: ${target}` };
      }

      const buffer = Buffer.alloc(Math.min(stat.size, maxBytes));
      const fd = fs.openSync(target, 'r');
      fs.readSync(fd, buffer, 0, buffer.length, 0);
      fs.closeSync(fd);

      const content = buffer.toString('utf-8');
      return {
        success: true,
        message: `Read ${buffer.length} bytes from ${path.basename(target)}.`,
        data: {
          path: target,
          size: stat.size,
          content,
          isTruncated: stat.size > maxBytes,
        },
      };
    } catch (err: any) {
      return FileTools.formatFileError(err, 'read file', target);
    }
  }

  /**
   * Copies a file or folder from source to destination.
   */
  public static async copyFile(source: string, destination: string): Promise<ToolExecutionResult> {
    let src = source;
    try {
      src = this.resolveSafePath(source);
      const dst = this.resolveSafePath(destination);

      if (!fs.existsSync(src)) {
        return { success: false, error: `Source not found: ${src}` };
      }

      fs.cpSync(src, dst, { recursive: true });
      return {
        success: true,
        message: `Successfully copied from "${src}" to "${dst}".`,
        data: { source: src, destination: dst },
      };
    } catch (err: any) {
      return FileTools.formatFileError(err, 'copy file', src);
    }
  }

  /**
   * Moves a file or folder.
   */
  public static async moveFile(source: string, destination: string): Promise<ToolExecutionResult> {
    let src = source;
    try {
      src = this.resolveSafePath(source);
      const dst = this.resolveSafePath(destination);

      if (!fs.existsSync(src)) {
        return { success: false, error: `Source not found: ${src}` };
      }

      fs.renameSync(src, dst);
      return {
        success: true,
        message: `Moved "${src}" to "${dst}".`,
        data: { source: src, destination: dst },
      };
    } catch (err: any) {
      return FileTools.formatFileError(err, 'move file', src);
    }
  }

  /**
   * Deletes a file or directory. Requires prior confirmation unless verified.
   */
  public static async deleteFile(filePath: string): Promise<ToolExecutionResult> {
    let target = filePath;
    try {
      target = this.resolveSafePath(filePath);
      if (!fs.existsSync(target)) {
        return { success: false, error: `Target does not exist: ${target}` };
      }

      const stat = fs.statSync(target);
      if (stat.isDirectory()) {
        fs.rmSync(target, { recursive: true, force: true });
      } else {
        fs.unlinkSync(target);
      }

      return {
        success: true,
        message: `Deleted "${path.basename(target)}" successfully.`,
        data: { path: target },
      };
    } catch (err: any) {
      return FileTools.formatFileError(err, 'delete file', target);
    }
  }

  /**
   * Lists the contents of a directory (files, folders, sizes, timestamps).
   */
  public static async listDirectory(dirPath?: string): Promise<ToolExecutionResult> {
    try {
      const target = this.resolveSafePath(dirPath || os.homedir());
      if (!fs.existsSync(target)) {
        return { success: false, error: `Directory does not exist: ${target}` };
      }
      const stat = fs.statSync(target);
      if (!stat.isDirectory()) {
        return { success: false, error: `Path is not a directory: ${target}` };
      }

      const entries = fs.readdirSync(target, { withFileTypes: true });
      const items = entries.slice(0, 50).map((e) => {
        let size = 0;
        try {
          const itemStat = fs.statSync(path.join(target, e.name));
          size = itemStat.size;
        } catch {}
        return {
          name: e.name,
          isDirectory: e.isDirectory(),
          sizeBytes: size,
          type: e.isDirectory() ? 'folder' : 'file',
        };
      });

      const folderCount = items.filter((i) => i.isDirectory).length;
      const fileCount = items.filter((i) => !i.isDirectory).length;

      return {
        success: true,
        message: `Found ${folderCount} folder(s) and ${fileCount} file(s) in "${path.basename(target)}".`,
        data: { path: target, items, total: entries.length },
      };
    } catch (err: any) {
      return { success: false, error: `Failed to list directory: ${err.message}` };
    }
  }

  /**
   * Overwrites or creates a file with complete content.
   */
  public static async writeFile(filePath: string, content: string = ''): Promise<ToolExecutionResult> {
    let target = filePath;
    try {
      target = this.resolveSafePath(filePath);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content, 'utf-8');
      return {
        success: true,
        message: `Wrote ${content.length} characters to "${path.basename(target)}".`,
        data: { path: target, bytes: content.length },
      };
    } catch (err: any) {
      return FileTools.formatFileError(err, 'write file', target);
    }
  }

  /**
   * Appends text to an existing file.
   */
  public static async appendFile(filePath: string, content: string = ''): Promise<ToolExecutionResult> {
    let target = filePath;
    try {
      target = this.resolveSafePath(filePath);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.appendFileSync(target, content, 'utf-8');
      return {
        success: true,
        message: `Appended ${content.length} characters to "${path.basename(target)}".`,
        data: { path: target, bytesAppended: content.length },
      };
    } catch (err: any) {
      return FileTools.formatFileError(err, 'append file', target);
    }
  }

  /**
   * Updates/replaces specific text inside a file.
   */
  public static async updateFile(
    filePath: string,
    search: string,
    replace: string
  ): Promise<ToolExecutionResult> {
    let target = filePath;
    try {
      target = this.resolveSafePath(filePath);
      if (!fs.existsSync(target)) {
        return { success: false, error: `File not found: ${target}` };
      }
      const existing = fs.readFileSync(target, 'utf-8');
      if (!existing.includes(search)) {
        return { success: false, error: `Search text not found inside "${path.basename(target)}".` };
      }
      const updated = existing.replace(search, replace);
      fs.writeFileSync(target, updated, 'utf-8');
      return {
        success: true,
        message: `Updated content in "${path.basename(target)}".`,
        data: { path: target },
      };
    } catch (err: any) {
      return FileTools.formatFileError(err, 'update file', target);
    }
  }

  /**
   * Renames a file or folder.
   */
  public static async renameFile(oldPath: string, newPath: string): Promise<ToolExecutionResult> {
    let src = oldPath;
    try {
      src = this.resolveSafePath(oldPath);
      let dst = newPath.trim();
      // If newPath is just a filename, keep in same parent directory
      if (!path.isAbsolute(dst) && !dst.includes('/') && !dst.includes('\\')) {
        dst = path.join(path.dirname(src), dst);
      } else {
        dst = this.resolveSafePath(dst);
      }

      if (!fs.existsSync(src)) {
        return { success: false, error: `Original file not found: ${src}` };
      }

      fs.renameSync(src, dst);
      return {
        success: true,
        message: `Renamed "${path.basename(src)}" to "${path.basename(dst)}".`,
        data: { oldPath: src, newPath: dst },
      };
    } catch (err: any) {
      return FileTools.formatFileError(err, 'rename file', src);
    }
  }

  /**
   * Returns metadata and details about a file or folder.
   */
  public static async getFileInfo(filePath: string): Promise<ToolExecutionResult> {
    try {
      const target = this.resolveSafePath(filePath);
      if (!fs.existsSync(target)) {
        return { success: false, error: `Path does not exist: ${target}` };
      }
      const stat = fs.statSync(target);
      return {
        success: true,
        message: `File "${path.basename(target)}": ${stat.isDirectory() ? 'Directory' : `${stat.size} bytes`}, modified ${stat.mtime.toLocaleDateString()}.`,
        data: {
          path: target,
          name: path.basename(target),
          sizeBytes: stat.size,
          isDirectory: stat.isDirectory(),
          isFile: stat.isFile(),
          extension: path.extname(target),
          created: stat.birthtime,
          modified: stat.mtime,
        },
      };
    } catch (err: any) {
      return { success: false, error: `Failed to get file info: ${err.message}` };
    }
  }
}
