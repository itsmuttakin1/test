import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Film, Loader2, Play, RefreshCw, Subtitles, X } from 'lucide-react';
import {
  fetchMovies,
  formatGenres,
  MBoxApiError,
  normalizeQualitiesList,
  normalizeStreamType,
} from '../services/mboxApi';
import { Movie } from '../types/mbox';
import { MediaImage } from './MediaImage';

interface MoviesViewProps {
  apiUrl: string;
  apiKey: string;
  onPlayMovie: (movie: Movie) => void;
  selectedMovieExternal?: Movie | null;
  onClearExternalMovie?: () => void;
  onPermissionDenied?: () => void;
}

export const MoviesView: React.FC<MoviesViewProps> = ({
  apiUrl,
  apiKey,
  onPlayMovie,
  selectedMovieExternal,
  onClearExternalMovie,
  onPermissionDenied,
}) => {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDomainLocked, setIsDomainLocked] = useState(false);
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);

  useEffect(() => {
    if (selectedMovieExternal) {
      setSelectedMovie(selectedMovieExternal);
    }
  }, [selectedMovieExternal]);

  const loadMovies = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setIsDomainLocked(false);
      try {
        const list = await fetchMovies(apiUrl, apiKey, signal);
        setMovies(list);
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
          setError((err as Error).message || 'Failed to load movies.');
          setMovies([]);
        }
      } finally {
        setLoading(false);
      }
    },
    [apiUrl, apiKey, onPermissionDenied]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadMovies(controller.signal);
    return () => controller.abort();
  }, [loadMovies]);

  const closeDetail = () => {
    setSelectedMovie(null);
    onClearExternalMovie?.();
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-400">
        <Loader2 className="w-7 h-7 text-rose-500 animate-spin mb-3" />
        <p className="text-sm">Loading movies...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-6 text-center max-w-lg mx-auto">
        <AlertCircle className="w-8 h-8 text-rose-400 mx-auto mb-2.5" />
        <h3 className="text-sm font-semibold text-white">
          {isDomainLocked ? 'API Key Domain Locked' : 'Unable to load movies'}
        </h3>
        <p className="text-xs text-slate-300 mt-1">{error}</p>
        {!isDomainLocked && (
          <button
            type="button"
            onClick={() => loadMovies()}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Try Again
          </button>
        )}
      </div>
    );
  }

  if (movies.length === 0) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#12141C] py-16 px-6 text-center">
        <Film className="w-8 h-8 text-slate-500 mx-auto mb-3" />
        <h3 className="text-sm font-semibold text-white">No movies available</h3>
        <p className="text-xs text-slate-400 mt-1">
          No movies were returned by the API.
        </p>
      </div>
    );
  }

  const selectedQualities = selectedMovie
    ? normalizeQualitiesList(
        selectedMovie.playUrl,
        normalizeStreamType(
          selectedMovie.streamType,
          selectedMovie.playUrl,
          selectedMovie.format
        ),
        selectedMovie.qualities,
        selectedMovie.format,
        selectedMovie.browserPlayable
      )
    : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-slate-400 tabular-nums">
          {movies.length} {movies.length === 1 ? 'Movie' : 'Movies'}
        </p>
        <button
          type="button"
          onClick={() => loadMovies()}
          title="Refresh movies"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-[#141720] hover:bg-[#1B1F2B] text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* Movie Detail Modal */}
      {selectedMovie && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="movie-detail-title"
          onClick={closeDetail}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div
            className="relative w-full max-w-3xl rounded-2xl border border-white/10 bg-[#12141C] overflow-hidden shadow-2xl max-h-[90vh] flex flex-col select-none"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Banner Header */}
            <div className="relative h-52 sm:h-64 w-full bg-[#0A0B0F] shrink-0">
              <MediaImage
                src={selectedMovie.bannerUrl || selectedMovie.posterUrl}
                alt={selectedMovie.title}
                title={selectedMovie.title}
                fallbackType="banner"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#12141C] via-[#12141C]/50 to-transparent" />
              <button
                type="button"
                onClick={closeDetail}
                aria-label="Close movie details"
                className="absolute top-3 right-3 inline-flex items-center justify-center w-9 h-9 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-4">
              <div className="flex flex-col sm:flex-row gap-5">
                {selectedMovie.posterUrl && (
                  <div className="hidden sm:block w-28 aspect-[2/3] rounded-lg overflow-hidden border border-white/10 shrink-0 -mt-16 relative z-10 bg-[#0D0F14]">
                    <MediaImage
                      src={selectedMovie.posterUrl}
                      alt={selectedMovie.title}
                      title={selectedMovie.title}
                      fallbackType="poster"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-2">
                  <h2
                    id="movie-detail-title"
                    className="text-xl sm:text-2xl font-bold text-white leading-tight"
                  >
                    {selectedMovie.title}
                  </h2>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    {selectedMovie.year && (
                      <span className="tabular-nums text-slate-200 font-medium">
                        {selectedMovie.year}
                      </span>
                    )}
                    {selectedMovie.year && formatGenres(selectedMovie.genre) && (
                      <span aria-hidden="true">·</span>
                    )}
                    {formatGenres(selectedMovie.genre) && (
                      <span>{formatGenres(selectedMovie.genre)}</span>
                    )}
                    {selectedMovie.subtitlePlayUrl && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <Subtitles className="w-3.5 h-3.5" />
                          Subtitles
                        </span>
                      </>
                    )}
                    {selectedQualities.length > 1 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{selectedQualities.map((q) => q.label).join(' / ')}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                {selectedMovie.description || 'No description provided for this movie.'}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onPlayMovie(selectedMovie);
                    closeDetail();
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Play Movie
                </button>
                <button
                  type="button"
                  onClick={closeDetail}
                  className="px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm font-medium text-slate-300 transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Movies Poster Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
        {movies.map((movie) => {
          const genres = formatGenres(movie.genre);
          return (
            <button
              key={movie.id}
              type="button"
              onClick={() => setSelectedMovie(movie)}
              onContextMenu={(e) => e.preventDefault()}
              className="group text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-xl cursor-pointer select-none"
            >
              <div className="relative aspect-[2/3] w-full rounded-xl overflow-hidden border border-white/10 bg-[#12151D]">
                <MediaImage
                  src={movie.posterUrl}
                  alt={movie.title}
                  title={movie.title}
                  fallbackType="poster"
                  className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Play className="w-3.5 h-3.5 fill-current text-rose-500" />
                    View Details
                  </span>
                </div>
              </div>

              <div className="mt-2.5 min-w-0 px-0.5">
                <h3 className="text-sm font-medium text-white truncate group-hover:text-rose-400 transition-colors">
                  {movie.title}
                </h3>
                {(movie.year || genres) && (
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    {movie.year ? <span className="tabular-nums">{movie.year}</span> : null}
                    {movie.year && genres ? ' · ' : ''}
                    {genres}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
