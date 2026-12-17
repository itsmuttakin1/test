export type RawQualityUrls =
  | Record<string, string>
  | Array<{
      quality?: string;
      label?: string;
      name?: string;
      resolution?: string;
      url?: string;
      streamUrl?: string;
      videoUrl?: string;
    }>
  | null
  | undefined;

export interface QualityOption {
  label: string;
  url: string;
}

export interface Channel {
  id: string | number;
  name: string;
  category?: string;
  logoUrl?: string;
  streamUrl: string;
  qualityUrls?: RawQualityUrls;
  userAgent?: string;
  referer?: string;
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
  videoUrl: string;
  subtitleUrl?: string;
  qualityUrls?: RawQualityUrls;
  genre?: string | string[];
  year?: string | number;
  description?: string;
  userAgent?: string;
  referer?: string;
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
  videoUrl: string;
  qualityUrls?: RawQualityUrls;
  subtitleUrl?: string;
  userAgent?: string;
  referer?: string;
}

export interface SearchResults {
  channels: Channel[];
  movies: Movie[];
  anime: AnimeSeries[];
}

export interface KeyInfo {
  owner: string;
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
  streamUrl: string;
  qualityUrls?: RawQualityUrls;
  subtitleUrl?: string;
  userAgent?: string;
  referer?: string;
  posterUrl?: string;
}
