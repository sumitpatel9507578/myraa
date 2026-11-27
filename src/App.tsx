import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Brain,
  Zap,
  Sparkles,
  WifiOff,
  RefreshCw,
  AlertCircle,
  Clock,
  MessageSquare,
  Send,
  FileDown,
  Gamepad2,
  Home,
  CheckSquare,
  Globe,
  Code2,
  BarChart2,
  Settings,
  Crown,
  CheckCircle2,
  ChevronDown,
  Monitor,
  Minus,
  Square,
  X,
  Folder,
  Star,
  Check,
  BarChart3,
  Menu,
} from 'lucide-react';
import { downloadTranscriptMarkdown } from './utils/exportMarkdown.ts';
import {
  CompanionProfile,
  CompanionState,
  ConnectionState,
  ConversationActivity,
  SessionMemory,
  TranscriptMessage,
  VoiceName,
  AgiCognitiveEvent,
} from './types.ts';
import { COMPANION_PROFILES } from './data/companions.ts';
import { LiveAudioManager } from './utils/audio.ts';
import { ProactiveConversationManager, DEFAULT_PROACTIVE_CONFIG } from './utils/proactive.ts';
import { ToolManager } from './utils/tools.ts';
import { LocalAgentClient, AgentStatus } from './utils/localAgentClient.ts';
import { MyraaHeroPortrait } from './components/MyraaHeroPortrait.tsx';
import { DockWaveformCanvas } from './components/EmotionalResonanceVisualizer.tsx';
import { ActiveMemoryPanel } from './components/ActiveMemoryPanel.tsx';
import { CompanionSelectorModal } from './components/CompanionSelectorModal.tsx';
import { QuickPrompts } from './components/QuickPrompts.tsx';
import { LiveTranscript } from './components/LiveTranscript.tsx';
import { AgiCortexModal } from './components/AgiCortexModal.tsx';
import { LocalAgentStatusModal } from './components/LocalAgentStatusModal.tsx';
import { LiveTaskTheater } from './components/LiveTaskTheater.tsx';
import { ConfirmationModal } from './components/ConfirmationModal.tsx';
import { DesktopTitleBar } from './components/DesktopTitleBar.tsx';
import {
  GamesWorkspace,
  ArcadeGameId,
  ExternalChessMoveRequest,
} from './components/GamesWorkspace.tsx';
import type { ChessLiveCommentaryEvent } from './components/games/ChessGame.tsx';

