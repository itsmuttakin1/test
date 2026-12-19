import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as dashjs from 'dashjs';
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
import {
  buildFinalPlayUrl,
  checkStreamKeyStatus,
  normalizeQualitiesList,
} from '../services/mboxApi';
import { PlaybackItem, StreamType } from '../types/mbox';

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
  const dashRef = useRef<dashjs.MediaPlayerClass | null>(null);
  const resumeTimeRef = useRef<number>(0);

  const qualityOptions = useMemo(
    () =>
      normalizeQualitiesList(
        item.playUrl,
        item.streamType,
        item.qualities,
        item.format,
        item.browserPlayable
      ),
    [item.playUrl, item.streamType, item.qualities, item.format, item.browserPlayable]
  );

  const [selectedQualityIndex, setSelectedQualityIndex] = useState(0);
  const [overrideMethod, setOverrideMethod] = useState<StreamType | null>(null);
  const [fallbackTried, setFallbackTried] = useState(false);

  const [hlsLevels, setHlsLevels] = useState<Array<{ index: number; label: string }>>([]);
  const [selectedHlsLevel, setSelectedHlsLevel] = useState<number>(-1);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Reset state whenever the media item or chosen quality changes
  useEffect(() => {
    setSelectedQualityIndex(0);
    setOverrideMethod(null);
    setFallbackTried(false);
    setHlsLevels([]);
    setSelectedHlsLevel(-1);
    resumeTimeRef.current = 0;
  }, [item.id, item.playUrl]);

  const activeQuality = qualityOptions[selectedQualityIndex] || {
    label: 'Auto',
    playUrl: item.playUrl,
    streamType: item.streamType,
    format: item.format || '',
    browserPlayable: item.browserPlayable !== false,
  };

  const activeMethod: StreamType = overrideMethod ?? activeQuality.streamType;

  const finalUrl = useMemo(() => {
    return buildFinalPlayUrl(activeQuality.playUrl, apiKey, apiUrl);
  }, [activeQuality.playUrl, apiKey, apiUrl]);

  const finalSubtitleUrl = useMemo(() => {
    if (!item.subtitlePlayUrl) return '';
    return buildFinalPlayUrl(item.subtitlePlayUrl, apiKey, apiUrl);
  }, [item.subtitlePlayUrl, apiKey, apiUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !finalUrl) return;

    setIsLoading(true);
    setErrorMsg(null);
    setHlsLevels([]);
    setSelectedHlsLevel(-1);

    // Destroy old Hls / Dash instances and clear video.src before playing something new
    const cleanupPlayers = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (dashRef.current) {
        try {
          dashRef.current.reset();
        } catch {
          // ignore reset errors
        }
        dashRef.current = null;
      }
      video.pause();
      video.removeAttribute('src');
      video.load();
    };

    cleanupPlayers();

    let cancelled = false;
    let hlsNetworkRetried = false;
    let becameReady = false;

    // MKV/AVI-only source: browsers cannot play it — say so instead of
    // spinning "Loading stream..." forever.
    if (!activeQuality.browserPlayable) {
      setIsLoading(false);
      setErrorMsg(
        `This ${item.kind === 'movie' ? 'movie' : 'video'} is only available in ${
          (activeQuality.format || 'MKV').toUpperCase()
        } format, which browsers cannot play. Please try another quality or title.`
      );
      return () => {
        cancelled = true;
      };
    }

    // Loading timeout: a dead/slow source must not spin forever.
    const loadTimer = window.setTimeout(() => {
      if (!cancelled && !becameReady) {
        handleFatalFailure(
          'Stream is taking too long to load. The source may be slow or offline — please retry.'
        );
      }
    }, 30000);

    const restoreAndPlay = () => {
      if (cancelled) return;
      if (item.kind !== 'live' && resumeTimeRef.current > 0) {
        try {
          video.currentTime = resumeTimeRef.current;
        } catch {
          // ignore seek before ready
        }
        resumeTimeRef.current = 0;
      }
      video.play().catch(() => {
        // Autoplay may be blocked; native controls remain active
      });
    };

    const handleFatalFailure = async (message: string) => {
      if (cancelled) return;

      // First check if the API key is PAUSED or EXPIRED (fires global full-screen blocker)
      const status = await checkStreamKeyStatus(apiUrl, apiKey, finalUrl);
      if (cancelled || status.blockedCode) return;

      // Try the next quality/source first (e.g. primary MKV -> MP4 quality)
      if (selectedQualityIndex + 1 < qualityOptions.length) {
        setOverrideMethod(null);
        setFallbackTried(false);
        setSelectedQualityIndex(selectedQualityIndex + 1);
        return;
      }

      // Retry once with the other method (hls <-> file; dash -> hls) before showing an error
      if (!fallbackTried) {
        const nextMethod: StreamType =
          activeMethod === 'hls' ? 'file' : activeMethod === 'file' ? 'hls' : 'hls';
        setFallbackTried(true);
        setOverrideMethod(nextMethod);
        return;
      }

      setIsLoading(false);
      setErrorMsg(message);
    };

    if (activeMethod === 'dash') {
      try {
        const player = dashjs.MediaPlayer().create();
        dashRef.current = player;
        player.initialize(video, finalUrl, true);

        player.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
          if (cancelled) return;
          setIsLoading(false);
          restoreAndPlay();
        });

        player.on(dashjs.MediaPlayer.events.ERROR, () => {
          if (cancelled) return;
          handleFatalFailure('Unable to load DASH stream. Please retry.');
        });
      } catch {
        handleFatalFailure('DASH playback is not supported for this stream.');
      }
    } else if (activeMethod === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: item.kind === 'live',
          backBufferLength: 60,
        });
        hlsRef.current = hls;

        hls.loadSource(finalUrl);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
          if (cancelled) return;
          becameReady = true;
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

          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !hlsNetworkRetried) {
            hlsNetworkRetried = true;
            hls.startLoad();
            return;
          }

          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            return;
          }

          handleFatalFailure('Unable to load this stream. Please check your connection or retry.');
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        // Safari / iOS native HLS
        video.src = finalUrl;
        video.load();
      } else {
        handleFatalFailure('HLS playback is not supported in this browser.');
      }
    } else {
      // Direct file playback ('file')
      video.src = finalUrl;
      video.load();
      video.play().catch(() => {});
    }

    const handleCanPlay = () => {
      if (cancelled) return;
      becameReady = true;
      setIsLoading(false);
      restoreAndPlay();
    };

    const handleLoadedMetadata = () => {
      if (cancelled) return;
      becameReady = true;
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
        becameReady = true;
        setIsLoading(false);
        setErrorMsg(null);
      }
    };

    const handleVideoError = () => {
      if (cancelled || hlsRef.current || dashRef.current) return;
      handleFatalFailure('Playback failed. The stream may have expired or is offline.');
    };

    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('playing', handlePlaying);
    video.addEventListener('error', handleVideoError);

    return () => {
      cancelled = true;
      window.clearTimeout(loadTimer);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('error', handleVideoError);
      cleanupPlayers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finalUrl, activeMethod, item.kind, reloadNonce]);

  const handleQualityChange = (idx: number) => {
    if (videoRef.current && item.kind !== 'live') {
      resumeTimeRef.current = videoRef.current.currentTime || 0;
    }
    setOverrideMethod(null);
    setFallbackTried(false);
    setSelectedQualityIndex(idx);
  };

  const handleHlsLevelChange = (levelIndex: number) => {
    setSelectedHlsLevel(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
  };

  const handleRetry = () => {
    setOverrideMethod(null);
    setFallbackTried(false);
    setErrorMsg(null);
    setReloadNonce((n) => n + 1);
  };

  return (
    <section
      aria-label="Video Player"
      onContextMenu={(e) => e.preventDefault()}
      className="rounded-xl border border-white/10 bg-[#111319] overflow-hidden shadow-2xl select-none"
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/5 text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                onClick={onNextEpisode}
                disabled={!hasNextEpisode}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/5 text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Qualities selector from API qualities[] */}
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
                  <option
                    key={`${opt.label}-${idx}`}
                    value={idx}
                    className="bg-[#141720] text-white"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Adaptive HLS levels when qualities[] has single entry */}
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

          {finalSubtitleUrl && (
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
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Video Canvas */}
      <div
        className="relative w-full aspect-video bg-black"
        onContextMenu={(e) => e.preventDefault()}
      >
        <video
          ref={videoRef}
          controls
          playsInline
          preload="auto"
          crossOrigin="anonymous"
          controlsList="nodownload noremoteplayback"
          disablePictureInPicture
          onContextMenu={(e) => e.preventDefault()}
          poster={item.posterUrl}
          className="w-full h-full object-contain"
        >
          {finalSubtitleUrl && (
            <track
              kind="subtitles"
              src={finalSubtitleUrl}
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
              Loading stream...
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
                onClick={handleRetry}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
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
