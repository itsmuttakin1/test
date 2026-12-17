import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, Play, Radio, RefreshCw } from 'lucide-react';
import { fetchCategories, fetchChannels, MBoxApiError } from '../services/mboxApi';
import { CategoryItem, Channel } from '../types/mbox';
import { MediaImage } from './MediaImage';

interface LiveTvViewProps {
  apiUrl: string;
  apiKey: string;
  activeChannelId?: string | number | null;
  onSelectChannel: (channel: Channel) => void;
  onPermissionDenied?: () => void;
}

export const LiveTvView: React.FC<LiveTvViewProps> = ({
  apiUrl,
  apiKey,
  activeChannelId,
  onSelectChannel,
  onPermissionDenied,
}) => {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDomainLocked, setIsDomainLocked] = useState(false);

  const loadCategories = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingCats(true);
      try {
        const list = await fetchCategories(apiUrl, apiKey, signal);
        setCategories(list);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          if (err instanceof MBoxApiError && err.code === 'PERMISSION_DENIED') {
            onPermissionDenied?.();
            return;
          }
          setCategories([]);
        }
      } finally {
        setLoadingCats(false);
      }
    },
    [apiUrl, apiKey, onPermissionDenied]
  );

  const loadChannels = useCallback(
    async (category: string, signal?: AbortSignal) => {
      setLoadingChannels(true);
      setError(null);
      setIsDomainLocked(false);
      try {
        const list = await fetchChannels(apiUrl, apiKey, category, signal);
        setChannels(list);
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
          setError((err as Error).message || 'Failed to load Live TV channels.');
          setChannels([]);
        }
      } finally {
        setLoadingChannels(false);
      }
    },
    [apiUrl, apiKey, onPermissionDenied]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadCategories(controller.signal);
    return () => controller.abort();
  }, [loadCategories]);

  useEffect(() => {
    const controller = new AbortController();
    loadChannels(selectedCategory, controller.signal);
    return () => controller.abort();
  }, [loadChannels, selectedCategory]);

  return (
    <div className="space-y-6">
      {/* Category Filter Strip */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-rose-600 text-white'
                : 'bg-[#141720] text-slate-300 border border-white/10 hover:bg-[#1B1F2B] hover:text-white'
            }`}
          >
            All Channels
          </button>

          {loadingCats ? (
            <span className="text-xs text-slate-500 px-2 whitespace-nowrap">
              Loading categories...
            </span>
          ) : (
            categories.map((cat) => {
              const isActive = selectedCategory === cat.name;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.name)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-rose-600 text-white'
                      : 'bg-[#141720] text-slate-300 border border-white/10 hover:bg-[#1B1F2B] hover:text-white'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={() => loadChannels(selectedCategory)}
          title="Refresh channels"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 bg-[#141720] hover:bg-[#1B1F2B] text-xs font-medium text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* Loading State */}
      {loadingChannels && (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400">
          <Loader2 className="w-7 h-7 text-rose-500 animate-spin mb-3" />
          <p className="text-sm">Loading channels...</p>
        </div>
      )}

      {/* Error State */}
      {!loadingChannels && error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-6 text-center max-w-lg mx-auto">
          <AlertCircle className="w-8 h-8 text-rose-400 mx-auto mb-2.5" />
          <h3 className="text-sm font-semibold text-white">
            {isDomainLocked ? 'API Key Domain Locked' : 'Unable to load channels'}
          </h3>
          <p className="text-xs text-slate-300 mt-1">{error}</p>
          {!isDomainLocked && (
            <button
              type="button"
              onClick={() => loadChannels(selectedCategory)}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Try Again
            </button>
          )}
        </div>
      )}

      {/* Empty State */}
      {!loadingChannels && !error && channels.length === 0 && (
        <div className="rounded-xl border border-white/10 bg-[#12141C] py-16 px-6 text-center">
          <Radio className="w-8 h-8 text-slate-500 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-white">No channels found</h3>
          <p className="text-xs text-slate-400 mt-1">
            {selectedCategory !== 'All'
              ? `No channels available in "${selectedCategory}".`
              : 'No Live TV channels were returned by the API.'}
          </p>
        </div>
      )}

      {/* Channel Grid */}
      {!loadingChannels && !error && channels.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {channels.map((channel) => {
            const isPlaying = activeChannelId === channel.id;
            return (
              <button
                key={channel.id}
                type="button"
                onClick={() => onSelectChannel(channel)}
                onContextMenu={(e) => e.preventDefault()}
                className={`group text-left rounded-xl border p-3 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                  isPlaying
                    ? 'border-rose-500 bg-[#1B1620]'
                    : 'border-white/10 bg-[#12151D] hover:border-white/25 hover:bg-[#171B26]'
                }`}
              >
                <div className="relative aspect-[16/10] w-full rounded-lg bg-[#0D0F14] overflow-hidden flex items-center justify-center p-3">
                  <MediaImage
                    src={channel.logoUrl}
                    alt={channel.name}
                    title={channel.name}
                    fallbackType="channel"
                    className="max-h-full max-w-full object-contain transition-transform duration-200 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-rose-600 text-white shadow-lg">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </div>
                </div>

                <div className="mt-2.5 min-w-0">
                  <p className="text-sm font-medium text-white truncate">{channel.name}</p>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    {isPlaying ? 'Now Playing' : channel.category || 'Live TV'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
