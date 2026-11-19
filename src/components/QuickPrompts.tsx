import React, { useState } from 'react';
import {
  Laptop,
  Globe,
  Terminal,
  Volume2,
  Camera,
  FolderSearch,
  Code,
  Sparkles,
  MessageSquare,
  Languages,
  FileText,
  Crown,
  Gamepad2,
} from 'lucide-react';

interface QuickPromptsProps {
  onSelectPrompt: (promptText: string) => void;
  disabled?: boolean;
}

interface PromptItem {
  icon: React.ReactNode;
  label: string;
  prompt: string;
  tag: string;
  tagColor: string;
  language: 'en' | 'hi';
}

export const QuickPrompts: React.FC<QuickPromptsProps> = ({ onSelectPrompt, disabled }) => {
  const [lang, setLang] = useState<'all' | 'hi' | 'en'>('all');

  const prompts: PromptItem[] = [
    // Hinglish / Hindi Prompts
    {
      icon: <Crown className="w-3.5 h-3.5 text-amber-400" />,
      label: 'Chess khelein?',
      prompt: 'Myraa, chess game kholo, chalo chess khelte hain!',
      tag: 'Chess & Games',
      tagColor: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      language: 'hi',
    },
    {
      icon: <Laptop className="w-3.5 h-3.5 text-cyan-400" />,
      label: 'Chrome kholo',
      prompt: 'Myraa, Chrome kholo.',
      tag: 'Desktop App',
      tagColor: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
      language: 'hi',
    },
    {
      icon: <FolderSearch className="w-3.5 h-3.5 text-amber-400" />,
      label: 'Downloads me folder banao',
      prompt: 'Downloads folder me ek new folder bana do naam Projects.',
      tag: 'Files & Folders',
      tagColor: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      language: 'hi',
    },
    {
      icon: <Code className="w-3.5 h-3.5 text-indigo-400" />,
      label: 'Momento flutter pub get',
      prompt: 'Momento project kholo, terminal open karo aur flutter pub get chalao.',
      tag: 'Developer Flow',
      tagColor: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30',
      language: 'hi',
    },
    {
      icon: <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />,
      label: 'WhatsApp pe Rahul ko message',
      prompt: 'WhatsApp kholo aur Rahul ko message bhejo: main 10 minute me aa raha hoon.',
      tag: 'WhatsApp',
      tagColor: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
      language: 'hi',
    },
    {
      icon: <Volume2 className="w-3.5 h-3.5 text-purple-400" />,
      label: 'Volume 70% karo',
      prompt: 'Computer ka volume 70 percent kar do.',
      tag: 'System Audio',
      tagColor: 'bg-purple-500/10 text-purple-300 border-purple-500/30',
      language: 'hi',
    },

    // English Prompts
    {
      icon: <Gamepad2 className="w-3.5 h-3.5 text-amber-400" />,
      label: 'Play Arcade Games',
      prompt: 'Myraa, open the games arcade so we can play together!',
      tag: '7 Games',
      tagColor: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      language: 'en',
    },
    {
      icon: <Laptop className="w-3.5 h-3.5 text-cyan-400" />,
      label: 'Open VS Code',
      prompt: 'Myraa, open VS Code.',
      tag: 'Desktop App',
      tagColor: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
      language: 'en',
    },
    {
      icon: <Globe className="w-3.5 h-3.5 text-pink-400" />,
      label: 'Go to YouTube',
      prompt: 'Myraa, go to YouTube and search lofi beats.',
      tag: 'Browser Action',
      tagColor: 'bg-pink-500/10 text-pink-300 border-pink-500/30',
      language: 'en',
    },
    {
      icon: <Terminal className="w-3.5 h-3.5 text-emerald-400" />,
      label: 'Run flutter doctor',
      prompt: 'Run flutter doctor in terminal.',
      tag: 'CommandGuard',
      tagColor: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
      language: 'en',
    },
    {
      icon: <Camera className="w-3.5 h-3.5 text-rose-400" />,
      label: 'Screen Awareness',
      prompt: "What's on my screen right now?",
      tag: 'Screenshot',
      tagColor: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
      language: 'en',
    },
    {
      icon: <Sparkles className="w-3.5 h-3.5 text-teal-400" />,
      label: 'System Diagnostics',
      prompt: "Check system status and CPU usage.",
      tag: 'Diagnostics',
      tagColor: 'bg-teal-500/10 text-teal-300 border-teal-500/30',
      language: 'en',
    },
    {
      icon: <FileText className="w-3.5 h-3.5 text-blue-400" />,
      label: 'Export conversation',
      prompt: 'Export our conversation transcript into a formatted markdown file.',
      tag: 'Export MD',
      tagColor: 'bg-blue-500/10 text-blue-300 border-blue-500/30',
      language: 'en',
    },
  ];

  const filteredPrompts = lang === 'all' ? prompts : prompts.filter((p) => p.language === lang);

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-1">
      <div className="flex items-center justify-between mb-1.5 px-1">
        <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-cyan-400" />
          Quick Voice Prompts
        </span>
        <div className="flex items-center gap-1 bg-slate-900/60 p-0.5 rounded-lg border border-slate-800 text-[10px]">
          <button
            onClick={() => setLang('all')}
            className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
              lang === 'all' ? 'bg-cyan-500/20 text-cyan-300 font-semibold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All
          </button>
          <button
            onClick={() => setLang('hi')}
            className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
              lang === 'hi' ? 'bg-cyan-500/20 text-cyan-300 font-semibold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Hinglish (हिंदी)
          </button>
          <button
            onClick={() => setLang('en')}
            className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
              lang === 'en' ? 'bg-cyan-500/20 text-cyan-300 font-semibold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            English
          </button>
        </div>
      </div>

      <div className="overflow-x-auto scrollbar-none pb-1">
        <div className="flex items-center gap-2 min-w-max">
          {filteredPrompts.map((item, idx) => (
            <button
              key={idx}
              onClick={() => onSelectPrompt(item.prompt)}
              disabled={disabled}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800/90 border border-slate-800/80 hover:border-slate-700 transition-all text-xs group disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-sm hover:scale-[1.02] active:scale-[0.98]"
            >
              <div className="p-1 rounded-lg bg-slate-800/80 group-hover:bg-slate-700 transition-colors">
                {item.icon}
              </div>
              <div className="text-left">
                <span className="font-medium text-slate-200 group-hover:text-cyan-300 transition-colors block">
                  {item.label}
                </span>
                <span className="text-[10px] text-slate-400 font-mono block truncate max-w-[150px]">
                  {item.prompt}
                </span>
              </div>
              <span
                className={`text-[9px] px-1.5 py-0.5 rounded-full border font-mono ml-1 ${item.tagColor}`}
              >
                {item.tag}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