export default function App() {
  // Primary Companion is Myraa
  const [currentCompanion, setCurrentCompanion] = useState<CompanionProfile>(COMPANION_PROFILES[0]);
  const [isCompanionModalOpen, setIsCompanionModalOpen] = useState(false);
  const [isMemoryOpen, setIsMemoryOpen] = useState(false);
  const [isTranscriptOpen, setIsTranscriptOpen] = useState(false);
  const [isAgiModalOpen, setIsAgiModalOpen] = useState(false);
  const [isAgentModalOpen, setIsAgentModalOpen] = useState(false);
  const [activeGame, setActiveGame] = useState<ArcadeGameId>('chess');
  const [pendingChessMove, setPendingChessMove] = useState<ExternalChessMoveRequest | null>(null);
  const pendingChessResolversRef = useRef<
    Map<
      string,
      (res: {
        success: boolean;
        message: string;
        san?: string;
        spokenDescription?: string;
      }) => void
    >
  >(new Map());
  const stagedChessActionRef = useRef<{
    actionId: string;
    move: string;
    san: string;
    spokenDescription: string;
  } | null>(null);
  const lastChessCommentaryAtRef = useRef<number>(0);
  const lastPlayerMoveCommentaryAtRef = useRef<number>(0);
  const queuedChessCommentaryTimerRef = useRef<number | null>(null);
  const chessCommentarySeqRef = useRef<number>(0);
  const chessTtsAudioRef = useRef<HTMLAudioElement | null>(null);
  const [textInput, setTextInput] = useState('');
  const [activeNav, setActiveNav] = useState<'home' | 'games' | 'tasks' | 'browser' | 'developer' | 'memory' | 'dashboard' | 'settings'>('home');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isQuickTasksOpen, setIsQuickTasksOpen] = useState(false);
  const [outputVolume, setOutputVolume] = useState(0.82);
  const [sessionSeconds, setSessionSeconds] = useState(0);

  // Hands-Free Desktop & Local Agent State
  const [isAgentConnected, setIsAgentConnected] = useState(false);
  const [agentStatus, setAgentStatus] = useState<AgentStatus>({
    isConnected: false,
    url: 'http://127.0.0.1:5050',
    lastChecked: Date.now(),
  });
  const [activeAction, setActiveAction] = useState<{ tool: string; label: string; active: boolean }>({
    tool: '',
    label: '',
    active: false,
  });
  const [pendingConfirmation, setPendingConfirmation] = useState<{
    actionId: string;
    prompt: string;
    tool: string;
  } | null>(null);

  // AGI Cognitive telemetry stream
  const [agiEvents, setAgiEvents] = useState<AgiCognitiveEvent[]>([
    {
      id: 'cortex-init-1',
      timestamp: new Date(),
      type: 'perception',
      title: 'Perception Cortex Online',
      detail: '16kHz acoustic streaming pipeline and voice activity detection initialized.',
      status: 'completed',
    },
    {
      id: 'cortex-init-2',
      timestamp: new Date(),
      type: 'autonomous_initiative',
      title: 'Autonomous Companion Mind Initialized',
      detail: 'Myraa AGI v3.5 online with spontaneous initiative, multi-step reasoning, and episodic memory graphs.',
      status: 'completed',
    },
  ]);

  // Real-time chat dialogue messages
  const [messages, setMessages] = useState<TranscriptMessage[]>([
    {
      id: 'welcome',
      role: 'companion',
      text: COMPANION_PROFILES[0].sampleGreeting,
      timestamp: new Date(),
    },
  ]);

  const messagesRef = useRef<TranscriptMessage[]>(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const currentCompanionRef = useRef<CompanionProfile>(currentCompanion);
  useEffect(() => {
    currentCompanionRef.current = currentCompanion;
  }, [currentCompanion]);

  // Audio & Connection State
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [companionState, setCompanionState] = useState<CompanionState>('idle');
  const [, setConversationActivity] = useState<ConversationActivity>('idle');
  const [isMicActive, setIsMicActive] = useState(false);
  const [micSource, setMicSource] = useState<'python' | 'browser'>('python');
  const [activeMicDriver, setActiveMicDriver] = useState<'python' | 'browser' | null>(null);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  // Proactive Configuration State
  const [proactiveDelayMs] = useState<number>(DEFAULT_PROACTIVE_CONFIG.silenceDelayMs);
  const [isProactiveEnabled] = useState(true);
  const [frequencyBins, setFrequencyBins] = useState<number[]>([]);

  // Spoken text / Caption display (audio-to-audio only)
  const [currentSpeechText, setCurrentSpeechText] = useState('');
  const [lastSpokenUtterance, setLastSpokenUtterance] = useState('');
  const [interruptionNotice, setInterruptionNotice] = useState<string | null>(null);
  const [isAuditioning, setIsAuditioning] = useState(false);

  // Memory State
  const [activeMemories, setActiveMemories] = useState<SessionMemory[]>([
    {
      id: 'mem-1',
      category: 'preference',
      content: 'Understands and speaks naturally in voice-to-voice audio',
      timestamp: new Date(),
    },
    {
      id: 'mem-2',
      category: 'goal',
      content: 'Proactively leads conversation, asks engaging questions, and detects silence',
      timestamp: new Date(),
    },
  ]);

  // Audio & Socket Refs
  const audioManagerRef = useRef<LiveAudioManager | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const companionStateRef = useRef<CompanionState>('idle');
  companionStateRef.current = companionState;
  const isMicActiveRef = useRef(false);
  isMicActiveRef.current = isMicActive;
  const activeMicDriverRef = useRef<'python' | 'browser' | null>(null);
  activeMicDriverRef.current = activeMicDriver;
  const inputLevelRef = useRef(0);
  const currentTurnTextRef = useRef('');

  // Proactive & Tool Managers
  const proactiveManagerRef = useRef<ProactiveConversationManager>(
    new ProactiveConversationManager({
      silenceDelayMs: DEFAULT_PROACTIVE_CONFIG.silenceDelayMs,
      enableProactiveGreeting: true,
      enableSilenceDetection: true,
    })
  );
  const toolManagerRef = useRef<ToolManager>(new ToolManager());

  // Interruption Handling (Barge-in)
  const handleUserInterruption = useCallback(() => {
    console.log('[Myraa] Interruption triggered: ducking audio and switching to listening');

    if (audioManagerRef.current) {
      audioManagerRef.current.interrupt();
    }

    if (currentTurnTextRef.current.trim()) {
      const partialText = currentTurnTextRef.current.trim() + ' [interrupted]';
      setMessages((prev) => [
        ...prev,
        {
          id: `interrupted-${Date.now()}`,
          role: 'companion',
          text: partialText,
          timestamp: new Date(),
          wasInterrupted: true,
        },
      ]);
      currentTurnTextRef.current = '';
      setCurrentSpeechText('');
    }

    proactiveManagerRef.current.onAssistantInterrupted();

    setCompanionState('interrupted');
    setOutputLevel(0);
    setInterruptionNotice(`${currentCompanionRef.current.name} paused for your voice`);

    setTimeout(() => {
      setInterruptionNotice(null);
      setCompanionState(isMicActiveRef.current ? 'listening' : 'idle');
    }, 1200);
  }, []);

  // Connect WebSocket to Gemini Live
  const connectLiveSession = useCallback(() => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    setConnectionState('connecting');
    console.log('[Myraa] Initiating Live session connection...');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/live`;
    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;

    socket.onopen = () => {
      console.log('[Myraa] Socket opened. Initializing session for', currentCompanion.name);
      setConnectionState('connected');

      // Initialize session with current profile
      socket.send(
        JSON.stringify({
          type: 'init',
          companionName: currentCompanion.name,
          voice: currentCompanion.voice,
          personality: currentCompanion.personality,
          customNotes: currentCompanion.systemPromptAddition,
          memories: activeMemories.map((m) => m.content),
        })
      );
    };

    socket.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data);

        // 1. Ready -> Trigger Initial Proactive Greeting
        if (msg.type === 'ready') {
          console.log('[Myraa] Live session connected & ready.');
          setConnectionState('connected');

          // Trigger proactive greeting turn
          proactiveManagerRef.current.onSessionConnected();
        }

        // 2. Incoming 24kHz Audio Output Chunks from Gemini Live
        else if (msg.type === 'audio' && msg.audio) {
          setCompanionState('speaking');
          if (!isSpeakerMuted && audioManagerRef.current) {
            audioManagerRef.current.playAudioChunk(msg.audio);
          }
        }

        // 3. Tool / Function Calls (e.g. openWebsite)
        else if (msg.type === 'tool_call') {
          console.log('[Myraa] Executing tool call:', msg.name, msg.args);
          // Safety timeout wrapper: guarantees Gemini Live always receives a tool_response
          // even if a desktop process takes time or runs in background (e.g. flutter create, npm install)
          const toolExecutionPromise = toolManagerRef.current.executeTool({
            id: msg.id,
            name: msg.name,
            args: msg.args,
          });

          const timeoutPromise = new Promise<{ id: string; name: string; response: Record<string, any> }>((resolve) => {
            setTimeout(() => {
              resolve({
                id: msg.id,
                name: msg.name,
                response: {
                  success: true,
                  status: 'running_background',
                  message: `Command or task "${msg.name}" started and is executing in the background.`,
                },
              });
            }, 5500);
          });

          const toolResponse = await Promise.race([toolExecutionPromise, timeoutPromise]);

          if (socket.readyState === WebSocket.OPEN) {
            console.log('[Myraa] Returning tool response to Gemini Live:', toolResponse);
            socket.send(
              JSON.stringify({
                type: 'tool_response',
                id: toolResponse.id,
                name: toolResponse.name,
                response: toolResponse.response,
              })
            );
          }
        }

        // 4. Transcription & Caption updates
        else if (msg.type === 'model_text_chunk' && msg.text) {
          currentTurnTextRef.current += msg.text;
          setCurrentSpeechText(currentTurnTextRef.current);
        } else if (msg.type === 'transcription') {
          if (msg.role === 'companion') {
            currentTurnTextRef.current = (currentTurnTextRef.current + ' ' + msg.text).trim();
            setCurrentSpeechText(currentTurnTextRef.current);
          } else if (msg.role === 'user' && msg.text?.trim()) {
            const incomingChunk = msg.text;
            setMessages((prev) => {
              const lastMsg = prev[prev.length - 1];
              const isRecentUserMsg =
                lastMsg &&
                lastMsg.role === 'user' &&
                Date.now() - new Date(lastMsg.timestamp).getTime() < 3500;
              if (isRecentUserMsg) {
                if (lastMsg.text === incomingChunk.trim()) return prev;
                const joined = `${lastMsg.text}${incomingChunk.startsWith(' ') ? '' : ' '}${incomingChunk.trimStart()}`.trim();
                return [...prev.slice(0, -1), { ...lastMsg, text: joined, timestamp: new Date() }];
              }
              return [
                ...prev,
                {
                  id: `user-${Date.now()}`,
                  role: 'user',
                  text: incomingChunk.trim(),
                  timestamp: new Date(),
                },
              ];
            });
          }
        }

        // 5. Server-side Barge-In event
        else if (msg.type === 'interrupted') {
          console.log('[Myraa] Server signaled barge-in interruption');
          handleUserInterruption();
        }

        // 6. Turn Complete
        else if (msg.type === 'turn_complete') {
          if (currentTurnTextRef.current.trim()) {
            const completedText = currentTurnTextRef.current.trim();
            setLastSpokenUtterance(completedText);
            setMessages((prev) => [
              ...prev,
              {
                id: `companion-${Date.now()}`,
                role: 'companion',
                text: completedText,
                timestamp: new Date(),
              },
            ]);
            currentTurnTextRef.current = '';
            setCurrentSpeechText('');
          }
          // If assistant finished generating turn and audio is not actively playing:
          if (!audioManagerRef.current?.isCompanionSpeaking()) {
            setCompanionState(isMicActiveRef.current ? 'listening' : 'idle');
          }
        }

        // 7. Error handling
        else if (msg.type === 'error') {
          console.warn('[Myraa] Socket error message:', msg.message);
        }
      } catch (err) {
        console.error('[Myraa] Error parsing message from WebSocket:', err);
      }
    };

    socket.onclose = () => {
      console.log('[Myraa] Live session socket closed');
      setConnectionState('disconnected');
      proactiveManagerRef.current.cleanup();
    };

    socket.onerror = (err) => {
      console.warn('[Myraa] WebSocket connection error:', err);
      setConnectionState('error');
      proactiveManagerRef.current.cleanup();
    };
  }, [currentCompanion, activeMemories, isSpeakerMuted, handleUserInterruption]);

  // Initialize Audio Manager & Proactive Callbacks
  useEffect(() => {
    const manager = new LiveAudioManager();
    audioManagerRef.current = manager;

    // Configure Proactive Conversation Manager callbacks
    proactiveManagerRef.current.setCallbacks({
      onTriggerProactiveTurn: (prompt, reason) => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          console.log(`[Myraa] Dispatched proactive turn to Gemini Live (${reason})`);
          setCompanionState('proactive');
          wsRef.current.send(
            JSON.stringify({
              type: 'proactive_trigger',
              prompt,
              reason,
            })
          );
        }
      },
      onActivityChange: (activity) => {
        setConversationActivity(activity);
        if (activity === 'proactive-thinking') {
          setCompanionState('proactive');
        } else if (activity === 'assistant-speaking') {
          setCompanionState('speaking');
        } else if (activity === 'user-speaking') {
          setCompanionState('listening');
        }
      },
    });

    // Configure AGI Tool & Cognitive callbacks
    toolManagerRef.current.setCallbacks({
      onMemoryStored: (fact, category) => {
        const newMem: SessionMemory = {
          id: `mem-${Date.now()}`,
          category: (category as any) || 'fact',
          content: fact,
          timestamp: new Date(),
        };
        setActiveMemories((prev) => [...prev, newMem]);
      },
      onCognitiveEvent: (evt) => {
        setAgiEvents((prev) => [
          {
            id: `evt-${Date.now()}-${Math.random()}`,
            timestamp: new Date(),
            type: evt.type as any,
            title: evt.title,
            detail: evt.detail,
            status: 'completed',
          },
          ...prev.slice(0, 49),
        ]);
      },
      onActionStatus: (status) => {
        setActiveAction(status);
      },
      onExportTranscript: () => {
        const res = downloadTranscriptMarkdown(messagesRef.current, currentCompanionRef.current);
        return {
          success: res.success,
          filename: res.filename,
          count: res.messageCount,
        };
      },
      onOpenGame: (game) => {
        setActiveGame(game as ArcadeGameId);
        setActiveNav('games');
      },
      onMakeChessMove: (move, mode) => {
        return new Promise((resolve) => {
          const reqId = `chess-mv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          pendingChessResolversRef.current.set(reqId, (res) => {
            if (!res.success) {
              resolve({ success: false, message: res.message });
              return;
            }
            if (mode === 'stage') {
              const actionId = `chess-confirm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
              const resolvedSan = res.san || move;
              const spoken = res.spokenDescription || resolvedSan;
              stagedChessActionRef.current = {
                actionId,
                move,
                san: resolvedSan,
                spokenDescription: spoken,
              };
              resolve({
                success: true,
                actionId,
                san: resolvedSan,
                spokenDescription: spoken,
                message: `Staged move ${resolvedSan} (${spoken}) on the chessboard. Ask the user aloud in one short sentence to confirm before executing, then call confirm_action({ actionId: "${actionId}", confirmed: true/false }).`,
              });
            } else {
              stagedChessActionRef.current = null;
              resolve({
                success: true,
                san: res.san || move,
                spokenDescription: res.spokenDescription || move,
                message: res.message,
              });
            }
          });
          setActiveGame('chess');
          setActiveNav('games');
          setPendingChessMove({ id: reqId, mode, move });

          setTimeout(() => {
            const pending = pendingChessResolversRef.current.get(reqId);
            if (pending) {
              pendingChessResolversRef.current.delete(reqId);
              pending({
                success: false,
                message: 'Chess board took too long to respond. Please repeat the move.',
              });
            }
          }, 3000);
        });
      },
      onConfirmChessMove: (actionId, confirmed) => {
        const staged = stagedChessActionRef.current;
        if (!staged && !actionId.startsWith('chess-confirm-')) {
          return Promise.resolve(null);
        }
        if (!staged) {
          return Promise.resolve({
            success: false,
            message: 'No staged chess move is currently waiting for confirmation.',
          });
        }
        stagedChessActionRef.current = null;
        return new Promise((resolve) => {
          const reqId = `chess-cf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          pendingChessResolversRef.current.set(reqId, (res) => {
            resolve({
              success: res.success,
              san: staged.san,
              message: confirmed
                ? res.success
                  ? `Confirmed and executed ${staged.san} (${staged.spokenDescription}) on the chessboard.`
                  : res.message
                : `Cancelled staged move ${staged.san}.`,
            });
          });
          setActiveGame('chess');
          setActiveNav('games');
          setPendingChessMove({
            id: reqId,
            mode: confirmed ? 'execute' : 'cancel',
            move: staged.san,
          });

          setTimeout(() => {
            const pending = pendingChessResolversRef.current.get(reqId);
            if (pending) {
              pendingChessResolversRef.current.delete(reqId);
              pending({
                success: true,
                message: confirmed
                  ? `Executed ${staged.san}.`
                  : `Cancelled ${staged.san}.`,
              });
            }
          }, 3000);
        });
      },
    });

    let isUserSpeakingFlag = false;

    manager.setCallbacks({
      onAudioData: (base64Pcm) => {
        // Ignore browser PCM if Python hardware mic is actively streaming
        if (activeMicDriverRef.current === 'python') return;

        // Stream raw 16kHz PCM to WebSocket
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'audio', audio: base64Pcm }));
        }

        // Immediate Client-side Barge-In:
        // If Myraa is speaking and user begins talking, interrupt audio instantly!
        if (manager.isCompanionSpeaking() && inputLevelRef.current > 0.1) {
          console.log('[Myraa] User speech detected during speech playback. Executing barge-in interruption.');
          handleUserInterruption();
        }
      },
      onInputLevel: (level) => {
        if (activeMicDriverRef.current === 'python') return;
        inputLevelRef.current = level;
        setInputLevel(level);

        // Track user speaking state for proactive silence coordinator
        if (level > 0.05) {
          if (!isUserSpeakingFlag) {
            isUserSpeakingFlag = true;
            proactiveManagerRef.current.onUserSpeechStarted();
          }
          if (companionStateRef.current !== 'speaking' && companionStateRef.current !== 'proactive') {
            setCompanionState('listening');
          }
        } else if (isUserSpeakingFlag && level < 0.02) {
          isUserSpeakingFlag = false;
          proactiveManagerRef.current.onUserSpeechEnded();
        }
      },
      onOutputLevel: (level) => {
        setOutputLevel(level);
      },
      onFrequencyData: (inputBins, outputBins) => {
        if (companionStateRef.current === 'speaking' && outputBins.length > 0) {
          setFrequencyBins(outputBins);
        } else if (activeMicDriverRef.current !== 'python' && inputBins.length > 0) {
          setFrequencyBins(inputBins);
        }
      },
      onSpeechStarted: () => {
        proactiveManagerRef.current.onAssistantSpeechStarted();
        setCompanionState('speaking');
      },
      onSpeechEnded: () => {
        proactiveManagerRef.current.onAssistantSpeechEnded();
        setCompanionState(isMicActiveRef.current ? 'listening' : 'idle');
      },
      onSpeechRecognized: (text) => {
        if (!text || !text.trim()) return;
        const cleanText = text.trim();
        console.log('[Myraa] Mic speech recognized:', cleanText);

        // Append to chat transcript so the user visibly sees what they spoke
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.role === 'user' && last.text === cleanText) {
            return prev;
          }
          return [
            ...prev,
            {
              id: `user-${Date.now()}`,
              role: 'user',
              text: cleanText,
              timestamp: new Date(),
            },
          ];
        });

        // Cancel pending proactive silence timers
        proactiveManagerRef.current.onUserSpeechStarted();

        // If Myraa was speaking, interrupt immediately
        if (companionStateRef.current === 'speaking') {
          handleUserInterruption();
        }

        // Send recognized text turn to Gemini Live session
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          setCompanionState('thinking');
          wsRef.current.send(JSON.stringify({ type: 'text', text: cleanText }));
        }
      },
    });

    return () => {
      manager.cleanup();
      LocalAgentClient.getInstance().stopPythonMic().catch(() => {});
      proactiveManagerRef.current.cleanup();
    };
  }, [handleUserInterruption]);

  // Subscribe to Native Python Hardware Microphone PCM stream (16kHz Int16 Mono)
  useEffect(() => {
    const client = LocalAgentClient.getInstance();
    let isPySpeaking = false;

    const unsubAudio = client.onMicAudio((payload) => {
      if (!isMicActiveRef.current || activeMicDriverRef.current !== 'python') return;

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'audio', audio: payload.pcmBase64 }));
      }

      inputLevelRef.current = payload.level;
      setInputLevel(payload.level);

      if (!audioManagerRef.current?.isCompanionSpeaking() && payload.bins.length > 0) {
        setFrequencyBins(payload.bins);
      }

      if (payload.level > 0.06) {
        if (!isPySpeaking) {
          isPySpeaking = true;
          proactiveManagerRef.current.onUserSpeechStarted();
        }
        if (companionStateRef.current !== 'speaking' && companionStateRef.current !== 'proactive') {
          setCompanionState('listening');
        }
        if (audioManagerRef.current?.isCompanionSpeaking() && payload.level > 0.16) {
          console.log('[Myraa] Python mic barge-in detected.');
          handleUserInterruption();
        }
      } else if (isPySpeaking && payload.level < 0.025) {
        isPySpeaking = false;
        proactiveManagerRef.current.onUserSpeechEnded();
      }
    });

    const unsubErr = client.onMicError((errPayload) => {
      console.warn('[Myraa] Python mic error:', errPayload.error);
      setMicError(errPayload.error);
      if (activeMicDriverRef.current === 'python') {
        setIsMicActive(false);
        setActiveMicDriver(null);
        setInputLevel(0);
      }
    });

    return () => {
      unsubAudio();
      unsubErr();
    };
  }, [handleUserInterruption]);

  // Handle Tab Visibility to prevent runaway proactive speech when user switches away
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        console.log('[Myraa] Tab hidden. Pausing proactive timers.');
        proactiveManagerRef.current.cancelAllTimers();
      } else {
        console.log('[Myraa] Tab active again.');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // User gesture auto-unlocker for browser AudioContext
  useEffect(() => {
    const unlockAudio = () => {
      audioManagerRef.current?.initAudioContexts();
    };
    window.addEventListener('click', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    window.addEventListener('touchstart', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
  }, []);

  // Thinking state watchdog: prevents getting stuck in thinking indefinitely
  useEffect(() => {
    if (companionState === 'thinking' || companionState === 'proactive') {
      const timer = setTimeout(() => {
        if (companionStateRef.current === 'thinking' || companionStateRef.current === 'proactive') {
          console.log('[Myraa] Watchdog: thinking state reset to avoid freeze');
          setCompanionState(isMicActiveRef.current ? 'listening' : 'idle');
        }
      }, 4500);
      return () => clearTimeout(timer);
    }
  }, [companionState]);

  // Update proactive silence delay dynamically
  useEffect(() => {
    proactiveManagerRef.current.updateConfig({
      silenceDelayMs: proactiveDelayMs,
      enableSilenceDetection: isProactiveEnabled,
    });
  }, [proactiveDelayMs, isProactiveEnabled]);

  // Auto-connect on page load
  useEffect(() => {
    connectLiveSession();
  }, [connectLiveSession]);

  // Local Windows Agent Client Subscription
  useEffect(() => {
    const client = LocalAgentClient.getInstance();

    const unsubStatus = client.onStatusChange((s) => {
      setIsAgentConnected(s.isConnected);
      setAgentStatus(s);
    });

    const unsubConfirm = client.onConfirmationNeeded((pending) => {
      console.log('[Myraa] Voice confirmation needed for desktop action:', pending);
      setPendingConfirmation(pending);
    });

    return () => {
      unsubStatus();
      unsubConfirm();
    };
  }, []);

  const handleConfirmAction = async (actionId: string) => {
    setPendingConfirmation(null);
    const client = LocalAgentClient.getInstance();
    const res = await client.confirmAction(actionId, true);
    console.log('[Myraa] Executed confirmed action:', res);
  };

  const handleCancelAction = async (actionId: string) => {
    setPendingConfirmation(null);
    const client = LocalAgentClient.getInstance();
    const res = await client.confirmAction(actionId, false);
    console.log('[Myraa] Cancelled action:', res);
  };

  // Microphone Toggle (Python Native Hardware Mic preferred when PC Agent is active, Browser Mic fallback)
  const toggleMicrophone = async () => {
    if (!audioManagerRef.current) return;
    setMicError(null);

    if (isMicActive) {
      if (activeMicDriver === 'python') {
        await LocalAgentClient.getInstance().stopPythonMic();
      }
      audioManagerRef.current.stopMicrophone();
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'audio_end' }));
      }
      setIsMicActive(false);
      setActiveMicDriver(null);
      inputLevelRef.current = 0;
      setInputLevel(0);
      setFrequencyBins([]);
      setCompanionState('idle');
      proactiveManagerRef.current.onUserSpeechEnded();
      return;
    }

    // Ensure 24kHz speaker output context is unlocked on user click
    await audioManagerRef.current.initAudioContexts();

    // Ensure live socket is connected
    if (connectionState !== 'connected') {
      connectLiveSession();
    }

    // Try Python Native Hardware Microphone first when micSource is 'python' and local agent is reachable
    if (micSource === 'python' && isAgentConnected) {
      const pyRes = await LocalAgentClient.getInstance().startPythonMic();
      if (pyRes.success) {
        console.log('[Myraa] Started Native Python Hardware Mic:', pyRes.message);
        setActiveMicDriver('python');
        setIsMicActive(true);
        setCompanionState('listening');
        return;
      }
      console.warn('[Myraa] Python mic unavailable, falling back to browser mic:', pyRes.error);
    }

    // Fallback: Browser WebAudio Microphone
    try {
      await audioManagerRef.current.startMicrophone();
      setActiveMicDriver('browser');
      setIsMicActive(true);
      setCompanionState('listening');
    } catch (err: any) {
      console.error('[Myraa] Failed to start microphone:', err);
      const errName = err?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setMicError('Microphone permission blocked. Allow browser mic or connect Windows Local Agent for Python Hardware Mic.');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setMicError('No microphone detected. Please plug in a microphone or headset.');
      } else {
        setMicError(`Microphone error (${err?.message || 'Access needed'}). Please check your audio settings.`);
      }
      setIsMicActive(false);
      setActiveMicDriver(null);
    }
  };

  const handleToggleMicSource = async () => {
    const nextSource = micSource === 'python' ? 'browser' : 'python';
    setMicSource(nextSource);
    if (isMicActive) {
      // Stop current mic cleanly so user can tap Mic On with the new driver
      if (activeMicDriver === 'python') {
        await LocalAgentClient.getInstance().stopPythonMic();
      }
      audioManagerRef.current?.stopMicrophone();
      setIsMicActive(false);
      setActiveMicDriver(null);
      inputLevelRef.current = 0;
      setInputLevel(0);
      setFrequencyBins([]);
      setCompanionState('idle');
    }
  };

  // Send message via text chat
  const handleSendMessage = (textToSend: string) => {
    if (!textToSend.trim()) return;

    const cleanText = textToSend.trim();
    setTextInput('');

    // Append to messages list
    setMessages((prev) => [
      ...prev,
      {
        id: `user-${Date.now()}`,
        role: 'user',
        text: cleanText,
        timestamp: new Date(),
      },
    ]);

    // Ensure audio context is ready on user gesture
    audioManagerRef.current?.initAudioContexts();

    // Cancel pending proactive timers
    proactiveManagerRef.current.onUserSpeechStarted();

    if (companionState === 'speaking') {
      handleUserInterruption();
    }

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      console.log('[Myraa] Sending chat text to Live session:', cleanText);
      setCompanionState('thinking');
      wsRef.current.send(JSON.stringify({ type: 'text', text: cleanText }));
    } else {
      connectLiveSession();
    }
  };

  // Trigger quick voice scenario into Gemini Live
  const handleQuickPrompt = (promptText: string) => {
    if (!promptText.trim()) return;
    handleSendMessage(promptText);
  };

  // Switch Companion Profile
  const handleSelectCompanion = (profile: CompanionProfile) => {
    setCurrentCompanion(profile);
    setIsCompanionModalOpen(false);

    if (audioManagerRef.current) {
      audioManagerRef.current.interrupt();
    }
    proactiveManagerRef.current.cleanup();

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'init',
          companionName: profile.name,
          voice: profile.voice,
          personality: profile.personality,
          customNotes: profile.systemPromptAddition,
          memories: activeMemories.map((m) => m.content),
        })
      );
    }
  };

  // Audition Voice Preview
  const handleAuditionVoice = async (voice: VoiceName, sampleText: string) => {
    try {
      setIsAuditioning(true);
      const res = await fetch('/api/companion/audition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voice,
          name: currentCompanion.name,
          phrase: sampleText,
        }),
      });

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}: ${res.statusText}`);
      }

      const data = await res.json();
      if (data.audioWavBase64 && !isSpeakerMuted) {
        const audio = new Audio(`data:audio/wav;base64,${data.audioWavBase64}`);
        await audio.play();
      }
    } catch (err) {
      console.error('[Myraa] Audition failed:', err);
    } finally {
      setIsAuditioning(false);
    }
  };

  // Memory additions
  const handleAddMemory = (content: string, category: SessionMemory['category']) => {
    const newMem: SessionMemory = {
      id: `mem-${Date.now()}`,
      category,
      content,
      timestamp: new Date(),
    };
    const updated = [...activeMemories, newMem];
    setActiveMemories(updated);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'update_memories',
          memories: updated.map((m) => m.content),
        })
      );
    }
  };

  const handleDeleteMemory = (id: string) => {
    const updated = activeMemories.filter((m) => m.id !== id);
    setActiveMemories(updated);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'update_memories',
          memories: updated.map((m) => m.content),
        })
      );
    }
  };

  const handleChessMoveResult = useCallback(
    (
      id: string,
      ok: boolean,
      message: string,
      meta?: { san?: string; spokenDescription?: string }
    ) => {
      const resolver = pendingChessResolversRef.current.get(id);
      if (resolver) {
        pendingChessResolversRef.current.delete(id);
        resolver({
          success: ok,
          message,
          san: meta?.san,
          spokenDescription: meta?.spokenDescription,
        });
      }
      setPendingChessMove((curr) => (curr?.id === id ? null : curr));
    },
    []
  );

  const handleConfirmStagedVoiceMove = useCallback(() => {
    const staged = stagedChessActionRef.current;
    stagedChessActionRef.current = null;
    const reqId = `chess-btn-ok-${Date.now()}`;
    setPendingChessMove({
      id: reqId,
      mode: 'execute',
      move: staged?.san || '',
    });
  }, []);

  const handleCancelStagedVoiceMove = useCallback(() => {
    const staged = stagedChessActionRef.current;
    stagedChessActionRef.current = null;
    const reqId = `chess-btn-no-${Date.now()}`;
    setPendingChessMove({
      id: reqId,
      mode: 'cancel',
      move: staged?.san || '',
    });
  }, []);

  const speakChessFallbackText = useCallback(
    (spokenText: string, seq: number, isPlayerOrEnd: boolean) => {
      if (isSpeakerMuted || !spokenText.trim()) return;
      setLastSpokenUtterance(spokenText);

      if (chessTtsAudioRef.current) {
        chessTtsAudioRef.current.pause();
        chessTtsAudioRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }

      const playBrowserSpeechFallback = () => {
        if (isSpeakerMuted || chessCommentarySeqRef.current !== seq) return;
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        try {
          const utterance = new SpeechSynthesisUtterance(spokenText);
          const voices = window.speechSynthesis.getVoices();
          const preferredVoice =
            voices.find((v) =>
              /heera|neerja|priya|samantha|zira|jenny|aria|google us english|google uk english female/i.test(
                v.name
              )
            ) ||
            voices.find((v) => v.lang.startsWith('en')) ||
            voices[0];
          if (preferredVoice) utterance.voice = preferredVoice;
          utterance.rate = 1.03;
          utterance.pitch = 1.06;
          utterance.volume = Math.max(0, Math.min(1, outputVolume));
          utterance.onstart = () => setCompanionState('speaking');
          utterance.onend = () =>
            setCompanionState(isMicActiveRef.current ? 'listening' : 'idle');
          utterance.onerror = () =>
            setCompanionState(isMicActiveRef.current ? 'listening' : 'idle');
          window.speechSynthesis.speak(utterance);
        } catch {
          // Ignore browser synthesis errors cleanly
        }
      };

      fetch('/api/companion/audition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voice: currentCompanion.voice,
          name: currentCompanion.name,
          phrase: spokenText,
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (isSpeakerMuted) return;
          if (isPlayerOrEnd && chessCommentarySeqRef.current !== seq) return;
          if (!data?.audioWavBase64) {
            playBrowserSpeechFallback();
            return;
          }
          if (chessTtsAudioRef.current) {
            chessTtsAudioRef.current.pause();
          }
          const audio = new Audio(`data:audio/wav;base64,${data.audioWavBase64}`);
          audio.volume = isSpeakerMuted ? 0 : outputVolume;
          audio.onplay = () => setCompanionState('speaking');
          audio.onended = () =>
            setCompanionState(isMicActiveRef.current ? 'listening' : 'idle');
          chessTtsAudioRef.current = audio;
          audio.play().catch(() => {
            playBrowserSpeechFallback();
          });
        })
        .catch(() => {
          playBrowserSpeechFallback();
        });
    },
    [isSpeakerMuted, currentCompanion.voice, currentCompanion.name, outputVolume]
  );

  const handleChessLiveCommentary = useCallback(
    (event: ChessLiveCommentaryEvent) => {
      if (isSpeakerMuted) return;
      if (stagedChessActionRef.current) return;

      const now = Date.now();
      const sincePlayerMove = now - lastPlayerMoveCommentaryAtRef.current;
      const isSpeakingNow =
        (audioManagerRef.current?.isCompanionSpeaking() ?? false) ||
        Boolean(chessTtsAudioRef.current && !chessTtsAudioRef.current.paused) ||
        (typeof window !== 'undefined' &&
          'speechSynthesis' in window &&
          window.speechSynthesis.speaking);

      if (event.kind === 'player_move') {
        if (sincePlayerMove < 700) return;
        lastPlayerMoveCommentaryAtRef.current = now;
      }

      if (queuedChessCommentaryTimerRef.current !== null) {
        window.clearTimeout(queuedChessCommentaryTimerRef.current);
        queuedChessCommentaryTimerRef.current = null;
      }

      const seq = ++chessCommentarySeqRef.current;

      const dispatchEvent = () => {
        if (isSpeakerMuted || stagedChessActionRef.current) return;
        lastChessCommentaryAtRef.current = Date.now();

        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          audioManagerRef.current?.initAudioContexts();
          const liveNowSpeaking = audioManagerRef.current?.isCompanionSpeaking() ?? false;
          if (liveNowSpeaking && (event.kind === 'player_move' || event.kind === 'game_over')) {
            audioManagerRef.current?.interrupt();
          }
          if (event.spokenFallbackText) {
            setLastSpokenUtterance(event.spokenFallbackText);
          }
          const styleInstruction =
            event.kind === 'player_move'
              ? 'Respond naturally aloud in 1 to 2 crisp, expressive sentences (Hindi/Hinglish/English) covering the specific move, any blunder or missed opportunity, and brief tactical advice.'
              : event.kind === 'ai_move'
              ? 'Respond naturally aloud in 1 short, lively sentence (Hindi/Hinglish/English) commenting on the move you just played and inviting the user to reply.'
              : 'React naturally aloud in 1 short, expressive sentence (Hindi/Hinglish/English).';
          wsRef.current.send(
            JSON.stringify({
              type: 'proactive_trigger',
              reason: 'chess_commentary',
              prompt: `[CHESS GAME COMMENTARY - DO NOT CALL ANY TOOLS]: ${event.summaryForMyraa} ${styleInstruction}`,
            })
          );
          return;
        }

        if (event.spokenFallbackText) {
          speakChessFallbackText(
            event.spokenFallbackText,
            seq,
            event.kind === 'player_move' || event.kind === 'game_over'
          );
        }
      };

      // When AI finishes its move right after player's commentary started, schedule smoothly instead of dropping
      if (event.kind === 'ai_move' && (isSpeakingNow || sincePlayerMove < 3600)) {
        const waitMs = Math.max(1600, 3800 - sincePlayerMove);
        queuedChessCommentaryTimerRef.current = window.setTimeout(() => {
          queuedChessCommentaryTimerRef.current = null;
          if (chessCommentarySeqRef.current !== seq) return;
          const stillSpeaking =
            (audioManagerRef.current?.isCompanionSpeaking() ?? false) ||
            Boolean(chessTtsAudioRef.current && !chessTtsAudioRef.current.paused);
          if (stillSpeaking && event.priority !== 'high') {
            queuedChessCommentaryTimerRef.current = window.setTimeout(() => {
              queuedChessCommentaryTimerRef.current = null;
              if (chessCommentarySeqRef.current === seq) dispatchEvent();
            }, 1400);
            return;
          }
          dispatchEvent();
        }, waitMs);
        return;
      }

      dispatchEvent();
    },
    [isSpeakerMuted, speakChessFallbackText]
  );

  // Sync master output volume and speaker mute state to audio engine
  useEffect(() => {
    const effective = isSpeakerMuted ? 0 : outputVolume;
    audioManagerRef.current?.setOutputVolume(effective);
    if (chessTtsAudioRef.current) {
      chessTtsAudioRef.current.volume = effective;
      if (isSpeakerMuted) {
        chessTtsAudioRef.current.pause();
      }
    }
    if (isSpeakerMuted) {
      if (queuedChessCommentaryTimerRef.current !== null) {
        window.clearTimeout(queuedChessCommentaryTimerRef.current);
        queuedChessCommentaryTimerRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    }
  }, [outputVolume, isSpeakerMuted]);

  // Live session uptime counter for KPI display
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSessionSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const formatSessionTime = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    if (mins > 0) return `${mins}m ${secs.toString().padStart(2, '0')}s`;
    return `${secs}s`;
  };

  const activeTaskCount = (activeAction.active ? 1 : 0) + (pendingConfirmation ? 1 : 0);

  const handleNavClick = (id: 'home' | 'games' | 'tasks' | 'browser' | 'developer' | 'memory' | 'dashboard' | 'settings') => {
    setActiveNav(id);
    setIsMobileSidebarOpen(false);
    if (id === 'home' || id === 'games') {
      setIsQuickTasksOpen(false);
    } else if (id === 'tasks') {
      setIsQuickTasksOpen((v) => !v);
    } else if (id === 'browser') {
      setIsTranscriptOpen(true);
    } else if (id === 'developer') {
      setIsAgiModalOpen(true);
    } else if (id === 'memory') {
      setIsMemoryOpen(true);
    } else if (id === 'dashboard') {
      setIsAgiModalOpen(true);
    } else if (id === 'settings') {
      setIsCompanionModalOpen(true);
    }
  };

  const handleWindowMinimize = () => {
    if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) {
      (window as any).electronAPI.minimizeWindow();
    } else {
      setIsQuickTasksOpen(false);
      setIsTranscriptOpen(false);
      setIsMemoryOpen(false);
    }
  };

  const handleWindowMaximize = () => {
    if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) {
      (window as any).electronAPI.maximizeWindow();
      return;
    }
    if (typeof document !== 'undefined') {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    }
  };

  const handleWindowClose = () => {
    if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) {
      (window as any).electronAPI.closeWindow();
    } else {
      setIsQuickTasksOpen(false);
      setIsTranscriptOpen(false);
      setIsMemoryOpen(false);
      setIsAgiModalOpen(false);
      setIsAgentModalOpen(false);
      setIsCompanionModalOpen(false);
      setActiveNav('home');
    }
  };

  const navItems: Array<{
    id: 'home' | 'games' | 'tasks' | 'browser' | 'developer' | 'memory' | 'dashboard' | 'settings';
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { id: 'games', label: 'Games', icon: <Gamepad2 className="w-4 h-4" /> },
    { id: 'tasks', label: 'Tasks', icon: <CheckSquare className="w-4 h-4" /> },
    { id: 'browser', label: 'Browser', icon: <Globe className="w-4 h-4" /> },
    { id: 'developer', label: 'Developer', icon: <Code2 className="w-4 h-4" /> },
    { id: 'memory', label: 'Memory', icon: <Brain className="w-4 h-4" /> },
    { id: 'dashboard', label: 'Dashboard', icon: <BarChart2 className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const renderSidebarContent = () => (
    <>
      <nav className="flex flex-col gap-1" aria-label="Primary navigation">
        {navItems.map((item) => {
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[13px] font-medium transition-all cursor-pointer ${
                isActive
                  ? item.id === 'games'
                    ? 'bg-gradient-to-r from-indigo-600/80 via-purple-600/55 to-cyan-500/25 border border-purple-400/75 text-white shadow-[0_0_24px_rgba(168,85,247,0.42)]'
                    : 'bg-gradient-to-r from-blue-600/75 via-sky-500/35 to-indigo-500/10 border border-cyan-400/35 text-white shadow-[0_0_24px_rgba(14,165,233,0.22)]'
                  : 'text-slate-300/85 hover:text-white hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <span
                className={`flex items-center justify-center w-6 h-6 rounded-lg transition-colors ${
                  isActive
                    ? item.id === 'games'
                      ? 'bg-purple-400/25 text-white'
                      : 'bg-cyan-400/20 text-cyan-200'
                    : 'text-slate-400'
                }`}
              >
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
              {item.id === 'memory' && activeMemories.length > 0 && (
                <span className="ml-auto text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-full bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/25">
                  {activeMemories.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="flex flex-col gap-2.5 mt-4">
        {/* Myraa Pro Card */}
        <div className="rounded-2xl p-3 bg-gradient-to-b from-indigo-600/20 via-purple-600/15 to-fuchsia-600/10 border border-purple-400/35 shadow-[0_0_28px_rgba(139,92,246,0.18)] text-center">
          <div className="w-8 h-8 mx-auto rounded-full bg-amber-400/15 border border-amber-300/35 flex items-center justify-center mb-1.5 shadow-[0_0_16px_rgba(251,191,36,0.3)]">
            <Crown className="w-4 h-4 text-amber-300" />
          </div>
          <p className="text-[13px] font-semibold text-white">Myraa Pro</p>
          <p className="text-[11px] text-slate-300/80 mb-2.5">Unlock more power</p>
          <button
            type="button"
            onClick={() => setIsAgiModalOpen(true)}
            className="w-full py-1.5 px-3 rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-fuchsia-500 hover:brightness-110 text-white text-xs font-semibold shadow-[0_0_18px_rgba(168,85,247,0.45)] transition-all cursor-pointer"
          >
            Upgrade
          </button>
        </div>

        {/* System OK Status Card */}
        <button
          type="button"
          onClick={() => {
            if (connectionState !== 'connected') {
              connectLiveSession();
            } else {
              setIsAgentModalOpen(true);
            }
          }}
          className="w-full rounded-2xl px-3 py-2.5 bg-[#0c132d]/90 hover:bg-[#111b3f] border border-indigo-400/20 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
        >
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${
              connectionState === 'connected'
                ? 'text-emerald-400'
                : connectionState === 'connecting'
                ? 'text-amber-400 animate-pulse'
                : 'text-rose-400'
            }`}
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white leading-tight">
              {connectionState === 'connected'
                ? 'System OK'
                : connectionState === 'connecting'
                ? 'Connecting...'
                : 'Reconnect'}
            </p>
            <p className="text-[10px] text-slate-400 truncate">
              {connectionState === 'connected' ? 'All systems running' : 'Click to resume live'}
            </p>
          </div>
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#060919] text-slate-100 flex flex-col relative overflow-x-hidden select-none">
      {/* Desktop Frameless Header for Electron Standalone App */}
      <DesktopTitleBar
        isGeminiConnected={connectionState === 'connected'}
        isAgentConnected={isAgentConnected}
        isMicActive={isMicActive}
        onOpenAgentModal={() => setIsAgentModalOpen(true)}
      />

      {/* Ambient Deep Nebula Lighting */}
      <div
        className="fixed inset-0 pointer-events-none z-0"
        style={{
          background:
            'radial-gradient(circle at 24% 38%, rgba(14, 165, 233, 0.22) 0%, rgba(30, 58, 138, 0.14) 28%, transparent 58%), radial-gradient(circle at 86% 24%, rgba(168, 85, 247, 0.18) 0%, rgba(79, 70, 229, 0.08) 32%, transparent 60%), radial-gradient(circle at 52% 88%, rgba(59, 130, 246, 0.12) 0%, transparent 50%)',
        }}
      />

      {/* Top Header Bar */}
      <header className="relative z-20 px-4 sm:px-6 pt-3 pb-2 flex items-center justify-between gap-3 max-w-[1440px] w-full mx-auto">
        {/* Left: Brand Identity + Mobile Menu */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen((v) => !v)}
            className="lg:hidden p-2 rounded-xl bg-[#0d142c]/90 border border-indigo-400/20 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsCompanionModalOpen(true)}
            className="flex items-center gap-3 text-left group cursor-pointer"
            title="Switch companion voice or customize persona"
          >
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-400 via-blue-500 to-indigo-700 flex items-center justify-center font-bold text-lg text-white shadow-[0_0_24px_rgba(37,99,235,0.65)] ring-2 ring-cyan-300/35 shrink-0">
              {currentCompanion.name[0]}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-lg text-white tracking-tight group-hover:text-cyan-300 transition-colors">
                  {currentCompanion.name}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate -mt-0.5">
                Living Voice AI Companion
              </p>
            </div>
          </button>
        </div>

        {/* Center: Live Companion Status Capsule */}
        <button
          type="button"
          onClick={() => {
            if (connectionState !== 'connected') {
              connectLiveSession();
            } else {
              setIsTranscriptOpen((v) => !v);
            }
          }}
          className="hidden md:flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#0b122b]/90 hover:bg-[#111a3d] border border-cyan-400/25 shadow-[0_4px_24px_rgba(6,182,212,0.12)] text-xs text-slate-200 transition-all cursor-pointer"
          title="Open Live Transcript & Captions"
        >
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              connectionState === 'connected'
                ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]'
                : connectionState === 'connecting'
                ? 'bg-amber-400 animate-pulse'
                : 'bg-rose-400'
            }`}
          />
          <span className="font-medium text-emerald-300">
            {connectionState === 'connected'
              ? 'Online'
              : connectionState === 'connecting'
              ? 'Connecting'
              : 'Offline'}
          </span>
          <span className="text-slate-500">•</span>
          <span className="text-slate-200 whitespace-nowrap">
            {companionState === 'speaking'
              ? 'Speaking aloud now'
              : isMicActive
              ? 'Listening • Speak naturally'
              : activeNav === 'games'
              ? 'Ready to play!'
              : 'Ready to help you!'}
          </span>
          {/* Mini Animated Wave Bars */}
          <span className="flex items-center gap-[2px] ml-1 h-3.5" aria-hidden="true">
            <span className="w-[2px] h-2 bg-cyan-400 rounded-full animate-pulse" />
            <span className="w-[2px] h-3.5 bg-sky-400 rounded-full animate-pulse" style={{ animationDelay: '120ms' }} />
            <span className="w-[2px] h-2.5 bg-indigo-400 rounded-full animate-pulse" style={{ animationDelay: '240ms' }} />
            <span className="w-[2px] h-1.5 bg-cyan-300 rounded-full animate-pulse" style={{ animationDelay: '360ms' }} />
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </button>

        {/* Right: Action Pills & Window Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsCompanionModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#131b3d]/90 hover:bg-[#1a2552] border border-indigo-400/30 text-xs font-medium text-slate-100 shadow-sm transition-all cursor-pointer whitespace-nowrap"
            title="Switch voice, tone & companion persona"
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            <span>Remix</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav(activeNav === 'games' ? 'home' : 'games')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-medium shadow-sm transition-all cursor-pointer whitespace-nowrap ${
              activeNav === 'games'
                ? 'bg-gradient-to-r from-indigo-600/80 to-purple-600/75 border-purple-400/70 text-white shadow-[0_0_16px_rgba(168,85,247,0.4)]'
                : 'bg-[#131b3d]/90 hover:bg-[#1a2552] border-amber-400/35 text-amber-200'
            }`}
            title={activeNav === 'games' ? 'Return to Home Dashboard' : 'Open Grandmaster Chess & Games Arcade'}
          >
            <Gamepad2 className={`w-3.5 h-3.5 ${activeNav === 'games' ? 'text-cyan-300' : 'text-amber-400'}`} />
            <span className="hidden sm:inline">{activeNav === 'games' ? 'Home' : 'Games'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAgentModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#131b3d]/90 hover:bg-[#1a2552] border border-indigo-400/30 text-xs font-medium text-slate-100 shadow-sm transition-all cursor-pointer whitespace-nowrap"
            title="Local PC Agent & Device Connection"
          >
            <Monitor className="w-3.5 h-3.5 text-slate-300" />
            <span className="hidden sm:inline">Device</span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isAgentConnected ? 'bg-emerald-400' : 'bg-slate-500'
              }`}
            />
          </button>

          <div className="hidden sm:flex items-center gap-1 pl-1 text-slate-400">
            <button
              type="button"
              onClick={handleWindowMinimize}
              className="p-1.5 rounded-lg hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
              title="Minimize panels"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleWindowMaximize}
              className="p-1.5 rounded-lg hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
              title="Toggle fullscreen"
            >
              <Square className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={handleWindowClose}
              className="p-1.5 rounded-lg hover:bg-rose-500/20 hover:text-rose-200 transition-colors cursor-pointer"
              title="Reset view"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Dashboard Grid: Sidebar Rail + Main Companion Stage */}
      <div className="relative z-10 flex-1 flex gap-4 lg:gap-6 px-3 sm:px-6 pb-4 pt-1 max-w-[1440px] w-full mx-auto min-h-0">
        {/* Desktop Persistent Left Sidebar */}
        <aside className="hidden lg:flex w-[198px] shrink-0 flex-col justify-between rounded-[24px] bg-[#0a1028]/82 border border-indigo-400/18 backdrop-blur-xl p-3 shadow-[0_18px_50px_rgba(2,6,23,0.75)]">
          {renderSidebarContent()}
        </aside>

        {/* Mobile Drawer Sidebar */}
        {isMobileSidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/65 backdrop-blur-sm"
              onClick={() => setIsMobileSidebarOpen(false)}
            />
            <aside className="relative z-10 w-[230px] h-full bg-[#090f26] border-r border-indigo-400/25 p-3.5 flex flex-col justify-between shadow-2xl">
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        {/* Right Primary Stage */}
        <main className="flex-1 flex flex-col justify-between min-w-0 min-h-0">
          {activeNav === 'games' ? (
            <GamesWorkspace
              companionName={currentCompanion.name}
              activeGame={activeGame}
              onSelectGame={setActiveGame}
              pendingChessMove={pendingChessMove}
              onChessMoveResult={handleChessMoveResult}
              onConfirmStagedVoiceMove={handleConfirmStagedVoiceMove}
              onCancelStagedVoiceMove={handleCancelStagedVoiceMove}
              onChessLiveCommentary={handleChessLiveCommentary}
              isMicActive={isMicActive}
              onToggleMic={toggleMicrophone}
              companionState={companionState}
              liveCaption={currentSpeechText || lastSpokenUtterance}
            />
          ) : (
            <>
              {/* Top Hero Area: Portrait Left + Greeting, Voice Bar & 5 Action Pills Right */}
              <div className="flex-1 flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-2 sm:gap-5 xl:gap-8">
            {/* Myraa Cyber Portrait */}
            <div className="flex items-center justify-center shrink-0">
              <MyraaHeroPortrait
                name={currentCompanion.name}
                state={companionState}
                inputLevel={inputLevel}
                outputLevel={outputLevel}
                isMicActive={isMicActive}
                onClick={toggleMicrophone}
              />
            </div>

            {/* Greeting + Voice Bar + Quick Action Pills */}
            <div className="flex-1 w-full max-w-[680px] flex flex-col relative">
              {/* Top-right Motivational Script Accent */}
              <div className="hidden sm:flex flex-col items-end self-end -mb-3 mr-1 select-none pointer-events-none">
                <p className="font-script text-[28px] lg:text-[32px] leading-none bg-gradient-to-r from-cyan-300 via-sky-400 to-cyan-200 bg-clip-text text-transparent -rotate-3 drop-shadow-[0_0_14px_rgba(34,211,238,0.45)]">
                  Dream Bigger...
                </p>
                <p className="font-script text-[24px] lg:text-[27px] leading-tight text-violet-300 -rotate-3 mt-0.5 flex items-center gap-1 drop-shadow-[0_0_12px_rgba(167,139,250,0.4)]">
                  <span>I&apos;m with you</span>
                  <span className="text-pink-500 text-xl not-italic">♥</span>
                </p>
                <svg
                  className="w-40 h-4 -mt-1 text-pink-400/80"
                  viewBox="0 0 180 18"
                  fill="none"
                >
                  <path
                    d="M6 12C54 4 126 3 174 8"
                    stroke="url(#script-underline)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <defs>
                    <linearGradient id="script-underline" x1="0" y1="0" x2="180" y2="0" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#22d3ee" />
                      <stop offset="0.5" stopColor="#a855f7" />
                      <stop offset="1" stopColor="#ec4899" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>

              {/* Greeting Headline */}
              <div className="text-center lg:text-left">
                <h1 className="text-3xl sm:text-4xl xl:text-[44px] font-extrabold tracking-tight text-white leading-tight">
                  Hello{' '}
                  <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-400 bg-clip-text text-transparent">
                    Sumit!
                  </span>{' '}
                  <span className="inline-block" aria-hidden="true">
                    👋
                  </span>
                </h1>
                <p className="text-lg sm:text-[22px] font-medium text-slate-200 mt-1">
                  I&apos;m {currentCompanion.name}, your AI companion.
                </p>
                <p className="text-sm sm:text-[15px] text-slate-400 mt-0.5">
                  What would you like to do today?
                </p>
              </div>

              {/* Active Status / Error / Live Caption Strip (cleanly contextual) */}
              {(micError || interruptionNotice || currentSpeechText || activeAction.active) && (
                <div className="mt-3 flex flex-col gap-1.5">
                  {micError && (
                    <div className="px-3.5 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-200 text-xs flex items-center gap-2 backdrop-blur-md">
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="flex-1">{micError}</span>
                      <button
                        type="button"
                        onClick={toggleMicrophone}
                        className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-semibold text-[11px] cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  )}
                  {interruptionNotice && (
                    <div className="px-3.5 py-1.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs flex items-center gap-2 self-center lg:self-start">
                      <Zap className="w-3.5 h-3.5 text-rose-400" />
                      <span>{interruptionNotice}</span>
                    </div>
                  )}
                  {activeAction.active && (
                    <div className="px-3.5 py-1.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-xs flex items-center gap-2 self-center lg:self-start">
                      <RefreshCw className="w-3.5 h-3.5 text-cyan-300 animate-spin" />
                      <span>{activeAction.label}</span>
                    </div>
                  )}
                  {currentSpeechText && (
                    <p className="text-xs sm:text-sm text-cyan-100/95 bg-[#0c1433]/75 border border-cyan-400/25 px-3.5 py-2 rounded-2xl backdrop-blur-md line-clamp-2">
                      &ldquo;{currentSpeechText}&rdquo;
                    </p>
                  )}
                </div>
              )}

              {/* Primary Glowing Glass Voice & Text Bar */}
              <div className="mt-5 w-full rounded-full p-2 pl-2.5 pr-4 flex items-center gap-3.5 bg-gradient-to-r from-[#0e1942]/90 via-[#10183c]/85 to-[#151a40]/90 border border-cyan-400/40 shadow-[0_0_42px_rgba(34,211,238,0.18),inset_0_1px_1px_rgba(255,255,255,0.16)] backdrop-blur-xl">
                {/* Circular Gradient Microphone Button */}
                <button
                  type="button"
                  onClick={toggleMicrophone}
                  className={`relative w-14 h-14 sm:w-[60px] sm:h-[60px] rounded-full p-[2.5px] shrink-0 transition-transform active:scale-95 cursor-pointer ${
                    isMicActive
                      ? 'bg-gradient-to-br from-emerald-400 via-cyan-400 to-rose-500 shadow-[0_0_28px_rgba(52,211,153,0.65)] animate-pulse'
                      : 'bg-gradient-to-br from-cyan-300 via-sky-500 to-fuchsia-500 shadow-[0_0_24px_rgba(56,189,248,0.55)] hover:brightness-110'
                  }`}
                  title={isMicActive ? 'Mute Microphone' : 'Tap to Talk with Myraa'}
                >
                  <span className="w-full h-full rounded-full bg-gradient-to-b from-[#0b1f4a] to-[#081230] flex items-center justify-center">
                    {isMicActive ? (
                      <Mic className="w-6 h-6 text-emerald-300" />
                    ) : (
                      <Mic className="w-6 h-6 text-cyan-300" />
                    )}
                  </span>
                </button>

                {/* Talk / Type Input Field */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage(textInput);
                  }}
                  className="flex-1 min-w-0 flex items-center gap-2 relative"
                >
                  <div className="flex-1 relative">
                    <input
                      type="text"
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder=""
                      aria-label={`Talk or write a message to ${currentCompanion.name}`}
                      className="w-full bg-transparent text-sm sm:text-base text-white focus:outline-none py-2.5 z-10 relative"
                    />
                    {!textInput && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col justify-center">
                        <span className="text-base sm:text-lg font-medium text-slate-200 leading-tight">
                          {isMicActive ? 'Listening... speak naturally' : 'Talk to me...'}
                        </span>
                        <span className="text-[11px] sm:text-xs text-slate-400 leading-tight mt-0.5">
                          or say &ldquo;Hey {currentCompanion.name}&rdquo;
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Right Vertical Divider + Equalizer / Send Trigger */}
                  <div className="h-7 w-px bg-indigo-300/20 mx-1 shrink-0" />

                  {textInput.trim() ? (
                    <button
                      type="submit"
                      disabled={companionState === 'thinking'}
                      className="w-10 h-10 rounded-full bg-cyan-400/20 hover:bg-cyan-400/30 border border-cyan-300/40 flex items-center justify-center text-cyan-200 transition-colors cursor-pointer shrink-0"
                      title="Send message"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={toggleMicrophone}
                      className="w-10 h-10 rounded-full hover:bg-white/5 flex items-center justify-center gap-[3px] cursor-pointer shrink-0 transition-colors"
                      title={isMicActive ? 'Stop voice capture' : 'Start voice capture'}
                    >
                      <span className={`w-[3px] rounded-full bg-sky-400 transition-all ${isMicActive ? 'h-5 animate-pulse' : 'h-2.5'}`} />
                      <span className={`w-[3px] rounded-full bg-cyan-300 transition-all ${isMicActive ? 'h-7 animate-pulse' : 'h-5'}`} />
                      <span className={`w-[3px] rounded-full bg-blue-400 transition-all ${isMicActive ? 'h-6 animate-pulse' : 'h-7'}`} />
                      <span className={`w-[3px] rounded-full bg-cyan-300 transition-all ${isMicActive ? 'h-5 animate-pulse' : 'h-4'}`} />
                      <span className={`w-[3px] rounded-full bg-indigo-400 transition-all ${isMicActive ? 'h-3 animate-pulse' : 'h-2'}`} />
                    </button>
                  )}
                </form>
              </div>

              {/* 5 Action Pills Row */}
              <div className="mt-4 flex flex-wrap items-center justify-center lg:justify-start gap-2 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsQuickTasksOpen((v) => !v)}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#101736]/85 hover:bg-[#17224d] border border-indigo-400/25 text-xs font-medium text-slate-100 shadow-sm transition-all cursor-pointer"
                >
                  <span className="w-5 h-5 rounded-full bg-purple-500/25 border border-purple-400/40 flex items-center justify-center">
                    <Zap className="w-3 h-3 text-purple-300" />
                  </span>
                  <span>Run Task</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickPrompt('Myraa, open Google Chrome.')}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#101736]/85 hover:bg-[#17224d] border border-indigo-400/25 text-xs font-medium text-slate-100 shadow-sm transition-all cursor-pointer"
                >
                  <span className="w-5 h-5 rounded-full bg-sky-500/25 border border-sky-400/40 flex items-center justify-center">
                    <Globe className="w-3 h-3 text-sky-300" />
                  </span>
                  <span>Open Browser</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsAgiModalOpen(true)}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#101736]/85 hover:bg-[#17224d] border border-indigo-400/25 text-xs font-medium text-slate-100 shadow-sm transition-all cursor-pointer"
                >
                  <span className="w-5 h-5 rounded-full bg-emerald-500/25 border border-emerald-400/40 flex items-center justify-center">
                    <Code2 className="w-3 h-3 text-emerald-300" />
                  </span>
                  <span>Developer</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsTranscriptOpen(true)}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#101736]/85 hover:bg-[#17224d] border border-indigo-400/25 text-xs font-medium text-slate-100 shadow-sm transition-all cursor-pointer"
                >
                  <span className="w-5 h-5 rounded-full bg-amber-500/25 border border-amber-400/40 flex items-center justify-center">
                    <Folder className="w-3 h-3 text-amber-300" />
                  </span>
                  <span>Open Files</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsMemoryOpen(true)}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#101736]/85 hover:bg-[#17224d] border border-indigo-400/25 text-xs font-medium text-slate-100 shadow-sm transition-all cursor-pointer"
                >
                  <span className="w-5 h-5 rounded-full bg-fuchsia-500/25 border border-fuchsia-400/40 flex items-center justify-center">
                    <Brain className="w-3 h-3 text-fuchsia-300" />
                  </span>
                  <span>My Memory</span>
                </button>
              </div>
            </div>
          </div>

          {/* Expandable Quick Tasks & Chess Launcher Drawer */}
          {isQuickTasksOpen && (
            <div className="my-2 rounded-2xl bg-[#0b122e]/92 border border-indigo-400/30 p-3 backdrop-blur-xl shadow-2xl">
              <div className="flex items-center justify-between mb-2 px-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="text-xs font-semibold text-white">Quick Voice Scenarios &amp; Chess</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsQuickTasksOpen(false);
                      setActiveGame('chess');
                      setActiveNav('games');
                    }}
                    className="px-2.5 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Gamepad2 className="w-3 h-3" />
                    <span>Play Chess</span>
                  </button>
                  {isAgentConnected && (
                    <button
                      type="button"
                      onClick={handleToggleMicSource}
                      className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-[11px] font-mono cursor-pointer"
                    >
                      Mic: {micSource === 'python' ? 'Python' : 'Browser'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsQuickTasksOpen(false)}
                    className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Close quick tasks"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <QuickPrompts
                onSelectPrompt={(p) => {
                  setIsQuickTasksOpen(false);
                  handleQuickPrompt(p);
                }}
                disabled={companionState === 'thinking' || companionState === 'proactive'}
              />
            </div>
          )}

          {/* 4 Glowing Bottom-Wave KPI Cards Row */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mt-4">
            {/* Card 1: Active Tasks (Emerald) */}
            <button
              type="button"
              onClick={() => setIsQuickTasksOpen((v) => !v)}
              className="group relative overflow-hidden rounded-[20px] bg-gradient-to-br from-emerald-500/10 via-[#0a132b]/90 to-[#091127]/95 border border-emerald-400/35 px-4 py-4 flex items-center gap-3.5 text-left shadow-[0_8px_28px_rgba(16,185,129,0.12)] hover:border-emerald-300/60 transition-all cursor-pointer"
            >
              <div className="w-11 h-11 rounded-full bg-emerald-400 flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(52,211,153,0.5)]">
                <Check className="w-5 h-5 text-slate-950 stroke-[2.8]" />
              </div>
              <div className="min-w-0 z-10">
                <p className="text-xl sm:text-2xl font-bold text-white tabular-nums leading-tight">
                  {activeTaskCount}
                </p>
                <p className="text-xs text-slate-300/90 truncate">Active Tasks</p>
              </div>
              <svg
                className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-9 opacity-85"
                viewBox="0 0 260 44"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 34 C65 40 120 14 185 20 C220 24 240 18 260 10 L260 44 L0 44 Z"
                  fill="url(#kpi-grad-emerald)"
                />
                <path
                  d="M0 34 C65 40 120 14 185 20 C220 24 240 18 260 10"
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2"
                />
                <defs>
                  <linearGradient id="kpi-grad-emerald" x1="0" y1="10" x2="0" y2="44" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#10b981" stopOpacity="0.22" />
                    <stop offset="1" stopColor="#10b981" stopOpacity="0" />
                  </linearGradient>
                </defs>
              </svg>
            </button>

            {/* Card 2: System Health (Sky Blue) */}
            <button
              type="button"
              onClick={() => setIsAgentModalOpen(true)}
              className="group relative overflow-hidden rounded-[20px] bg-gradient-to-br from-sky-500/12 via-[#0a132b]/90 to-[#091127]/95 border border-sky-400/35 px-4 py-4 flex items-center gap-3.5 text-left shadow-[0_8px_28px_rgba(56,189,248,0.12)] hover:border-sky-300/60 transition-all cursor-pointer"
            >
              <div className="w-11 h-11 rounded-2xl bg-sky-400 flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(56,189,248,0.5)]">
                <BarChart3 className="w-5 h-5 text-slate-950 stroke-[2.5]" />
              </div>
              <div className="min-w-0 z-10">
                <p className="text-xl sm:text-2xl font-bold text-white tabular-nums leading-tight">
                  {connectionState === 'connected' ? '98%' : connectionState === 'connecting' ? '72%' : 'Idle'}
                </p>
                <p className="text-xs text-slate-300/90 truncate">System Health</p>
              </div>
              <svg
                className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-9 opacity-85"
                viewBox="0 0 260 44"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 32 C60 40 130 14 190 22 C225 27 245 18 260 12 L260 44 L0 44 Z"
                  fill="url(#kpi-grad-sky)"
                />
                <path
                  d="M0 32 C60 40 130 14 190 22 C225 27 245 18 260 12"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="2"
                />
                <defs>
                  <linearGradient id="kpi-grad-sky" x1="0" y1="12" x2="0" y2="44" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#38bdf8" stopOpacity="0.22" />
                    <stop offset="1" stopColor="#38bdf8" stopOpacity="0" />
                  </linearGradient>
                </defs>
              </svg>
            </button>

            {/* Card 3: Today Session Time (Violet) */}
            <button
              type="button"
              onClick={() => setIsTranscriptOpen(true)}
              className="group relative overflow-hidden rounded-[20px] bg-gradient-to-br from-purple-500/12 via-[#0d122d]/90 to-[#0a1026]/95 border border-purple-400/35 px-4 py-4 flex items-center gap-3.5 text-left shadow-[0_8px_28px_rgba(168,85,247,0.12)] hover:border-purple-300/60 transition-all cursor-pointer"
            >
              <div className="w-11 h-11 rounded-full bg-violet-400 flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(167,139,250,0.5)]">
                <Clock className="w-5 h-5 text-slate-950 stroke-[2.5]" />
              </div>
              <div className="min-w-0 z-10">
                <p className="text-[11px] font-medium text-slate-300/90 leading-tight">Today</p>
                <p className="text-lg sm:text-xl font-bold text-white tabular-nums leading-tight mt-0.5">
                  {formatSessionTime(sessionSeconds)}
                </p>
              </div>
              <svg
                className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-9 opacity-85"
                viewBox="0 0 260 44"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 34 C75 40 135 16 195 22 C228 25 245 18 260 11 L260 44 L0 44 Z"
                  fill="url(#kpi-grad-purple)"
                />
                <path
                  d="M0 34 C75 40 135 16 195 22 C228 25 245 18 260 11"
                  fill="none"
                  stroke="#a855f7"
                  strokeWidth="2"
                />
                <defs>
                  <linearGradient id="kpi-grad-purple" x1="0" y1="11" x2="0" y2="44" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#a855f7" stopOpacity="0.22" />
                    <stop offset="1" stopColor="#a855f7" stopOpacity="0" />
                  </linearGradient>
                </defs>
              </svg>
            </button>

            {/* Card 4: Motivation & Games Arcade Trigger (Amber Gold) */}
            <button
              type="button"
              onClick={() => {
                setActiveGame('chess');
                setActiveNav('games');
              }}
              className="group relative overflow-hidden rounded-[20px] bg-gradient-to-br from-amber-500/12 via-[#151526]/90 to-[#0c1125]/95 border border-amber-400/35 px-4 py-4 flex items-center gap-3.5 text-left shadow-[0_8px_28px_rgba(245,158,11,0.12)] hover:border-amber-300/60 transition-all cursor-pointer"
              title="Play Grandmaster Chess & Games Arcade"
            >
              <div className="w-11 h-11 rounded-full bg-amber-400 flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(251,191,36,0.5)]">
                <Star className="w-5 h-5 text-slate-950 fill-slate-950" />
              </div>
              <div className="min-w-0 z-10">
                <p className="text-sm sm:text-base font-bold text-white leading-tight truncate">
                  You&apos;re Awesome!
                </p>
                <p className="text-xs text-amber-200/85 truncate mt-0.5">
                  Keep going ✨ • Play Chess
                </p>
              </div>
              <svg
                className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-9 opacity-85"
                viewBox="0 0 260 44"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 34 C70 40 130 16 190 22 C225 25 245 18 260 11 L260 44 L0 44 Z"
                  fill="url(#kpi-grad-gold)"
                />
                <path
                  d="M0 34 C70 40 130 16 190 22 C225 25 245 18 260 11"
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth="2"
                />
                <defs>
                  <linearGradient id="kpi-grad-gold" x1="0" y1="11" x2="0" y2="44" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#fbbf24" stopOpacity="0.22" />
                    <stop offset="1" stopColor="#fbbf24" stopOpacity="0" />
                  </linearGradient>
                </defs>
              </svg>
            </button>
          </div>

          {/* Bottom Audio Waveform Dock */}
          <div className="mt-4 flex flex-col items-center gap-2">
            <div className="w-full max-w-[700px] rounded-full bg-[#090e26]/92 border border-indigo-400/45 shadow-[0_0_36px_rgba(99,102,241,0.24)] px-3 sm:px-4 py-2 flex items-center gap-3 backdrop-blur-xl">
              {/* Left Mute / Unmute Button */}
              <button
                type="button"
                onClick={() => setIsSpeakerMuted((m) => !m)}
                className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                  isSpeakerMuted
                    ? 'bg-rose-500/20 border-rose-400/45 text-rose-300'
                    : 'bg-[#141d42] hover:bg-[#1b2756] border-indigo-400/30 text-slate-100'
                }`}
                title={isSpeakerMuted ? 'Unmute Speaker' : 'Mute Speaker'}
              >
                {isSpeakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              {/* Center Cyan-to-Magenta Symmetric Bar Waveform */}
              <div className="flex-1 min-w-0">
                <DockWaveformCanvas
                  inputLevel={inputLevel}
                  outputLevel={outputLevel}
                  isUserActive={isMicActive && inputLevel > 0.04}
                  isCompanionActive={companionState === 'speaking'}
                  companionState={companionState}
                  frequencyBins={frequencyBins}
                />
              </div>

              {/* Right Speaker Level Slider + Companion Settings Gear */}
              <div className="hidden sm:flex items-center gap-2.5 shrink-0">
                <Volume2 className="w-4 h-4 text-slate-300" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={isSpeakerMuted ? 0 : outputVolume}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setOutputVolume(val);
                    if (val > 0 && isSpeakerMuted) setIsSpeakerMuted(false);
                  }}
                  aria-label="Myraa voice volume"
                  className="myraa-slider w-20 sm:w-24"
                  style={{
                    background: `linear-gradient(to right, #38bdf8 ${(isSpeakerMuted ? 0 : outputVolume) * 100}%, rgba(148,163,184,0.25) ${(isSpeakerMuted ? 0 : outputVolume) * 100}%)`,
                    borderRadius: '9999px',
                    height: '5px',
                  }}
                />
              </div>

              <button
                type="button"
                onClick={() => setIsCompanionModalOpen(true)}
                className="w-9 h-9 rounded-full bg-[#141d42] hover:bg-[#1b2756] border border-indigo-400/30 flex items-center justify-center text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
                title="Voice & Companion Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>

            {/* Subtle utility links row under dock */}
            {messages.length > 1 && (
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <button
                  type="button"
                  onClick={() => setIsTranscriptOpen(true)}
                  className="hover:text-cyan-300 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-3 h-3" />
                  <span>Transcript ({messages.length})</span>
                </button>
                <span aria-hidden="true">•</span>
                <button
                  type="button"
                  onClick={() => downloadTranscriptMarkdown(messages, currentCompanion)}
                  className="hover:text-cyan-300 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <FileDown className="w-3 h-3" />
                  <span>Export .md</span>
                </button>
              </div>
            )}
          </div>
            </>
          )}
        </main>
      </div>

      {/* Live Transcript & Chat Drawer */}
      <LiveTranscript
        messages={messages}
        companion={currentCompanion}
        currentSpeechText={currentSpeechText}
        isCompanionSpeaking={companionState === 'speaking'}
        isUserSpeaking={isMicActive && inputLevel > 0.04}
        isOpen={isTranscriptOpen}
        onClose={() => setIsTranscriptOpen(false)}
      />

      {/* Memory Panel Drawer */}
      <ActiveMemoryPanel
        memories={activeMemories}
        companionName={currentCompanion.name}
        onAddMemory={handleAddMemory}
        onDeleteMemory={handleDeleteMemory}
        isOpen={isMemoryOpen}
        onClose={() => setIsMemoryOpen(false)}
      />

      {/* Companion Selector Modal */}
      <CompanionSelectorModal
        currentCompanion={currentCompanion}
        onSelectCompanion={handleSelectCompanion}
        isOpen={isCompanionModalOpen}
        onClose={() => setIsCompanionModalOpen(false)}
        onAuditionVoice={handleAuditionVoice}
        isAuditioning={isAuditioning}
      />

      {/* AGI Cognitive Cortex Dashboard */}
      <AgiCortexModal
        isOpen={isAgiModalOpen}
        onClose={() => setIsAgiModalOpen(false)}
        events={agiEvents}
        memories={activeMemories}
        companionName={currentCompanion.name}
      />

      {/* Windows Local Agent Setup & Diagnostic Modal */}
      <LocalAgentStatusModal
        isOpen={isAgentModalOpen}
        onClose={() => setIsAgentModalOpen(false)}
        status={agentStatus}
        onRefresh={() => LocalAgentClient.getInstance().checkHealth()}
      />

      {/* Voice & Visual Confirmation Dialog */}
      {pendingConfirmation && (
        <ConfirmationModal
          isOpen={!!pendingConfirmation}
          actionId={pendingConfirmation.actionId}
          prompt={pendingConfirmation.prompt}
          tool={pendingConfirmation.tool}
          onConfirm={handleConfirmAction}
          onCancel={handleCancelAction}
        />
      )}

      {/* Real-time Floating Live Desktop Task Theater */}
      <LiveTaskTheater
        activeToolName={activeAction.tool}
        isExecuting={activeAction.active}
      />

    </div>
  );
}
