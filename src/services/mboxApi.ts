import {
  AnimeEpisode,
  AnimeSeries,
  CategoryItem,
  Channel,
  KeyInfo,
  KeyPermissions,
  MBoxErrorCode,
  Movie,
  SearchResults,
  StreamQuality,
  StreamType,
} from '../types/mbox';
import { normalizeApiUrl } from './storage';

export const KEY_BLOCKED_EVENT = 'mbox-key-blocked';

export class MBoxApiError extends Error {
  code: MBoxErrorCode;

  constructor(message: string, code: MBoxErrorCode = 'UNKNOWN') {
    super(message);
    this.name = 'MBoxApiError';
    this.code = code;
  }
}

interface ApiEnvelope<T> {
  ok?: boolean;
  code?: string;
  count?: number;
  data?: T;
  error?: string;
  message?: string;
}

function parseErrorCode(rawCode?: unknown): MBoxErrorCode {
  const upper = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
  if (
    upper === 'PAUSED' ||
    upper === 'EXPIRED' ||
    upper === 'DOMAIN_LOCKED' ||
    upper === 'PERMISSION_DENIED'
  ) {
    return upper;
  }
  return 'UNKNOWN';
}

function notifyIfBlocked(code: MBoxErrorCode, message: string): void {
  if (code === 'PAUSED' || code === 'EXPIRED') {
    window.dispatchEvent(
      new CustomEvent(KEY_BLOCKED_EVENT, { detail: { code, message } })
    );
  }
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
    throw new MBoxApiError('API key not set — add it in Admin', 'MISSING_KEY');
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
      throw new MBoxApiError(`Request failed with status ${res.status}`, 'UNKNOWN');
    }
    throw new MBoxApiError('Invalid JSON response from server', 'UNKNOWN');
  }

  if (json.ok === false || !res.ok) {
    const code = parseErrorCode(json.code);
    const message = json.error || json.message || `API error (${res.status})`;
    notifyIfBlocked(code, message);
    throw new MBoxApiError(message, code);
  }

  if (json.data !== undefined) {
    return json.data;
  }

  return json as unknown as T;
}

const FILE_EXTS = ['mp4', 'mkv', 'webm', 'mov', 'avi', 'm4v', 'ts', 'mp3', 'm4a'];
const UNPLAYABLE_EXTS = ['mkv', 'avi', 'wmv', 'flv'];

