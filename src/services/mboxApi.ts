import {
  AnimeEpisode,
  AnimeSeries,
  CategoryItem,
  Channel,
  KeyInfo,
  Movie,
  QualityOption,
  RawQualityUrls,
  SearchResults,
} from '../types/mbox';
import { normalizeApiUrl } from './storage';

interface ApiEnvelope<T> {
  ok?: boolean;
  count?: number;
  data?: T;
  error?: string;
  message?: string;
}

async function mboxFetch<T>(
  apiUrl: string,
  apiKey: string,
  path: string,
  signal?: AbortSignal
): Promise<T> {
  const base = normalizeApiUrl(apiUrl);
  const key = (apiKey || '').trim();
  if (!key) {
    throw new Error('API key not set — go to Admin Panel and add your API key');
  }

  const res = await fetch(`${base}${path}`, {
    method: 'GET',
    headers: {
      'x-api-key': key,
      Accept: 'application/json',
    },
    signal,
  });

  let json: ApiEnvelope<T> & Record<string, unknown>;
  try {
    json = (await res.json()) as ApiEnvelope<T> & Record<string, unknown>;
  } catch {
    if (!res.ok) {
      throw new Error(`Request failed with status ${res.status}`);
    }
    throw new Error('Invalid JSON response from server');
  }

  if (json.ok === false || !res.ok) {
    throw new Error(json.error || json.message || `API error (${res.status})`);
  }

  if (json.data !== undefined) {
    return json.data;
  }

  return json as unknown as T;
}

export function buildProxyUrl(params: {
  apiUrl: string;
  apiKey: string;
  streamUrl: string;
  userAgent?: string;
  referer?: string;
}): string {
  const base = normalizeApiUrl(params.apiUrl);
  const key = encodeURIComponent((params.apiKey || '').trim());
  const target = encodeURIComponent(params.streamUrl);
  let url = `${base}/api/stream?url=${target}&key=${key}`;
  if (params.userAgent && params.userAgent.trim()) {
    url += `&ua=${encodeURIComponent(params.userAgent.trim())}`;
  }
  if (params.referer && params.referer.trim()) {
    url += `&referer=${encodeURIComponent(params.referer.trim())}`;
  }
  return url;
}

export function normalizeQualityOptions(
  defaultUrl: string,
  qualityUrls?: RawQualityUrls
): QualityOption[] {
  const options: QualityOption[] = [];
  const seenUrls = new Set<string>();

  if (qualityUrls && typeof qualityUrls === 'object') {
    if (Array.isArray(qualityUrls)) {
      for (const item of qualityUrls) {
        if (!item || typeof item !== 'object') continue;
        const url = item.url || item.streamUrl || item.videoUrl;
        const label = item.quality || item.label || item.name || item.resolution;
        if (url && typeof url === 'string' && !seenUrls.has(url)) {
          seenUrls.add(url);
          options.push({ label: String(label || 'Stream'), url });
        }
      }
    } else {
      for (const [label, url] of Object.entries(qualityUrls)) {
        if (typeof url === 'string' && url.trim() && !seenUrls.has(url)) {
          seenUrls.add(url);
          options.push({ label, url });
        }
      }
    }
  }

  if (defaultUrl && !seenUrls.has(defaultUrl)) {
    options.unshift({ label: options.length > 0 ? 'Default' : 'Auto', url: defaultUrl });
  }

  return options;
}

export function formatGenres(genre?: string | string[]): string {
  if (!genre) return '';
  if (Array.isArray(genre)) return genre.filter(Boolean).join(' · ');
  return genre;
}

export async function fetchCategories(
  apiUrl: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<CategoryItem[]> {
  const raw = await mboxFetch<unknown[]>(apiUrl, apiKey, '/api/categories', signal);
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx): CategoryItem | null => {
      if (typeof item === 'string') {
        return { id: item, name: item };
      }
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const name = String(obj.name || obj.title || obj.category || obj.slug || '');
        if (!name) return null;
        return {
          id: String(obj.id ?? name ?? idx),
          name,
          count: typeof obj.count === 'number' ? obj.count : undefined,
        };
      }
      return null;
    })
    .filter((x): x is CategoryItem => x !== null);
}

