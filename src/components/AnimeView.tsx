import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Clapperboard,
  Loader2,
  Play,
  RefreshCw,
  Subtitles,
} from 'lucide-react';
import {
  fetchAnimeEpisodes,
  fetchAnimeList,
  formatGenres,
  MBoxApiError,
} from '../services/mboxApi';
import { AnimeEpisode, AnimeSeries } from '../types/mbox';
import { MediaImage } from './MediaImage';

interface AnimeViewProps {
  apiUrl: string;
  apiKey: string;
  activeEpisodeId?: string | number | null;
  selectedAnimeExternal?: AnimeSeries | null;
  onClearExternalAnime?: () => void;
  onPermissionDenied?: () => void;
  onPlayEpisode: (
    series: AnimeSeries,
    episode: AnimeEpisode,
    orderedEpisodes: AnimeEpisode[]
  ) => void;
}

export const AnimeView: React.FC<AnimeViewProps> = ({
  apiUrl,
  apiKey,
  activeEpisodeId,
  selectedAnimeExternal,
  onClearExternalAnime,
  onPermissionDenied,
  onPlayEpisode,
}) => {
  const [animeList, setAnimeList] = useState<AnimeSeries[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [isDomainLocked, setIsDomainLocked] = useState(false);

  const [selectedSeries, setSelectedSeries] = useState<AnimeSeries | null>(null);
  const [episodes, setEpisodes] = useState<AnimeEpisode[]>([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [episodesError, setEpisodesError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedAnimeExternal) {
      setSelectedSeries(selectedAnimeExternal);
    }
  }, [selectedAnimeExternal]);

  const loadAnime = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingList(true);
      setListError(null);
      setIsDomainLocked(false);
      try {
        const list = await fetchAnimeList(apiUrl, apiKey, signal);
        setAnimeList(list);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          if (err instanceof MBoxApiError) {
            if (err.code === 'PERMISSION_DENIED') {
              onPermissionDenied?.();
              return;
            }
            if (err.code === 'DOMAIN_LOCKED') {
              setIsDomainLocked(true);
            }
          }
          setListError((err as Error).message || 'Failed to load anime catalog.');
          setAnimeList([]);
        }
      } finally {
        setLoadingList(false);
      }
    },
    [apiUrl, apiKey, onPermissionDenied]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAnime(controller.signal);
    return () => controller.abort();
  }, [loadAnime]);

  const loadEpisodes = useCallback(
    async (seriesId: string | number, signal?: AbortSignal) => {
      setLoadingEpisodes(true);
      setEpisodesError(null);
      try {
        const list = await fetchAnimeEpisodes(apiUrl, apiKey, seriesId, signal);
        setEpisodes(list);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          if (err instanceof MBoxApiError && err.code === 'PERMISSION_DENIED') {
            onPermissionDenied?.();
            return;
          }
          setEpisodesError((err as Error).message || 'Failed to load episodes.');
          setEpisodes([]);
        }
      } finally {
        setLoadingEpisodes(false);
      }
    },
    [apiUrl, apiKey, onPermissionDenied]
  );

  useEffect(() => {
    if (!selectedSeries) {
      setEpisodes([]);
      return;
    }
    const controller = new AbortController();
    loadEpisodes(selectedSeries.id, controller.signal);
    return () => controller.abort();
  }, [selectedSeries, loadEpisodes]);

  const { groupedSeasons, orderedEpisodes } = useMemo(() => {
    const sorted = [...episodes].sort((a, b) => {
      const sA = Number(a.season ?? 1);
      const sB = Number(b.season ?? 1);
      if (sA !== sB) return sA - sB;
      const eA = Number(a.episode ?? 0);
      const eB = Number(b.episode ?? 0);
      return eA - eB;
    });

    const map = new Map<string, AnimeEpisode[]>();
    for (const ep of sorted) {
      const seasonNum =
        ep.season !== undefined && ep.season !== null && ep.season !== ''
          ? String(ep.season)
          : '1';
      const label = `Season ${seasonNum}`;
      const existing = map.get(label) || [];
      existing.push(ep);
      map.set(label, existing);
    }

    return {
      groupedSeasons: Array.from(map.entries()),
      orderedEpisodes: sorted,
    };
  }, [episodes]);

  // Series Detail + Episodes View
  if (selectedSeries) {
    const genres = formatGenres(selectedSeries.genre);
    return (
      <div className="space-y-6 select-none" onContextMenu={(e) => e.preventDefault()}>
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setSelectedSeries(null);
              onClearExternalAnime?.();
            }}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Anime Catalog
          </button>

          <button
            type="button"
            onClick={() => loadEpisodes(selectedSeries.id)}
            title="Refresh episode links"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-[#141720] hover:bg-[#1B1F2B] text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        {/* Series Header Banner */}
        <div className="rounded-xl border border-white/10 bg-[#12151D] overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6 p-5 sm:p-6">
            <div className="w-36 sm:w-44 md:w-full aspect-[2/3] rounded-lg overflow-hidden border border-white/10 bg-[#0D0F14] shrink-0">
              <MediaImage
                src={selectedSeries.posterUrl || selectedSeries.bannerUrl}
                alt={selectedSeries.title}
                title={selectedSeries.title}
                fallbackType="poster"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-center space-y-3 min-w-0">
              <h2 className="text-xl sm:text-2xl font-bold text-white leading-tight">
                {selectedSeries.title}
              </h2>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                {selectedSeries.releaseYear && (
                  <span className="tabular-nums text-slate-200 font-medium">
                    {selectedSeries.releaseYear}
                  </span>
                )}
                {selectedSeries.releaseYear && genres && <span aria-hidden="true">·</span>}
                {genres && <span>{genres}</span>}
                {(selectedSeries.episodeCount !== undefined || orderedEpisodes.length > 0) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {orderedEpisodes.length || selectedSeries.episodeCount} Episodes
                    </span>
                  </>
                )}
              </div>

              {selectedSeries.description && (
                <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
                  {selectedSeries.description}
                </p>
              )}

              {orderedEpisodes.length > 0 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onPlayEpisode(selectedSeries, orderedEpisodes[0], orderedEpisodes)
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Play Episode 1
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Episodes Loading / Error / Empty / Grouped List */}
        {loadingEpisodes && (
          <div className="flex flex-col items-center justify-center py-14 text-slate-400">
            <Loader2 className="w-6 h-6 text-rose-500 animate-spin mb-2.5" />
            <p className="text-xs">Loading episodes...</p>
          </div>
        )}

        {!loadingEpisodes && episodesError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-5 text-center max-w-md mx-auto">
            <AlertCircle className="w-7 h-7 text-rose-400 mx-auto mb-2" />
            <p className="text-xs text-slate-200">{episodesError}</p>
            <button
              type="button"
              onClick={() => loadEpisodes(selectedSeries.id)}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        {!loadingEpisodes && !episodesError && groupedSeasons.length === 0 && (
          <div className="rounded-xl border border-white/10 bg-[#12141C] py-12 px-6 text-center">
            <p className="text-sm font-medium text-white">No episodes available yet</p>
            <p className="text-xs text-slate-400 mt-1">
              This series does not have any listed episodes.
            </p>
          </div>
        )}

        {!loadingEpisodes && !episodesError && groupedSeasons.length > 0 && (
          <div className="space-y-6">
            {groupedSeasons.map(([seasonTitle, seasonEpisodes]) => (
              <div key={seasonTitle} className="space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h3 className="text-sm font-semibold text-white">{seasonTitle}</h3>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {seasonEpisodes.length}{' '}
                    {seasonEpisodes.length === 1 ? 'Episode' : 'Episodes'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {seasonEpisodes.map((ep) => {
                    const isPlaying = activeEpisodeId === ep.id;
                    const epLabel =
                      ep.episode !== undefined && ep.episode !== null
                        ? `E${ep.episode}`
                        : 'EP';
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => onPlayEpisode(selectedSeries, ep, orderedEpisodes)}
                        className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          isPlaying
                            ? 'border-rose-500 bg-[#1B1620]'
                            : 'border-white/10 bg-[#12151D] hover:border-white/25 hover:bg-[#171B26]'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-lg bg-[#0D0F14] border border-white/10 flex items-center justify-center shrink-0 text-xs font-mono font-semibold text-rose-400 tabular-nums">
                          {epLabel}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-white truncate">
                            {ep.title || `Episode ${ep.episode ?? ''}`}
                          </p>
                          <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                            <span>{isPlaying ? 'Playing' : 'Watch now'}</span>
                            {ep.subtitlePlayUrl && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1">
                                  <Subtitles className="w-3 h-3" />
                                  CC
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <Play className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Anime Catalog Grid
  if (loadingList) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-400">
        <Loader2 className="w-7 h-7 text-rose-500 animate-spin mb-3" />
        <p className="text-sm">Loading anime...</p>
      </div>
    );
  }

  if (listError) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-6 text-center max-w-lg mx-auto">
        <AlertCircle className="w-8 h-8 text-rose-400 mx-auto mb-2.5" />
        <h3 className="text-sm font-semibold text-white">
          {isDomainLocked ? 'API Key Domain Locked' : 'Unable to load anime'}
        </h3>
        <p className="text-xs text-slate-300 mt-1">{listError}</p>
        {!isDomainLocked && (
          <button
            type="button"
            onClick={() => loadAnime()}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Try Again
          </button>
        )}
      </div>
    );
  }

  if (animeList.length === 0) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#12141C] py-16 px-6 text-center">
        <Clapperboard className="w-8 h-8 text-slate-500 mx-auto mb-3" />
        <h3 className="text-sm font-semibold text-white">No anime available</h3>
        <p className="text-xs text-slate-400 mt-1">
          No anime series were returned by the API.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-slate-400 tabular-nums">
          {animeList.length} {animeList.length === 1 ? 'Series' : 'Series'}
        </p>
        <button
          type="button"
          onClick={() => loadAnime()}
          title="Refresh anime catalog"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-[#141720] hover:bg-[#1B1F2B] text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
        {animeList.map((series) => {
          const genres = formatGenres(series.genre);
          return (
            <button
              key={series.id}
              type="button"
              onClick={() => setSelectedSeries(series)}
              onContextMenu={(e) => e.preventDefault()}
              className="group text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-xl cursor-pointer select-none"
            >
              <div className="relative aspect-[2/3] w-full rounded-xl overflow-hidden border border-white/10 bg-[#12151D]">
                <MediaImage
                  src={series.posterUrl}
                  alt={series.title}
                  title={series.title}
                  fallbackType="poster"
                  className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                  <span className="text-xs font-semibold text-white">View Episodes</span>
                </div>
              </div>

              <div className="mt-2.5 min-w-0 px-0.5">
                <h3 className="text-sm font-medium text-white truncate group-hover:text-rose-400 transition-colors">
                  {series.title}
                </h3>
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  {series.releaseYear ? (
                    <span className="tabular-nums">{series.releaseYear}</span>
                  ) : null}
                  {series.releaseYear && series.episodeCount !== undefined ? ' · ' : ''}
                  {series.episodeCount !== undefined ? (
                    <span className="tabular-nums">{series.episodeCount} eps</span>
                  ) : genres ? (
                    genres
                  ) : null}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
