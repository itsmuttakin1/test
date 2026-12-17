import React, { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  Settings2,
  Subtitles,
  X,
} from 'lucide-react';
import { buildProxyUrl, normalizeQualityOptions } from '../services/mboxApi';
import { PlaybackItem } from '../types/mbox';

interface VideoPlayerProps {
  item: PlaybackItem;
  apiUrl: string;
  apiKey: string;
  onClose: () => void;
  onPrevEpisode?: () => void;
  onNextEpisode?: () => void;
  hasPrevEpisode?: boolean;
  hasNextEpisode?: boolean;
}

function isDirectFileUrl(url: string): boolean {
  return /\.(mp4|mkv|webm|mov|m4v|avi)(\?|#|$)/i.test(url);
}

function isHlsUrl(url: string): boolean {
  return /\.m3u8(\?|#|$)/i.test(url) || /m3u8/i.test(url);
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  item,
  apiUrl,
  apiKey,
  onClose,
  onPrevEpisode,
  onNextEpisode,
  hasPrevEpisode,
  hasNextEpisode,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const resumeTimeRef = useRef<number>(0);

  const qualityOptions = useMemo(
    () => normalizeQualityOptions(item.streamUrl, item.qualityUrls),
    [item.streamUrl, item.qualityUrls]
  );

  const [selectedQualityIndex, setSelectedQualityIndex] = useState(0);
  const [hlsLevels, setHlsLevels] = useState<Array<{ index: number; label: string }>>([]);
  const [selectedHlsLevel, setSelectedHlsLevel] = useState<number>(-1);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Reset quality selection when item changes
  useEffect(() => {
    setSelectedQualityIndex(0);
    setHlsLevels([]);
    setSelectedHlsLevel(-1);
    resumeTimeRef.current = 0;
  }, [item.id, item.streamUrl]);

  const activeRawUrl =
    qualityOptions[selectedQualityIndex]?.url || item.streamUrl;

  const proxyUrl = useMemo(() => {
    if (!activeRawUrl) return '';
    return buildProxyUrl({
      apiUrl,
      apiKey,
      streamUrl: activeRawUrl,
      userAgent: item.userAgent,
      referer: item.referer,
    });
  }, [apiUrl, apiKey, activeRawUrl, item.userAgent, item.referer]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !proxyUrl) return;

    setIsLoading(true);
    setErrorMsg(null);
    setHlsLevels([]);
    setSelectedHlsLevel(-1);

    // Clean up previous Hls instance
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    let cancelled = false;

    const restoreAndPlay = () => {
      if (cancelled) return;
      if (item.kind !== 'live' && resumeTimeRef.current > 0) {
        try {
          video.currentTime = resumeTimeRef.current;
        } catch {
          // Ignore seek errors before ready
        }
        resumeTimeRef.current = 0;
      }
      video.play().catch(() => {
        // Autoplay may be blocked by browser policy; controls remain usable
      });
    };

    const attachDirectSrc = () => {
      video.src = proxyUrl;
      video.load();
    };

    const shouldTryHls =
      !isDirectFileUrl(activeRawUrl) &&
      (isHlsUrl(activeRawUrl) || item.kind === 'live');

    if (shouldTryHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: item.kind === 'live',
        backBufferLength: 60,
      });
      hlsRef.current = hls;

      hls.loadSource(proxyUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        if (cancelled) return;
        setIsLoading(false);
        if (data.levels && data.levels.length > 1) {
          const levels = data.levels.map((lvl, idx) => ({
            index: idx,
            label: lvl.height ? `${lvl.height}p` : `Level ${idx + 1}`,
          }));
          setHlsLevels(levels);
        }
        restoreAndPlay();
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (cancelled || !data.fatal) return;

        // If an extensionless live stream isn't actually HLS, fall back to direct <video src>
        if (
          !isHlsUrl(activeRawUrl) &&
          data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR
        ) {
          hls.destroy();
          hlsRef.current = null;
          attachDirectSrc();
          return;
        }

        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          setErrorMsg('Stream network error. Check your API key or try another source.');
          setIsLoading(false);
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          setErrorMsg('Unable to play this HLS stream in the browser.');
          setIsLoading(false);
        }
      });
    } else if (
      shouldTryHls &&
      video.canPlayType('application/vnd.apple.mpegurl')
    ) {
      // Safari native HLS
      attachDirectSrc();
    } else {
      // Direct MP4 / MKV / WebM
      attachDirectSrc();
    }

    const handleCanPlay = () => {
      if (cancelled) return;
      setIsLoading(false);
      restoreAndPlay();
    };

    const handleLoadedMetadata = () => {
      if (cancelled) return;
      setIsLoading(false);
      if (item.kind !== 'live' && resumeTimeRef.current > 0) {
        try {
          video.currentTime = resumeTimeRef.current;
        } catch {
          // ignore
        }
        resumeTimeRef.current = 0;
      }
    };

    const handleWaiting = () => {
      if (!cancelled) setIsLoading(true);
    };

    const handlePlaying = () => {
      if (!cancelled) {
        setIsLoading(false);
        setErrorMsg(null);
      }
    };

    const handleVideoError = () => {
      if (cancelled || hlsRef.current) return;
      setIsLoading(false);
      setErrorMsg('Playback failed. The stream URL may be offline or unsupported.');
    };

    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('playing', handlePlaying);
    video.addEventListener('error', handleVideoError);

    return () => {
      cancelled = true;
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('error', handleVideoError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.removeAttribute('src');
      video.load();
    };
  }, [proxyUrl, activeRawUrl, item.kind, reloadNonce]);

  const handleQualityChange = (idx: number) => {
    if (videoRef.current && item.kind !== 'live') {
      resumeTimeRef.current = videoRef.current.currentTime || 0;
    }
    setSelectedQualityIndex(idx);
  };

  const handleHlsLevelChange = (levelIndex: number) => {
    setSelectedHlsLevel(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
  };

  return (
    <section
      aria-label="Video Player"
      className="rounded-xl border border-white/10 bg-[#111319] overflow-hidden shadow-2xl"
    >
      {/* Top Player Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#141720]">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xs font-semibold tracking-wider uppercase text-rose-400 shrink-0">
              {item.kind === 'live' ? 'Live' : item.kind === 'movie' ? 'Movie' : 'Episode'}
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <h2 className="text-sm sm:text-base font-semibold text-white truncate">
              {item.title}
            </h2>
          </div>
          {item.subtitle && (
            <p className="text-xs text-slate-400 truncate mt-0.5">{item.subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {item.kind === 'episode' && (onPrevEpisode || onNextEpisode) && (
            <div className="flex items-center gap-1 mr-1">
              <button
                type="button"
                onClick={onPrevEpisode}
                disabled={!hasPrevEpisode}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/5 text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                onClick={onNextEpisode}
                disabled={!hasNextEpisode}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/5 text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Explicit qualityUrls selector */}
          {qualityOptions.length > 1 && (
            <div className="flex items-center gap-1.5 bg-white/5 rounded-lg px-2 py-1 border border-white/10">
              <Settings2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                aria-label="Select stream quality"
                value={selectedQualityIndex}
                onChange={(e) => handleQualityChange(Number(e.target.value))}
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none cursor-pointer pr-1"
              >
                {qualityOptions.map((opt, idx) => (
                  <option key={`${opt.label}-${idx}`} value={idx} className="bg-[#141720] text-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Adaptive HLS levels when qualityUrls only has 1 entry */}
          {qualityOptions.length <= 1 && hlsLevels.length > 1 && (
            <div className="flex items-center gap-1.5 bg-white/5 rounded-lg px-2 py-1 border border-white/10">
              <Settings2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                aria-label="Select HLS resolution"
                value={selectedHlsLevel}
                onChange={(e) => handleHlsLevelChange(Number(e.target.value))}
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none cursor-pointer pr-1"
              >
                <option value={-1} className="bg-[#141720] text-white">
                  Auto
                </option>
                {hlsLevels.map((lvl) => (
                  <option key={lvl.index} value={lvl.index} className="bg-[#141720] text-white">
                    {lvl.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {item.subtitleUrl && (
            <span
              className="inline-flex items-center gap-1 text-xs text-slate-400 px-2 py-1"
              title="Subtitles track attached"
            >
              <Subtitles className="w-3.5 h-3.5 text-slate-300" />
              <span className="hidden sm:inline">CC</span>
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Video Canvas */}
      <div className="relative w-full aspect-video bg-black">
        <video
          ref={videoRef}
          controls
          playsInline
          poster={item.posterUrl}
          className="w-full h-full object-contain"
        >
          {item.subtitleUrl && (
            <track
              kind="subtitles"
              src={item.subtitleUrl}
              srcLang="en"
              label="Subtitles"
              default
            />
          )}
        </video>

        {isLoading && !errorMsg && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/50 backdrop-blur-[2px]">
            <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
            <span className="mt-2.5 text-xs font-medium text-slate-300">
              Connecting via proxy...
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0D0F14]/95 p-6 text-center">
            <AlertTriangle className="w-9 h-9 text-amber-400 mb-3" />
            <p className="text-sm font-medium text-white max-w-md">{errorMsg}</p>
            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Stream
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
