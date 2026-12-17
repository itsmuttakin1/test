export const DEFAULT_API_URL = 'https://mbox-api.onrender.com';
export const DEFAULT_ADMIN_PASSWORD = 'admin123';

export const STORAGE_KEYS = {
  API_URL: 'mbox_api_url',
  API_KEY: 'mbox_api_key',
  ADMIN_PASSWORD: 'mbox_admin_password',
  ADMIN_AUTH: 'mbox_admin_authenticated',
} as const;

export const CONFIG_CHANGE_EVENT = 'mbox-config-changed';

export function normalizeApiUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return DEFAULT_API_URL;
  return trimmed.replace(/\/+$/, '');
}

export function getStoredApiConfig(): { apiUrl: string; apiKey: string } {
  if (typeof window === 'undefined') {
    return { apiUrl: DEFAULT_API_URL, apiKey: '' };
  }
  const savedUrl = localStorage.getItem(STORAGE_KEYS.API_URL);
  const savedKey = localStorage.getItem(STORAGE_KEYS.API_KEY);
  return {
    apiUrl: normalizeApiUrl(savedUrl || DEFAULT_API_URL),
    apiKey: (savedKey || '').trim(),
  };
}

export function saveStoredApiConfig(apiUrl: string, apiKey: string): { apiUrl: string; apiKey: string } {
  const normalizedUrl = normalizeApiUrl(apiUrl);
  const trimmedKey = apiKey.trim();
  localStorage.setItem(STORAGE_KEYS.API_URL, normalizedUrl);
  localStorage.setItem(STORAGE_KEYS.API_KEY, trimmedKey);
  window.dispatchEvent(new CustomEvent(CONFIG_CHANGE_EVENT, { detail: { apiUrl: normalizedUrl, apiKey: trimmedKey } }));
  return { apiUrl: normalizedUrl, apiKey: trimmedKey };
}

export function getAdminPassword(): string {
  if (typeof window === 'undefined') return DEFAULT_ADMIN_PASSWORD;
  return localStorage.getItem(STORAGE_KEYS.ADMIN_PASSWORD) || DEFAULT_ADMIN_PASSWORD;
}

export function setAdminPassword(newPassword: string): void {
  localStorage.setItem(STORAGE_KEYS.ADMIN_PASSWORD, newPassword);
}

export function isAdminAuthenticated(): boolean {
  if (typeof window === 'undefined') return false;
  return sessionStorage.getItem(STORAGE_KEYS.ADMIN_AUTH) === 'true';
}

export function setAdminAuthenticated(authed: boolean): void {
  if (authed) {
    sessionStorage.setItem(STORAGE_KEYS.ADMIN_AUTH, 'true');
  } else {
    sessionStorage.removeItem(STORAGE_KEYS.ADMIN_AUTH);
  }
}