export function streamFormatOf(playUrl?: string, format?: string): string {
  const fmt = (format || '').trim().toLowerCase().replace(/^\./, '');
  if (fmt) return fmt;
  const path = (playUrl || '').split(/[?#]/)[0].toLowerCase();
  const m = path.match(/\.([a-z0-9]{2,5})$/);
  return m ? m[1] : '';
}

export function isBrowserPlayable(
  playUrl?: string,
  format?: string,
  browserPlayable?: boolean
): boolean {
  if (typeof browserPlayable === 'boolean') return browserPlayable;
  const ext = streamFormatOf(playUrl, format);
  return !UNPLAYABLE_EXTS.includes(ext);
}

export function normalizeStreamType(
  rawType?: string,
  playUrl?: string,
  format?: string
): StreamType {
  const lower = (rawType || '').trim().toLowerCase();
  if (lower === 'dash' || lower === 'mpd') return 'dash';
  if (lower === 'hls' || lower === 'm3u8') return 'hls';
  if (
    lower === 'file' ||
    lower === 'direct' ||
    lower === 'video' ||
    FILE_EXTS.includes(lower)
  ) {
    return 'file';
  }
  // streamType missing/unknown: infer from the playUrl extension
  // (new API playUrls look like /api/stream.mp4?t=... / .m3u8 / .mpd).
  const ext = streamFormatOf(playUrl, format);
  if (ext === 'm3u8') return 'hls';
  if (ext === 'mpd') return 'dash';
  if (FILE_EXTS.includes(ext)) return 'file';
  return 'hls';
}

export function buildFinalPlayUrl(
  playUrl: string,
  apiKey: string,
  apiUrl?: string
): string {
  const trimmed = (playUrl || '').trim();
  if (!trimmed) return '';
  const base =
    trimmed.startsWith('/') && apiUrl
      ? `${normalizeApiUrl(apiUrl)}${trimmed}`
      : trimmed;
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}key=${encodeURIComponent((apiKey || '').trim())}`;
}

export interface QualityOption {
  label: string;
  playUrl: string;
  streamType: StreamType;
  format: string;
  browserPlayable: boolean;
}

export function normalizeQualitiesList(
  defaultPlayUrl: string,
  defaultStreamType: StreamType,
  qualities?: StreamQuality[],
  defaultFormat?: string,
  defaultBrowserPlayable?: boolean
): QualityOption[] {
  const list: QualityOption[] = [];
  const seen = new Set<string>();

  const push = (
    label: string,
    playUrl: string,
    streamType: StreamType,
    format?: string,
    browserPlayable?: boolean
  ) => {
    if (!playUrl || seen.has(playUrl)) return;
    seen.add(playUrl);
    list.push({
      label,
      playUrl,
      streamType,
      format: streamFormatOf(playUrl, format),
      browserPlayable: isBrowserPlayable(playUrl, format, browserPlayable),
    });
  };

  // Default (primary) source first, then the API qualities.
  push('Default', defaultPlayUrl, defaultStreamType, defaultFormat, defaultBrowserPlayable);

  if (Array.isArray(qualities)) {
    for (const q of qualities) {
      if (!q || typeof q !== 'object' || !q.playUrl) continue;
      push(
        String(q.label || 'Stream'),
        q.playUrl,
        normalizeStreamType(q.streamType || defaultStreamType, q.playUrl, q.format),
        q.format,
        q.browserPlayable
      );
    }
  }

  if (list.length === 1) list[0].label = 'Auto';

  // Browser-playable sources (mp4/webm/hls) before MKV/AVI, which most
  // browsers cannot play at all — otherwise the player loads forever.
  return list
    .map((opt, idx) => ({ opt, idx }))
    .sort((a, b) => {
      if (a.opt.browserPlayable !== b.opt.browserPlayable) {
        return a.opt.browserPlayable ? -1 : 1;
      }
      return a.idx - b.idx;
    })
    .map(({ opt }) => opt);
}

export function formatGenres(genre?: string | string[]): string {
  if (!genre) return '';
  if (Array.isArray(genre)) return genre.filter(Boolean).join(' · ');
  return genre;
}

export async function checkStreamKeyStatus(
  apiUrl: string,
  apiKey: string,
  finalStreamUrl?: string
): Promise<{ blockedCode?: 'PAUSED' | 'EXPIRED'; message?: string }> {
  // First try inspecting the stream URL if provided via a lightweight range/abortable fetch,
  // or check /api/key-info once (no loop) to see if key became PAUSED/EXPIRED.
  try {
    if (finalStreamUrl) {
      const controller = new AbortController();
      const probeTimer = window.setTimeout(() => controller.abort(), 8000);
      const res = await fetch(finalStreamUrl, {
        method: 'GET',
        headers: { Range: 'bytes=0-1' },
        signal: controller.signal,
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = (await res.json()) as ApiEnvelope<unknown>;
        const code = parseErrorCode(json.code);
        if (code === 'PAUSED' || code === 'EXPIRED') {
          const msg = json.error || json.message || code;
          notifyIfBlocked(code, msg);
          return { blockedCode: code, message: msg };
        }
      } else {
        controller.abort();
      }
      window.clearTimeout(probeTimer);
    }
  } catch {
    // Ignore CORS/abort errors on direct stream probe and fall through to /api/key-info
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    try {
      await fetchKeyInfo(apiUrl, apiKey, controller.signal);
    } finally {
      window.clearTimeout(timer);
    }
    return {};
  } catch (err) {
    if (err instanceof MBoxApiError && (err.code === 'PAUSED' || err.code === 'EXPIRED')) {
      return { blockedCode: err.code, message: err.message };
    }
    return {};
  }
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

  const rawPerms = obj.permissions as Record<string, unknown> | undefined;
  const permissions: KeyPermissions = rawPerms && typeof rawPerms === 'object'
    ? {
        tv: Boolean(rawPerms.tv),
        movie: Boolean(rawPerms.movie ?? rawPerms.movies),
        anime: Boolean(rawPerms.anime),
      }
    : { tv: true, movie: true, anime: true };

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
    permissions,
    expiryDate,
    daysLeft,
    requestCount,
    active,
    raw: obj,
  };
}
