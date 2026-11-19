export type VoiceName = 'Zephyr' | 'Kore' | 'Puck' | 'Fenrir' | 'Charon';

export type PersonalityStyle = 'warm_friend' | 'empathetic_confidant' | 'playful_banter' | 'intellectual_muse' | 'calm_grounding';

export interface CompanionProfile {
  id: string;
  name: string;
  tagline: string;
  voice: VoiceName;
  voiceDescription: string;
  personality: PersonalityStyle;
  colorScheme: {
    primary: string;
    glow: string;
    accent: string;
    gradient: string;
  };
  sampleGreeting: string;
  systemPromptAddition: string;
}

export interface SearchCitation {
  title: string;
  url: string;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string;
  youtubeSearchQuery: string;
  audioUrl?: string;
  genre?: string;
}

export interface TranscriptMessage {
  id: string;
  role: 'user' | 'companion' | 'system';
  text: string;
  timestamp: Date;
  isPartial?: boolean;
  emotion?: 'warm' | 'excited' | 'thoughtful' | 'empathetic' | 'playful' | 'neutral';
  wasInterrupted?: boolean;
  musicTrack?: MusicTrack;
  searchCitations?: SearchCitation[];
  searchQuery?: string;
}

export interface SessionMemory {
  id: string;
  category: 'preference' | 'emotion' | 'fact' | 'goal' | 'topic';
  content: string;
  timestamp: Date;
  confidence?: number;
}

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';
export type CompanionState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'interrupted' | 'proactive';

export type ConversationActivity =
  | 'idle'
  | 'user-speaking'
  | 'assistant-speaking'
  | 'waiting-for-user'
  | 'proactive-thinking';

export interface AgiCognitiveEvent {
  id: string;
  timestamp: Date;
  type: 'perception' | 'reasoning' | 'memory_consolidation' | 'tool_execution' | 'autonomous_initiative';
  title: string;
  detail: string;
  status?: 'active' | 'completed' | 'synthesized';
}
