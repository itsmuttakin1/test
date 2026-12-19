export type StreamType = 'hls' | 'file' | 'dash';

export interface StreamQuality {
  label: string;
  playUrl: string;
  streamType?: StreamType | string;
  format?: string;
  browserPlayable?: boolean;
}

export interface KeyPermissions {
  tv: boolean;
  movie: boolean;
  anime: boolean;
}

export type MBoxErrorCode =
  | 'PAUSED'
  | 'EXPIRED'
  | 'DOMAIN_LOCKED'
  | 'PERMISSION_DENIED'
  | 'MISSING_KEY'
  | 'UNKNOWN';

export interface Channel {
  id: string | number;
  name: string;
  category?: string;
  logoUrl?: string;
  playUrl: string;
  streamType?: StreamType | string;
  format?: string;
  browserPlayable?: boolean;
  qualities?: StreamQuality[];
  featured?: boolean;
}

export interface CategoryItem {
  id: string;
  name: string;
  count?: number;
}

export interface Movie {
  id: string | number;
  title: string;
  posterUrl?: string;
  bannerUrl?: string;
  playUrl: string;
  streamType?: StreamType | string;
  format?: string;
  browserPlayable?: boolean;
  qualities?: StreamQuality[];
  subtitlePlayUrl?: string;
  genre?: string | string[];
  year?: string | number;
  description?: string;
}

export interface AnimeSeries {
  id: string | number;
  title: string;
  genre?: string | string[];
  releaseYear?: string | number;
  posterUrl?: string;
  bannerUrl?: string;
  description?: string;
  episodeCount?: number;
}

export interface AnimeEpisode {
  id: string | number;
  title: string;
  season?: number | string;
  episode?: number | string;
  playUrl: string;
  streamType?: StreamType | string;
  format?: string;
  browserPlayable?: boolean;
  qualities?: StreamQuality[];
  subtitlePlayUrl?: string;
}

export interface SearchResults {
  channels: Channel[];
  movies: Movie[];
  anime: AnimeSeries[];
}

export interface KeyInfo {
  owner: string;
  permissions: KeyPermissions;
  expiryDate: string;
  daysLeft: string;
  requestCount: string;
  active?: boolean;
  raw: Record<string, unknown>;
}

export interface PlaybackItem {
  kind: 'live' | 'movie' | 'episode';
  id: string | number;
  title: string;
  subtitle?: string;
  playUrl: string;
  streamType: StreamType;
  format?: string;
  browserPlayable?: boolean;
  qualities?: StreamQuality[];
  subtitlePlayUrl?: string;
  posterUrl?: string;
}
