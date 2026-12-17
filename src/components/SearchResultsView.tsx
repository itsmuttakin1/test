import React from 'react';
import { AlertCircle, Loader2, Play, Search, X } from 'lucide-react';
import { formatGenres } from '../services/mboxApi';
import {
  AnimeSeries,
  Channel,
  KeyPermissions,
  Movie,
  SearchResults,
} from '../types/mbox';
import { MediaImage } from './MediaImage';

interface SearchResultsViewProps {
  query: string;
  results: SearchResults;
  permissions: KeyPermissions;
  loading: boolean;
  error: string | null;
  onClear: () => void;
  onSelectChannel: (channel: Channel) => void;
  onSelectMovie: (movie: Movie) => void;
  onSelectAnime: (series: AnimeSeries) => void;
}

export const SearchResultsView: React.FC<SearchResultsViewProps> = ({
  query,
  results,
  permissions,
  loading,
  error,
  onClear,
  onSelectChannel,
  onSelectMovie,
  onSelectAnime,
}) => {
  const visibleChannels = permissions.tv ? results.channels : [];
  const visibleMovies = permissions.movie ? results.movies : [];
  const visibleAnime = permissions.anime ? results.anime : [];

  const totalCount =
    visibleChannels.length + visibleMovies.length + visibleAnime.length;

  const permittedNames = [
    permissions.tv ? 'Live TV' : null,
    permissions.movie ? 'Movies' : null,
    permissions.anime ? 'Anime' : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="space-y-8 select-none" onContextMenu={(e) => e.preventDefault()}>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-lg font-bold text-white">
            Search results for &ldquo;{query}&rdquo;
          </h2>
          {!loading && !error && (
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {totalCount} {totalCount === 1 ? 'match' : 'matches'}
              {permittedNames ? ` in ${permittedNames}` : ''}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          Clear Search
        </button>
      </div>

      {loading && (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <Loader2 className="w-7 h-7 text-rose-500 animate-spin mb-3" />
          <p className="text-sm">Searching catalog...</p>
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-6 text-center max-w-lg mx-auto">
          <AlertCircle className="w-8 h-8 text-rose-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-white">Search failed</p>
          <p className="text-xs text-slate-300 mt-1">{error}</p>
        </div>
      )}

      {!loading && !error && totalCount === 0 && (
        <div className="rounded-xl border border-white/10 bg-[#12141C] py-16 px-6 text-center">
          <Search className="w-8 h-8 text-slate-500 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-white">No matches found</h3>
          <p className="text-xs text-slate-400 mt-1">
            Try a different title, channel name, or genre keyword.
          </p>
        </div>
      )}

      {!loading && !error && visibleChannels.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-200">
            Live TV ({visibleChannels.length})
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {visibleChannels.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => onSelectChannel(ch)}
                className="group text-left rounded-xl border border-white/10 bg-[#12151D] hover:border-white/25 hover:bg-[#171B26] p-3 transition-colors cursor-pointer"
              >
                <div className="relative aspect-[16/10] rounded-lg bg-[#0D0F14] flex items-center justify-center p-2.5 overflow-hidden">
                  <MediaImage
                    src={ch.logoUrl}
                    alt={ch.name}
                    title={ch.name}
                    fallbackType="channel"
                    className="max-h-full max-w-full object-contain"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Play className="w-5 h-5 text-white fill-current" />
                  </div>
                </div>
                <p className="mt-2 text-sm font-medium text-white truncate">{ch.name}</p>
                <p className="text-xs text-slate-400 truncate">{ch.category || 'Live TV'}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {!loading && !error && visibleMovies.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-200">
            Movies ({visibleMovies.length})
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {visibleMovies.map((movie) => (
              <button
                key={movie.id}
                type="button"
                onClick={() => onSelectMovie(movie)}
                className="group text-left cursor-pointer"
              >
                <div className="aspect-[2/3] rounded-xl overflow-hidden border border-white/10 bg-[#12151D]">
                  <MediaImage
                    src={movie.posterUrl}
                    alt={movie.title}
                    title={movie.title}
                    fallbackType="poster"
                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                </div>
                <p className="mt-2 text-sm font-medium text-white truncate group-hover:text-rose-400">
                  {movie.title}
                </p>
                <p className="text-xs text-slate-400 truncate">
                  {movie.year ? `${movie.year}` : ''}
                  {movie.year && formatGenres(movie.genre) ? ' · ' : ''}
                  {formatGenres(movie.genre)}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {!loading && !error && visibleAnime.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-200">
            Anime ({visibleAnime.length})
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {visibleAnime.map((series) => (
              <button
                key={series.id}
                type="button"
                onClick={() => onSelectAnime(series)}
                className="group text-left cursor-pointer"
              >
                <div className="aspect-[2/3] rounded-xl overflow-hidden border border-white/10 bg-[#12151D]">
                  <MediaImage
                    src={series.posterUrl}
                    alt={series.title}
                    title={series.title}
                    fallbackType="poster"
                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                </div>
                <p className="mt-2 text-sm font-medium text-white truncate group-hover:text-rose-400">
                  {series.title}
                </p>
                <p className="text-xs text-slate-400 truncate">
                  {series.releaseYear ? `${series.releaseYear}` : ''}
                  {series.releaseYear && series.episodeCount !== undefined ? ' · ' : ''}
                  {series.episodeCount !== undefined ? `${series.episodeCount} eps` : ''}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
