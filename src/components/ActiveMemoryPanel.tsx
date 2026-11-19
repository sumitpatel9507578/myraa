import React, { useState } from 'react';
import { Brain, Plus, Trash2, Sparkles, X, Check, ShieldCheck } from 'lucide-react';
import { SessionMemory } from '../types.ts';

interface ActiveMemoryPanelProps {
  memories: SessionMemory[];
  companionName: string;
  onAddMemory: (content: string, category: SessionMemory['category']) => void;
  onDeleteMemory: (id: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const ActiveMemoryPanel: React.FC<ActiveMemoryPanelProps> = ({
  memories,
  companionName,
  onAddMemory,
  onDeleteMemory,
  isOpen,
  onClose,
}) => {
  const [newMemoryText, setNewMemoryText] = useState('');
  const [newCategory, setNewCategory] = useState<SessionMemory['category']>('fact');
  const [isAdding, setIsAdding] = useState(false);

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemoryText.trim()) return;
    onAddMemory(newMemoryText.trim(), newCategory);
    setNewMemoryText('');
    setIsAdding(false);
  };

  const getCategoryBadge = (category: SessionMemory['category']) => {
    switch (category) {
      case 'preference':
        return 'bg-purple-500/20 text-purple-300 border-purple-500/30';
      case 'emotion':
        return 'bg-pink-500/20 text-pink-300 border-pink-500/30';
      case 'goal':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
      case 'topic':
        return 'bg-blue-500/20 text-blue-300 border-blue-500/30';
      case 'fact':
      default:
        return 'bg-teal-500/20 text-teal-300 border-teal-500/30';
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 w-full sm:w-96 bg-slate-950/95 border-l border-slate-800/80 backdrop-blur-xl z-50 flex flex-col shadow-2xl transition-all duration-300 animate-in slide-in-from-right">
      {/* Header */}
      <div className="p-4 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400">
            <Brain className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-slate-100 flex items-center gap-1.5">
              Active Session Memory
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30">
                {memories.length}
              </span>
            </h3>
            <p className="text-xs text-slate-400">What {companionName} remembers right now</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 transition-colors"
          aria-label="Close memory panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Context info banner */}
      <div className="px-4 py-2.5 bg-slate-900/60 border-b border-slate-800/40 flex items-center gap-2 text-xs text-slate-300">
        <ShieldCheck className="w-3.5 h-3.5 text-teal-400 shrink-0" />
        <span>Context is dynamically injected into {companionName}'s live speech prompts.</span>
      </div>

      {/* Memory List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {memories.length === 0 ? (
          <div className="py-12 text-center text-slate-500 flex flex-col items-center justify-center">
            <Sparkles className="w-8 h-8 mb-2 text-slate-600 animate-pulse" />
            <p className="text-sm font-medium text-slate-400">No memories yet this session</p>
            <p className="text-xs max-w-xs mt-1 text-slate-500">
              As you speak naturally, {companionName} will automatically remember important thoughts, details, and moods.
            </p>
          </div>
        ) : (
          memories.map((mem) => (
            <div
              key={mem.id}
              className="p-3 rounded-xl bg-slate-900/80 border border-slate-800/80 hover:border-slate-700/80 transition-all group flex items-start justify-between gap-3 shadow-sm"
            >
              <div className="space-y-1 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] font-medium uppercase px-2 py-0.5 rounded-md border ${getCategoryBadge(
                      mem.category
                    )}`}
                  >
                    {mem.category}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(mem.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed font-normal">{mem.content}</p>
              </div>

              <button
                onClick={() => onDeleteMemory(mem.id)}
                className="opacity-0 group-hover:opacity-100 p-1 text-slate-500 hover:text-rose-400 transition-all"
                title="Forget this memory"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Add Memory Section */}
      <div className="p-4 border-t border-slate-800/80 bg-slate-950">
        {isAdding ? (
          <form onSubmit={handleAdd} className="space-y-2">
            <input
              type="text"
              value={newMemoryText}
              onChange={(e) => setNewMemoryText(e.target.value)}
              placeholder="e.g. Loves warm chamomile tea before sleep"
              autoFocus
              className="w-full px-3 py-2 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-100 focus:outline-none focus:border-teal-500"
            />
            <div className="flex items-center justify-between gap-2">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as SessionMemory['category'])}
                className="text-xs bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-slate-300 focus:outline-none"
              >
                <option value="fact">Fact</option>
                <option value="preference">Preference</option>
                <option value="emotion">Emotion</option>
                <option value="goal">Goal</option>
                <option value="topic">Topic</option>
              </select>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1 text-xs bg-teal-500 hover:bg-teal-400 text-slate-950 font-medium rounded-md flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  Save
                </button>
              </div>
            </div>
          </form>
        ) : (
          <button
            onClick={() => setIsAdding(true)}
            className="w-full py-2 px-3 rounded-lg border border-dashed border-slate-700 hover:border-teal-500/50 hover:bg-teal-500/5 text-slate-400 hover:text-teal-300 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Custom Anchor Memory
          </button>
        )}
      </div>
    </div>
  );
};
