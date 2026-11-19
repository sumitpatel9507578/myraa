import React, { useEffect, useRef, useState } from 'react';
import {
  MessageSquare,
  Volume2,
  User,
  Sparkles,
  AlertCircle,
  Copy,
  Check,
  Download,
  FileText,
  Eye,
  ChevronDown,
  X
} from 'lucide-react';
import { TranscriptMessage, CompanionProfile } from '../types.ts';
import {
  downloadTranscriptMarkdown,
  copyTranscriptMarkdown,
  generateTranscriptMarkdown,
} from '../utils/exportMarkdown.ts';

interface LiveTranscriptProps {
  messages: TranscriptMessage[];
  companion: CompanionProfile;
  currentSpeechText?: string;
  isCompanionSpeaking: boolean;
  isUserSpeaking: boolean;
  onReplayAudio?: (text: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const LiveTranscript: React.FC<LiveTranscriptProps> = ({
  messages,
  companion,
  currentSpeechText,
  isCompanionSpeaking,
  isUserSpeaking,
  onReplayAudio,
  isOpen,
  onClose,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isCopiedFullMd, setIsCopiedFullMd] = useState(false);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, currentSpeechText]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDownload = () => {
    if (messages.length === 0) {
      showToast('No messages to export yet.');
      return;
    }
    const res = downloadTranscriptMarkdown(messages, companion);
    if (res.success) {
      showToast(`Exported ${res.messageCount} messages to ${res.filename}`);
    } else {
      showToast('Failed to download file.');
    }
    setIsExportMenuOpen(false);
  };

  const handleCopyMarkdown = async () => {
    if (messages.length === 0) {
      showToast('No messages to export yet.');
      return;
    }
    const success = await copyTranscriptMarkdown(messages, companion);
    if (success) {
      setIsCopiedFullMd(true);
      showToast('Copied formatted Markdown to clipboard!');
      setTimeout(() => setIsCopiedFullMd(false), 2000);
    } else {
      showToast('Unable to access clipboard.');
    }
    setIsExportMenuOpen(false);
  };

  if (!isOpen) return null;

  const previewMarkdownContent = isPreviewOpen
    ? generateTranscriptMarkdown(messages, companion)
    : '';

  return (
    <>
      <div className="fixed inset-y-0 left-0 w-full sm:w-[410px] bg-slate-950/95 border-r border-slate-800/80 backdrop-blur-xl z-50 flex flex-col shadow-2xl transition-all duration-300 animate-in slide-in-from-left">
        {/* Header */}
        <div className="p-4 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-100 flex items-center gap-1.5">
                Live Captions & Dialogue
              </h3>
              <p className="text-xs text-slate-400">Word-by-word streaming transcript</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Export Dropdown Menu */}
            <div className="relative">
              <button
                onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}
                disabled={messages.length === 0}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 transition-all ${
                  messages.length === 0
                    ? 'opacity-40 cursor-not-allowed border-slate-800 text-slate-500'
                    : isExportMenuOpen
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shadow-sm'
                    : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
                title="Export conversation transcript into Markdown (.md)"
              >
                <Download className="w-3.5 h-3.5 text-cyan-400" />
                <span>Export</span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {isExportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setIsExportMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-56 rounded-xl bg-slate-900 border border-slate-700/80 p-1.5 shadow-2xl z-20 space-y-1 animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-2.5 py-1.5 text-[11px] text-slate-400 border-b border-slate-800 font-medium flex items-center justify-between">
                      <span>Export Transcript</span>
                      <span className="text-[10px] text-cyan-400 bg-cyan-950/60 px-1.5 py-0.5 rounded border border-cyan-800/40">
                        {messages.length} msgs
                      </span>
                    </div>

                    <button
                      onClick={handleDownload}
                      className="w-full text-left px-2.5 py-2 text-xs text-slate-200 hover:bg-cyan-950/40 hover:text-cyan-200 rounded-lg flex items-center gap-2 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-cyan-400" />
                      <div>
                        <div className="font-medium">Download .md File</div>
                        <div className="text-[10px] text-slate-400">Formatted Markdown file</div>
                      </div>
                    </button>

                    <button
                      onClick={handleCopyMarkdown}
                      className="w-full text-left px-2.5 py-2 text-xs text-slate-200 hover:bg-cyan-950/40 hover:text-cyan-200 rounded-lg flex items-center gap-2 transition-colors"
                    >
                      {isCopiedFullMd ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-cyan-400" />
                      )}
                      <div>
                        <div className="font-medium">
                          {isCopiedFullMd ? 'Copied to Clipboard!' : 'Copy to Clipboard'}
                        </div>
                        <div className="text-[10px] text-slate-400">For Notion, Obsidian, GitHub</div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setIsPreviewOpen(true);
                        setIsExportMenuOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-2 text-xs text-slate-200 hover:bg-cyan-950/40 hover:text-cyan-200 rounded-lg flex items-center gap-2 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5 text-cyan-400" />
                      <div>
                        <div className="font-medium">Preview Markdown</div>
                        <div className="text-[10px] text-slate-400">Review before saving</div>
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 transition-colors"
              aria-label="Close dialogue panel"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Floating Toast Notification */}
        {toastMessage && (
          <div className="mx-4 mt-2 p-2.5 bg-cyan-950/90 border border-cyan-500/40 text-cyan-100 text-xs rounded-xl shadow-lg flex items-center justify-between animate-in fade-in slide-in-from-top-1 duration-200 z-10">
            <span className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">{toastMessage}</span>
            </span>
            <button
              onClick={() => setToastMessage(null)}
              className="p-1 text-slate-400 hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Messages Scroll Area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && !currentSpeechText ? (
            <div className="py-12 text-center text-slate-500 flex flex-col items-center justify-center">
              <Sparkles className="w-8 h-8 mb-2 text-slate-600 animate-pulse" />
              <p className="text-sm font-medium text-slate-400">Listening for your voice...</p>
              <p className="text-xs max-w-xs mt-1 text-slate-500">
                Speak naturally into your microphone or tap one of the suggested conversation starters.
              </p>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-1.5 mb-1 px-1">
                    {msg.role === 'user' ? (
                      <>
                        <span className="text-[10px] text-slate-400 font-medium">You</span>
                        <User className="w-3 h-3 text-slate-400" />
                      </>
                    ) : (
                      <>
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: companion.colorScheme.primary }} />
                        <span className="text-[10px] font-medium text-cyan-300">{companion.name}</span>
                        {msg.wasInterrupted && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-0.5">
                            <AlertCircle className="w-2.5 h-2.5" />
                            interrupted
                          </span>
                        )}
                      </>
                    )}
                    <span className="text-[10px] text-slate-600 ml-1">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                  </div>

                  <div
                    className={`group relative p-3 rounded-2xl max-w-[85%] text-xs leading-relaxed transition-all shadow-sm ${
                      msg.role === 'user'
                        ? 'bg-slate-800 text-slate-100 rounded-tr-xs border border-slate-700/60'
                        : 'bg-slate-900/90 text-slate-200 rounded-tl-xs border border-cyan-500/20 shadow-cyan-950/20'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>

                    {/* Attached Music Track Card if companion started playing music */}
                    {msg.musicTrack && (
                      <div className="mt-2.5 p-2 rounded-xl bg-slate-950/80 border border-cyan-500/40 flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-300 shrink-0">
                            <Volume2 className="w-4 h-4 animate-pulse" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-cyan-200 truncate">
                              {msg.musicTrack.title}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {msg.musicTrack.artist}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-medium shrink-0">
                          Playing ♫
                        </span>
                      </div>
                    )}

                    {/* Google Search Citations if grounded */}
                    {msg.searchCitations && msg.searchCitations.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-slate-800/80 space-y-1">
                        <div className="text-[10px] text-slate-400 flex items-center gap-1 font-medium">
                          <span>Live Search Sources:</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {msg.searchCitations.slice(0, 3).map((cit, cIdx) => (
                            <a
                              key={cIdx}
                              href={cit.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[9px] px-2 py-0.5 rounded-md bg-slate-800 text-teal-300 hover:bg-slate-700 hover:text-teal-200 transition-colors truncate max-w-[200px]"
                            >
                              {cit.title}
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Message action buttons */}
                    <div className="absolute right-2 -bottom-2.5 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-950 border border-slate-800 rounded-full px-1.5 py-0.5 flex items-center gap-1 shadow-lg">
                      <button
                        onClick={() => copyText(msg.id, msg.text)}
                        className="p-1 text-slate-400 hover:text-slate-200"
                        title="Copy text"
                      >
                        {copiedId === msg.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      </button>
                      {msg.role === 'companion' && onReplayAudio && (
                        <button
                          onClick={() => onReplayAudio(msg.text)}
                          className="p-1 text-slate-400 hover:text-cyan-300"
                          title="Listen again"
                        >
                          <Volume2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {/* Bottom Export Strip */}
              <div className="pt-2 pb-1 border-t border-slate-800/60 flex items-center justify-between text-xs text-slate-400">
                <span className="text-[11px] text-slate-500 font-medium">
                  {messages.length} exchanges recorded
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleCopyMarkdown}
                    className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-[11px] text-slate-300 hover:text-white border border-slate-800 flex items-center gap-1 transition-colors"
                    title="Copy full Markdown"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy .md</span>
                  </button>
                  <button
                    onClick={handleDownload}
                    className="px-2 py-1 rounded-md bg-cyan-950/60 hover:bg-cyan-900/60 text-[11px] text-cyan-300 hover:text-cyan-200 border border-cyan-800/50 flex items-center gap-1 transition-colors font-medium"
                    title="Download Markdown file"
                  >
                    <Download className="w-3 h-3" />
                    <span>Save .md</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Live streaming text partial */}
          {currentSpeechText && (
            <div className="flex flex-col items-start animate-in fade-in">
              <div className="flex items-center gap-1.5 mb-1 px-1">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                <span className="text-[10px] font-medium text-cyan-300">{companion.name} speaking...</span>
              </div>
              <div className="p-3 rounded-2xl max-w-[85%] text-xs leading-relaxed bg-cyan-950/30 text-cyan-100 rounded-tl-xs border border-cyan-500/40">
                <p className="italic">{currentSpeechText}</p>
              </div>
            </div>
          )}
        </div>

        {/* Live speaking badge */}
        <div className="p-3 border-t border-slate-800/80 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                isCompanionSpeaking
                  ? 'bg-cyan-400 animate-ping'
                  : isUserSpeaking
                  ? 'bg-emerald-400 animate-pulse'
                  : 'bg-slate-600'
              }`}
            />
            {isCompanionSpeaking
              ? `${companion.name} is speaking`
              : isUserSpeaking
              ? 'User microphone active'
              : 'Idle'}
          </span>
          <span className="text-[11px] text-slate-500 font-mono">Gemini 3.8 Live</span>
        </div>
      </div>

      {/* Markdown Preview Modal */}
      {isPreviewOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-60 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-100">
                    Markdown Transcript Preview
                  </h3>
                  <p className="text-xs text-slate-400">
                    Formatted for Obsidian, Notion, GitHub, and markdown editors
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyMarkdown}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1.5 transition-colors"
                >
                  {isCopiedFullMd ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{isCopiedFullMd ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  onClick={handleDownload}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .md</span>
                </button>
                <button
                  onClick={() => setIsPreviewOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body / Monospace Code Preview */}
            <div className="flex-1 overflow-y-auto p-4 bg-slate-950 font-mono text-xs text-slate-300 leading-relaxed whitespace-pre-wrap select-text selection:bg-cyan-500/30">
              {previewMarkdownContent}
            </div>

            {/* Modal Footer */}
            <div className="p-3 border-t border-slate-800 bg-slate-900/90 flex items-center justify-between text-xs text-slate-400">
              <span className="font-mono text-[11px] text-slate-500">
                {previewMarkdownContent.length} characters • {messages.length} exchanges
              </span>
              <button
                onClick={() => setIsPreviewOpen(false)}
                className="px-3 py-1 text-xs text-slate-400 hover:text-slate-200"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
