import { PythonBridge } from '../pythonBridge.ts';
import type { ToolExecutionResult } from '../types.ts';
import os from 'node:os';
import { exec } from 'node:child_process';

export class JobTools {
  /**
   * Triggers continuous job searching and auto-application across job portals.
   */
  public static async autoApplyJobs(
    keywords: string,
    platforms: string[] = ['linkedin', 'naukri', 'indeed', 'apna'],
    location: string = 'India',
    resumePath?: string
  ): Promise<ToolExecutionResult> {
    if (!keywords || !keywords.trim()) {
      return { success: false, error: 'Job search keywords are required.' };
    }

    const pythonBridge = PythonBridge.getInstance();
    const result = await pythonBridge.executeAction('job_auto_apply', {
      keywords: keywords.trim(),
      platforms,
      location: location.trim(),
      resume_path: resumePath
    });

    if (!result.success) {
      return {
        success: false,
        error: result.error || 'Failed to execute auto-apply job search.'
      };
    }

    const count = result.data?.applied_count || 0;
    const excelPath = result.data?.excel_path || 'Myraa_Applied_Jobs.xlsx';

    return {
      success: true,
      message: `Myraa successfully processed job search for '${keywords}' and applied to ${count} job(s) across platforms: ${platforms.join(', ')}. Details logged to Excel at ${excelPath}.`,
      data: result.data
    };
  }

  /**
   * Retrieves summary or opens the Applied Jobs Excel file.
   */
  public static async exportAppliedJobsExcel(): Promise<ToolExecutionResult> {
    const pythonBridge = PythonBridge.getInstance();
    const result = await pythonBridge.executeAction('job_get_excel', {});

    if (!result.success) {
      return {
        success: false,
        error: result.error || 'Failed to fetch applied jobs Excel summary.'
      };
    }

    const excelPath = result.data?.path;
    if (excelPath && os.platform() === 'win32') {
      exec(`powershell -NoProfile -Command "Start-Process '${excelPath.replace(/'/g, "''")}'"`);
    }

    return {
      success: true,
      message: `Myraa found ${result.data?.total || 0} applied job entries. Opening Excel sheet at ${excelPath}.`,
      data: result.data
    };
  }

  /**
   * Sets the candidate resume PDF location.
   */
  public static async configureJobProfile(resumePath: string): Promise<ToolExecutionResult> {
    if (!resumePath || !resumePath.trim()) {
      return { success: false, error: 'Resume file path is required.' };
    }

    const pythonBridge = PythonBridge.getInstance();
    const result = await pythonBridge.executeAction('job_set_resume', {
      resume_path: resumePath.trim()
    });

    if (!result.success) {
      return {
        success: false,
        error: result.error || `Resume file not found at ${resumePath}`
      };
    }

    return {
      success: true,
      message: `Candidate resume profile updated: ${resumePath}`,
      data: result.data
    };
  }
}
