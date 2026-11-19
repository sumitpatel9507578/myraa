import React, { useState } from 'react';
import { Music, Play, Pause, X, ExternalLink, Volume2, VolumeX, Maximize2, Minimize2, Disc } from 'lucide-react';
import { MusicTrack } from '../types.ts';

interface MusicPlayerDockProps {
  track: MusicTrack | null;
  onClose: () => void;
}

export const MusicPlayerDock: React.FC<MusicPlayerDockProps> = ({ track, onClose }) => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  if (!track) return null;

  // YouTube embed search URL: searches and plays the exact song
  const youtubeEmbedUrl = `https://www.youtube-nocookie.com/embed?listType=search&list=${encodeURIComponent(
    track.youtubeSearchQuery
  )}&autoplay=${isPlaying ? 1 : 0}&mute=${isMuted ? 1 : 0}`;

  return (
    <>
      {/* Floating Mini Player Dock */}
      <div className="fixed bottom-24 right-4 sm:right-8 z-40 max-w-sm w-full bg-slate-900/95 border border-cyan-500/30 rounded-2xl shadow-2xl backdrop-blur-xl p-3 animate-in slide-in-from-bottom duration-300">
        <div className="flex items-center justify-between gap-3">
          {/* Animated Disc / Cover */}
          <div className="relative w-12 h-12 rounded-xl bg-gradient-to-tr from-cyan-600 via-indigo-600 to-pink-500 flex items-center justify-center shrink-0 shadow-md overflow-hidden">
            <Disc className={`w-6 h-6 text-white ${isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '4s' }} />
            {isPlaying && (
              <div className="absolute inset-0 bg-cyan-400/20 animate-pulse pointer-events-none" />
            )}
          </div>

          {/* Track Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-medium">
                Now Playing
              </span>
              {track.genre && (
                <span className="text-[10px] text-slate-400 truncate">
                  • {track.genre}
                </span>
              )}
            </div>
            <h4 className="text-xs font-semibold text-slate-100 truncate mt-0.5" title={track.title}>
              {track.title}
            </h4>
            <p className="text-[11px] text-slate-400 truncate" title={track.artist}>
              {track.artist}
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setIsMuted(!isMuted)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              title={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800 transition-colors"
              title={isExpanded ? 'Minimize video' : 'View video player'}
            >
              {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
              title="Close music player"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Embedded Iframe Player (hidden or expanded) */}
        <div className={`mt-2 transition-all duration-300 overflow-hidden rounded-xl bg-black ${isExpanded ? 'h-52' : 'h-0'}`}>
          {isExpanded && (
            <iframe
              src={youtubeEmbedUrl}
              title={track.title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          )}
        </div>

        {/* Background hidden iframe for continuous playback when minimized */}
        {!isExpanded && (
          <div className="h-0 w-0 opacity-0 pointer-events-none overflow-hidden">
            <iframe
              src={youtubeEmbedUrl}
              title={track.title}
              className="w-1 h-1"
              allow="autoplay"
            />
          </div>
        )}
      </div>
    </>
  );
};
