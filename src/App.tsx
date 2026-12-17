import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clapperboard, Film, KeyRound, Search, Settings, Tv, X } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AnimeView } from './components/AnimeView';
import { LiveTvView } from './components/LiveTvView';
import { MoviesView } from './components/MoviesView';
import { SearchResultsView } from './components/SearchResultsView';
import { VideoPlayer } from './components/VideoPlayer';
import { formatGenres, searchCatalog } from './services/mboxApi';
import {
  CONFIG_CHANGE_EVENT,
  getStoredApiConfig,
  STORAGE_KEYS,
} from './services/storage';
import {
  AnimeEpisode,
  AnimeSeries,
  Channel,
  Movie,
  PlaybackItem,
  SearchResults,
} from './types/mbox';

type MainTab = 'live' | 'movies' | 'anime';

function isAdminPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  return clean === '/admin' || clean === '/ad';
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  const [config, setConfig] = useState<{ apiUrl: string; apiKey: string }>(() =>
    getStoredApiConfig()
  );

  const [activeTab, setActiveTab] = useState<MainTab>('live');
  const [playingItem, setPlayingItem] = useState<PlaybackItem | null>(null);

  // Episode playlist state for Next / Prev episode controls
  const [episodePlaylist, setEpisodePlaylist] = useState<{
    series: AnimeSeries;
    episodes: AnimeEpisode[];
    currentIndex: number;
  } | null>(null);

  // External selections triggered from SearchResultsView
  const [externalMovie, setExternalMovie] = useState<Movie | null>(null);
  const [externalAnime, setExternalAnime] = useState<AnimeSeries | null>(null);

  // Search state
  const [searchInput, setSearchInput] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResults>({
    channels: [],
    movies: [],
    anime: [],
  });

  const playerAnchorRef = useRef<HTMLDivElement | null>(null);

  const navigate = useCallback((to: string) => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
      setPathname(to);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  // Sync browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync API config changes immediately (both same-tab and cross-tab)
  useEffect(() => {
    const syncConfig = () => {
      const next = getStoredApiConfig();
      setConfig((prev) => {
        if (prev.apiUrl !== next.apiUrl || prev.apiKey !== next.apiKey) {
          // Reset active playback if credentials changed
          setPlayingItem(null);
          setEpisodePlaylist(null);
        }
        return next;
      });
    };

    const onStorage = (e: StorageEvent) => {
      if (
        e.key === STORAGE_KEYS.API_KEY ||
        e.key === STORAGE_KEYS.API_URL ||
        e.key === null
      ) {
        syncConfig();
      }
    };

    window.addEventListener(CONFIG_CHANGE_EVENT, syncConfig);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CONFIG_CHANGE_EVENT, syncConfig);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Debounced live search when typing
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setSubmittedSearch('');
      setSearchResults({ channels: [], movies: [], anime: [] });
      setSearchError(null);
      return;
    }

    if (!config.apiKey) return;

    const timer = window.setTimeout(() => {
      setSubmittedSearch(trimmed);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [searchInput, config.apiKey]);

  // Execute /api/search when submittedSearch updates
  useEffect(() => {
    if (!submittedSearch || !config.apiKey) return;

    const controller = new AbortController();
    setSearchLoading(true);
    setSearchError(null);

    searchCatalog(config.apiUrl, config.apiKey, submittedSearch, controller.signal)
      .then((res) => {
        setSearchResults(res);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setSearchError((err as Error).message || 'Search failed.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSearchLoading(false);
        }
      });

    return () => controller.abort();
  }, [submittedSearch, config.apiUrl, config.apiKey]);

  const scrollToPlayer = () => {
    window.setTimeout(() => {
      playerAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handlePlayChannel = (channel: Channel) => {
    setEpisodePlaylist(null);
    setPlayingItem({
      kind: 'live',
      id: channel.id,
      title: channel.name,
      subtitle: channel.category || 'Live TV',
      streamUrl: channel.streamUrl,
      qualityUrls: channel.qualityUrls,
      userAgent: channel.userAgent,
      referer: channel.referer,
      posterUrl: channel.logoUrl,
    });
    scrollToPlayer();
  };

  const handlePlayMovie = (movie: Movie) => {
    setEpisodePlaylist(null);
    const meta = [movie.year, formatGenres(movie.genre)].filter(Boolean).join(' · ');
    setPlayingItem({
      kind: 'movie',
      id: movie.id,
      title: movie.title,
      subtitle: meta || 'Movie',
      streamUrl: movie.videoUrl,
      qualityUrls: movie.qualityUrls,
      subtitleUrl: movie.subtitleUrl,
      userAgent: movie.userAgent,
      referer: movie.referer,
      posterUrl: movie.bannerUrl || movie.posterUrl,
    });
    scrollToPlayer();
  };

  const handlePlayEpisode = (
    series: AnimeSeries,
    episode: AnimeEpisode,
    orderedEpisodes: AnimeEpisode[]
  ) => {
    const idx = orderedEpisodes.findIndex((e) => e.id === episode.id);
    setEpisodePlaylist({
      series,
      episodes: orderedEpisodes,
      currentIndex: idx >= 0 ? idx : 0,
    });

    const seasonPart =
      episode.season !== undefined && episode.season !== null ? `S${episode.season}` : '';
    const epPart =
      episode.episode !== undefined && episode.episode !== null ? `E${episode.episode}` : '';
    const code = [seasonPart, epPart].filter(Boolean).join(' ');
    const epTitle = episode.title || `Episode ${episode.episode ?? ''}`;

    setPlayingItem({
      kind: 'episode',
      id: episode.id,
      title: `${series.title} — ${epTitle}`,
      subtitle: code ? `${code} · Anime` : 'Anime',
      streamUrl: episode.videoUrl,
      qualityUrls: episode.qualityUrls,
      subtitleUrl: episode.subtitleUrl,
      userAgent: episode.userAgent,
      referer: episode.referer,
      posterUrl: series.bannerUrl || series.posterUrl,
    });
    scrollToPlayer();
  };

  const handleStepEpisode = (delta: -1 | 1) => {
    if (!episodePlaylist) return;
    const nextIdx = episodePlaylist.currentIndex + delta;
    if (nextIdx < 0 || nextIdx >= episodePlaylist.episodes.length) return;
    handlePlayEpisode(
      episodePlaylist.series,
      episodePlaylist.episodes[nextIdx],
      episodePlaylist.episodes
    );
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (trimmed) {
      setSubmittedSearch(trimmed);
    }
  };

  const clearSearch = () => {
    setSearchInput('');
    setSubmittedSearch('');
    setSearchResults({ channels: [], movies: [], anime: [] });
    setSearchError(null);
  };

  if (isAdminPath(pathname)) {
    return <AdminPanel onNavigateHome={() => navigate('/')} />;
  }

  const hasApiKey = Boolean(config.apiKey.trim());

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0B0F] text-[#F4F5F7]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0A0B0F]/95 backdrop-blur-md">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              clearSearch();
              navigate('/');
            }}
            className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            M BOX
          </a>

          {/* Search Form */}
          <form onSubmit={handleSearchSubmit} className="flex-1 max-w-md">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search channels, movies, anime..."
                aria-label="Search channels, movies, anime"
                disabled={!hasApiKey}
                className="w-full rounded-lg border border-white/10 bg-[#12151D] pl-9 pr-8 py-2 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none disabled:opacity-50"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </form>

          {/* Admin Panel Link */}
          <div className="shrink-0">
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigate('/admin');
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/10 bg-[#141720] hover:bg-[#1B1F2B] text-xs font-semibold text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5 text-rose-400" />
              <span>Admin Panel</span>
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {!hasApiKey ? (
          <section className="my-12 max-w-xl mx-auto rounded-2xl border border-white/10 bg-[#12151D] p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-rose-600/15 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-400">
              <KeyRound className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-white">
              API key not set — go to Admin Panel and add your API key
            </h1>
            <p className="text-sm text-slate-400">
              Connect your M BOX API key in the Admin Panel to unlock Live TV channels, Movies, and Anime series.
            </p>
            <div className="pt-2">
              <a
                href="/admin"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/admin');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white transition-colors"
              >
                <Settings className="w-4 h-4" />
                Go to Admin Panel
              </a>
            </div>
          </section>
        ) : (
          <>
            {/* Top Video Player Anchor */}
            <div ref={playerAnchorRef} className="scroll-mt-20">
              {playingItem && (
                <VideoPlayer
                  item={playingItem}
                  apiUrl={config.apiUrl}
                  apiKey={config.apiKey}
                  onClose={() => {
                    setPlayingItem(null);
                    setEpisodePlaylist(null);
                  }}
                  hasPrevEpisode={
                    Boolean(episodePlaylist && episodePlaylist.currentIndex > 0)
                  }
                  hasNextEpisode={
                    Boolean(
                      episodePlaylist &&
                        episodePlaylist.currentIndex < episodePlaylist.episodes.length - 1
                    )
                  }
                  onPrevEpisode={() => handleStepEpisode(-1)}
                  onNextEpisode={() => handleStepEpisode(1)}
                />
              )}
            </div>

            {/* Section Tabs (Live TV | Movies | Anime) */}
            {!submittedSearch && (
              <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
                <nav
                  aria-label="Streaming sections"
                  className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#12151D] border border-white/10"
                >
                  <button
                    type="button"
                    onClick={() => setActiveTab('live')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'live'
                        ? 'bg-rose-600 text-white'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Tv className="w-4 h-4" />
                    Live TV
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('movies')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'movies'
                        ? 'bg-rose-600 text-white'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Film className="w-4 h-4" />
                    Movies
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('anime')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'anime'
                        ? 'bg-rose-600 text-white'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Clapperboard className="w-4 h-4" />
                    Anime
                  </button>
                </nav>
              </div>
            )}

            {/* Active View */}
            {submittedSearch ? (
              <SearchResultsView
                query={submittedSearch}
                results={searchResults}
                loading={searchLoading}
                error={searchError}
                onClear={clearSearch}
                onSelectChannel={(channel) => {
                  handlePlayChannel(channel);
                }}
                onSelectMovie={(movie) => {
                  clearSearch();
                  setExternalMovie(movie);
                  setActiveTab('movies');
                }}
                onSelectAnime={(series) => {
                  clearSearch();
                  setExternalAnime(series);
                  setActiveTab('anime');
                }}
              />
            ) : activeTab === 'live' ? (
              <LiveTvView
                apiUrl={config.apiUrl}
                apiKey={config.apiKey}
                activeChannelId={
                  playingItem?.kind === 'live' ? playingItem.id : null
                }
                onSelectChannel={handlePlayChannel}
              />
            ) : activeTab === 'movies' ? (
              <MoviesView
                apiUrl={config.apiUrl}
                apiKey={config.apiKey}
                onPlayMovie={handlePlayMovie}
                selectedMovieExternal={externalMovie}
                onClearExternalMovie={() => setExternalMovie(null)}
              />
            ) : (
              <AnimeView
                apiUrl={config.apiUrl}
                apiKey={config.apiKey}
                activeEpisodeId={
                  playingItem?.kind === 'episode' ? playingItem.id : null
                }
                selectedAnimeExternal={externalAnime}
                onClearExternalAnime={() => setExternalAnime(null)}
                onPlayEpisode={handlePlayEpisode}
              />
            )}
          </>
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-white/10 mt-12">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>M BOX Stream</span>
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              navigate('/admin');
            }}
            className="hover:text-slate-300 transition-colors"
          >
            Admin Panel
          </a>
        </div>
      </footer>
    </div>
  );
}
