import { TranscriptMessage, CompanionProfile } from '../types.ts';

export interface ExportOptions {
  includeStats?: boolean;
  includeTimestamps?: boolean;
  includeCitations?: boolean;
  includeSystemPrompts?: boolean;
}

/**
 * Formats a single date into a readable timestamp
 */
function formatTimestamp(date: Date | string | number): string {
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * Sanitizes and generates rich, clean Markdown from transcript messages.
 */
export function generateTranscriptMarkdown(
  messages: TranscriptMessage[],
  companion: CompanionProfile,
  options: ExportOptions = {}
): string {
  const now = new Date();
  const includeStats = options.includeStats ?? true;
  const includeTimestamps = options.includeTimestamps ?? true;
  const includeCitations = options.includeCitations ?? true;

  const userMessages = messages.filter((m) => m.role === 'user');
  const companionMessages = messages.filter((m) => m.role === 'companion');
  const interruptedCount = messages.filter((m) => m.wasInterrupted).length;
  const citationsCount = messages.reduce((acc, m) => acc + (m.searchCitations?.length || 0), 0);
  const musicCount = messages.filter((m) => m.musicTrack).length;

  let md = `# 🎙️ Conversation Transcript — ${companion.name}\n\n`;

  // Header metadata block
  md += `> **Export Date:** ${formatDate(now)} at ${formatTimestamp(now)}  \n`;
  md += `> **Companion Profile:** ${companion.name} (${companion.tagline})  \n`;
  md += `> **Voice Model:** ${companion.voice} • Style: *${companion.personality.replace('_', ' ')}*  \n`;
  md += `> **Total Dialogue Exchanges:** ${messages.length} (${userMessages.length} User / ${companionMessages.length} ${companion.name})\n\n`;

  md += `---\n\n`;

  if (messages.length === 0) {
    md += `*No conversation messages recorded in this session.*\n`;
    return md;
  }

  // Dialogue History section
  md += `## 💬 Dialogue History\n\n`;

  messages.forEach((msg, index) => {
    const timeStr = includeTimestamps ? `_${formatTimestamp(msg.timestamp)}_` : '';
    const isUser = msg.role === 'user';
    const speakerLabel = isUser ? '👤 You' : `🌸 ${companion.name}`;

    md += `### ${speakerLabel}`;
    if (timeStr) {
      md += `  \n${timeStr}`;
    }
    md += `\n\n`;

    if (msg.wasInterrupted) {
      md += `> ⚠️ *Assistant was interrupted by user barge-in here*\n\n`;
    }

    if (isUser) {
      // User lines formatted as quote blocks or clean text
      const cleanText = msg.text.trim();
      const lines = cleanText.split('\n').map((l) => `> ${l}`).join('\n');
      md += `${lines}\n\n`;
    } else {
      md += `${msg.text.trim()}\n\n`;
    }

    // Music track info
    if (msg.musicTrack) {
      md += `> 🎵 **Music Played:** *${msg.musicTrack.title}* by **${msg.musicTrack.artist}**\n\n`;
    }

    // Search citations
    if (includeCitations && msg.searchCitations && msg.searchCitations.length > 0) {
      md += `**Live Search Citations:**\n`;
      msg.searchCitations.forEach((cit) => {
        md += `- [${cit.title}](${cit.url})\n`;
      });
      md += `\n`;
    }

    if (index < messages.length - 1) {
      md += `---\n\n`;
    }
  });

  // Optional Session Analytics & Summary
  if (includeStats) {
    md += `\n---\n\n`;
    md += `## 📊 Session Analytics & Details\n\n`;
    md += `- **Total Exchanges:** ${messages.length}\n`;
    md += `- **User Questions / Statements:** ${userMessages.length}\n`;
    md += `- **Companion Responses:** ${companionMessages.length}\n`;
    if (interruptedCount > 0) {
      md += `- **Natural Barge-In Interruptions:** ${interruptedCount}\n`;
    }
    if (citationsCount > 0) {
      md += `- **Live Web Grounding Sources Cited:** ${citationsCount}\n`;
    }
    if (musicCount > 0) {
      md += `- **Music Tracks Triggered:** ${musicCount}\n`;
    }
    md += `\n`;
  }

  // Footer note
  md += `---\n`;
  md += `*Exported from [Myraa Real-Time Voice AI Desktop Assistant](https://myraa.ai) • Powered by Gemini 3.8 Live API*\n`;

  return md;
}

/**
 * Triggers a browser/desktop file download of the markdown content.
 */
export function downloadTranscriptMarkdown(
  messages: TranscriptMessage[],
  companion: CompanionProfile,
  customFilename?: string
): { success: boolean; filename: string; charCount: number; messageCount: number } {
  try {
    const markdownContent = generateTranscriptMarkdown(messages, companion);
    const now = new Date();
    const dateStamp = now.toISOString().slice(0, 10);
    const timeStamp = now.toTimeString().slice(0, 5).replace(':', '');
    const safeCompanionName = companion.name.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const filename = customFilename || `${safeCompanionName}-transcript-${dateStamp}-${timeStamp}.md`;

    // Create UTF-8 Blob
    const blob = new Blob([markdownContent], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');

    downloadAnchor.setAttribute('href', url);
    downloadAnchor.setAttribute('download', filename);
    downloadAnchor.style.display = 'none';

    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    document.body.removeChild(downloadAnchor);

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);

    return {
      success: true,
      filename,
      charCount: markdownContent.length,
      messageCount: messages.length,
    };
  } catch (err) {
    console.error('[ExportMarkdown] Failed to download transcript:', err);
    return {
      success: false,
      filename: '',
      charCount: 0,
      messageCount: messages.length,
    };
  }
}

/**
 * Copies the formatted markdown directly to the clipboard.
 */
export async function copyTranscriptMarkdown(
  messages: TranscriptMessage[],
  companion: CompanionProfile
): Promise<boolean> {
  try {
    const md = generateTranscriptMarkdown(messages, companion);
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(md);
      return true;
    }
    return false;
  } catch (err) {
    console.error('[ExportMarkdown] Failed to copy to clipboard:', err);
    return false;
  }
}
