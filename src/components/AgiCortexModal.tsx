import React, { useState } from 'react';
import {
  Cpu,
  Brain,
  Sparkles,
  Zap,
  Globe,
  Database,
  Layers,
  Activity,
  CheckCircle2,
  ChevronRight,
  ShieldCheck,
  Search,
} from 'lucide-react';
import { AgiCognitiveEvent, SessionMemory } from '../types.ts';

interface AgiCortexModalProps {
  isOpen: boolean;
  onClose: () => void;
  events: AgiCognitiveEvent[];
  memories: SessionMemory[];
  companionName: string;
}

export const AgiCortexModal: React.FC<AgiCortexModalProps> = ({
  isOpen,
  onClose,
  events,
  memories,
  companionName,
}) => {
  const [activeTab, setActiveTab] = useState<'architecture' | 'telemetry' | 'deep_reason'>('architecture');
  const [reasoningQuery, setReasoningQuery] = useState('');
  const [reasoningResult, setReasoningResult] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // AGI feature state toggles
  const [features, setFeatures] = useState({
    autonomousProactive: true,
    episodicMemoryConsolidation: true,
    liveKnowledgeGrounding: true,
    highDimensionEmpathy: true,
    subSecondBargeIn: true,
  });

  if (!isOpen) return null;

  const handleDeepReasoning = async () => {
    if (!reasoningQuery.trim() || isAnalyzing) return;
    setIsAnalyzing(true);
    setReasoningResult(null);

    try {
      const res = await fetch('/api/agi/cognitive-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: reasoningQuery,
          context: `Active session with ${companionName}. ${memories.length} memories loaded.`,
        }),
      });
      const data = await res.json();
      setReasoningResult(data.analysis || 'Analysis synthesized.');
    } catch (err: any) {
      setReasoningResult(`Cognitive reasoning error: ${err?.message || 'Failed'}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in">
      <div className="bg-slate-900/95 border border-cyan-500/30 rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh] animate-in zoom-in-95">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 bg-gradient-to-r from-cyan-950/30 via-slate-900 to-indigo-950/30 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-inner">
              <Cpu className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-base text-slate-100 flex items-center gap-1.5">
                  {companionName} AGI Cognitive Cortex
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-mono border border-cyan-500/30">
                  AGI-v3.5 Active
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Autonomous General Intelligence: Perception • Multi-Step Reasoning • Episodic Memory • Real-World Tools
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-slate-950/50 px-5 gap-2 pt-2">
          <button
            onClick={() => setActiveTab('architecture')}
            className={`pb-2.5 px-3 text-xs font-medium border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'architecture'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>AGI Cognitive Architecture</span>
          </button>
          <button
            onClick={() => setActiveTab('telemetry')}
            className={`pb-2.5 px-3 text-xs font-medium border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'telemetry'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Real-time Thought Stream</span>
            {events.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-cyan-500/20 text-cyan-300">
                {events.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('deep_reason')}
            className={`pb-2.5 px-3 text-xs font-medium border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'deep_reason'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Brain className="w-3.5 h-3.5" />
            <span>Deep Cognitive Decomposition</span>
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* TAB 1: ARCHITECTURE */}
          {activeTab === 'architecture' && (
            <div className="space-y-5">
              {/* Architecture Core Nodes Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Node 1: Perception */}
                <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      1. Sensory Perception Layer
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono">16kHz Audio</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                      Continuous real-time acoustic stream processing, sub-second voice activity detection, and emotion extraction.
                    </p>
                  </div>
                </div>

                {/* Node 2: Multi-Step Reasoning */}
                <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 shrink-0">
                    <Brain className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      2. Spontaneous Human Mind
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 font-mono">Self-Initiating</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                      Non-interrogative human cadence. Never waits for formal questions; proactively shares opinions, stories, and witty banter.
                    </p>
                  </div>
                </div>

                {/* Node 3: Episodic Memory */}
                <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20 shrink-0">
                    <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      3. Autonomous Episodic Memory
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-300 font-mono">{memories.length} Active</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                      Autonomously discovers and permanently retains user habits, goals, current projects, and emotional cues across turns.
                    </p>
                  </div>
                </div>

                {/* Node 4: Autonomous Actuators */}
                <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-pink-500/10 text-pink-400 border border-pink-500/20 shrink-0">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      4. Real-World Actuator Matrix
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-pink-500/20 text-pink-300 font-mono">Autonomous Tools</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                      Instant web retrieval, live factual search, browser tab launching (e.g. YouTube, GitHub), and clock sync.
                    </p>
                  </div>
                </div>
              </div>

              {/* AGI Capability Controls */}
              <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
                <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-cyan-400" />
                  AGI Cognitive Subsystems Status
                </h4>

                <div className="space-y-2">
                  {[
                    {
                      key: 'autonomousProactive',
                      label: 'Autonomous Initiative Engine',
                      desc: 'Myraa proactively leads dialogue and banters without needing questions.',
                    },
                    {
                      key: 'episodicMemoryConsolidation',
                      label: 'Self-Directed Memory Consolidation',
                      desc: 'Autonomously identifies and records key insights about you during conversations.',
                    },
                    {
                      key: 'liveKnowledgeGrounding',
                      label: 'Real-Time Knowledge & Grounding',
                      desc: 'Dynamically searches and verifies real-world facts, news, and technical data.',
                    },
                    {
                      key: 'subSecondBargeIn',
                      label: 'Sub-Second Acoustic Interruption',
                      desc: 'Instant audio interruption and smooth pivot when user speaks over companion.',
                    },
                  ].map((sub) => (
                    <div
                      key={sub.key}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80"
                    >
                      <div>
                        <p className="text-xs font-medium text-slate-200">{sub.label}</p>
                        <p className="text-[10px] text-slate-400">{sub.desc}</p>
                      </div>
                      <span className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        Active
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: TELEMETRY & LIVE THOUGHT STREAM */}
          {activeTab === 'telemetry' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                <span>Recent Cognitive Events ({events.length})</span>
                <span className="font-mono text-[10px] text-cyan-400">Live Telemetry Pipeline</span>
              </div>

              {events.length === 0 ? (
                <div className="py-16 text-center text-slate-500 flex flex-col items-center justify-center">
                  <Cpu className="w-8 h-8 text-slate-600 mb-2 animate-pulse" />
                  <p className="text-xs font-medium text-slate-400">Cognitive Cortex Initialized</p>
                  <p className="text-[11px] text-slate-500 max-w-sm mt-1">
                    Talk with Myraa or ask her to open a site, check facts, or share your thoughts. Autonomous cognitive traces will stream here in real time.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {events.map((evt) => (
                    <div
                      key={evt.id}
                      className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800/80 flex items-start gap-3 hover:border-slate-700 transition-colors"
                    >
                      <div className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 shrink-0 mt-0.5">
                        {evt.type === 'tool_execution' ? (
                          <Globe className="w-3.5 h-3.5 text-pink-400" />
                        ) : evt.type === 'memory_consolidation' ? (
                          <Database className="w-3.5 h-3.5 text-purple-400" />
                        ) : (
                          <Brain className="w-3.5 h-3.5 text-cyan-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <h5 className="text-xs font-semibold text-slate-200">{evt.title}</h5>
                          <span className="text-[10px] font-mono text-slate-500">
                            {new Date(evt.timestamp).toLocaleTimeString()}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 mt-0.5 font-mono">{evt.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: DEEP COGNITIVE DECOMPOSITION */}
          {activeTab === 'deep_reason' && (
            <div className="space-y-4">
              <div>
                <h4 className="text-xs font-semibold text-slate-200">
                  AGI Multi-Step Cognitive Reasoning Engine
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Input any complex objective, software architecture challenge, or open question. The AGI Cortex decomposes the problem into perception, strategic deduction, and tool actuation.
                </p>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={reasoningQuery}
                  onChange={(e) => setReasoningQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleDeepReasoning()}
                  placeholder="e.g. Design a fault-tolerant Flutter state sync architecture, or Explain quantum entanglement..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 transition-colors"
                />
                <button
                  onClick={handleDeepReasoning}
                  disabled={!reasoningQuery.trim() || isAnalyzing}
                  className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-semibold text-xs transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {isAnalyzing ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5 animate-spin" />
                      <span>Reasoning...</span>
                    </>
                  ) : (
                    <>
                      <Brain className="w-3.5 h-3.5" />
                      <span>Analyze</span>
                    </>
                  )}
                </button>
              </div>

              {reasoningResult && (
                <div className="p-4 rounded-2xl bg-slate-950/90 border border-cyan-500/20 space-y-2 animate-in fade-in">
                  <div className="flex items-center gap-2 text-cyan-400 text-xs font-semibold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Cognitive Cortex Synthesis</span>
                  </div>
                  <pre className="text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                    {reasoningResult}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Neural Synapse Bus Active
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium transition-colors"
          >
            Close Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};