export async function fetchChannels(
  apiUrl: string,
  apiKey: string,
  category?: string,
  signal?: AbortSignal
): Promise<Channel[]> {
  const query =
    category && category !== 'All'
      ? `/api/channels?category=${encodeURIComponent(category)}`
      : '/api/channels';
  const raw = await mboxFetch<Channel[]>(apiUrl, apiKey, query, signal);
  return Array.isArray(raw) ? raw : [];
}

export async function fetchMovies(
  apiUrl: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<Movie[]> {
  const raw = await mboxFetch<Movie[]>(apiUrl, apiKey, '/api/movies', signal);
  return Array.isArray(raw) ? raw : [];
}

export async function fetchAnimeList(
  apiUrl: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<AnimeSeries[]> {
  const raw = await mboxFetch<AnimeSeries[]>(apiUrl, apiKey, '/api/anime', signal);
  return Array.isArray(raw) ? raw : [];
}

export async function fetchAnimeEpisodes(
  apiUrl: string,
  apiKey: string,
  animeId: string | number,
  signal?: AbortSignal
): Promise<AnimeEpisode[]> {
  const raw = await mboxFetch<AnimeEpisode[]>(
    apiUrl,
    apiKey,
    `/api/anime/${encodeURIComponent(String(animeId))}/episodes`,
    signal
  );
  return Array.isArray(raw) ? raw : [];
}

export async function searchCatalog(
  apiUrl: string,
  apiKey: string,
  keyword: string,
  signal?: AbortSignal
): Promise<SearchResults> {
  const q = keyword.trim();
  if (!q) {
    return { channels: [], movies: [], anime: [] };
  }
  const raw = await mboxFetch<Partial<SearchResults>>(
    apiUrl,
    apiKey,
    `/api/search?q=${encodeURIComponent(q)}`,
    signal
  );
  return {
    channels: Array.isArray(raw?.channels) ? raw.channels : [],
    movies: Array.isArray(raw?.movies) ? raw.movies : [],
    anime: Array.isArray(raw?.anime) ? raw.anime : [],
  };
}

export async function fetchKeyInfo(
  apiUrl: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<KeyInfo> {
  const raw = await mboxFetch<Record<string, unknown>>(apiUrl, apiKey, '/api/key-info', signal);
  const obj = raw && typeof raw === 'object' ? raw : {};

  const owner = String(
    obj.owner ?? obj.keyOwner ?? obj.name ?? obj.user ?? obj.email ?? obj.label ?? 'Unknown'
  );

  const rawExpiry =
    obj.expiryDate ?? obj.expiresAt ?? obj.expiry ?? obj.expires_at ?? obj.validUntil;
  let expiryDate = 'Never / Unlimited';
  if (rawExpiry !== undefined && rawExpiry !== null && String(rawExpiry).trim() !== '') {
    const parsed = new Date(String(rawExpiry));
    if (!Number.isNaN(parsed.getTime())) {
      expiryDate = parsed.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } else {
      expiryDate = String(rawExpiry);
    }
  }

  const rawDays = obj.daysLeft ?? obj.days_left ?? obj.remainingDays;
  const daysLeft =
    rawDays !== undefined && rawDays !== null ? String(rawDays) : '—';

  const rawRequests =
    obj.requestCount ?? obj.requests ?? obj.request_count ?? obj.usage ?? obj.hits;
  const requestCount =
    rawRequests !== undefined && rawRequests !== null
      ? Number.isFinite(Number(rawRequests))
        ? Number(rawRequests).toLocaleString()
        : String(rawRequests)
      : '0';

  const active =
    typeof obj.active === 'boolean'
      ? obj.active
      : typeof obj.isActive === 'boolean'
        ? obj.isActive
        : undefined;

  return {
    owner,
    expiryDate,
    daysLeft,
    requestCount,
    active,
    raw: obj,
  };
}
