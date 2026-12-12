import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

const metroHost = Constants.expoConfig?.hostUri?.split(':')[0];
export const API_BASE =
  process.env.EXPO_PUBLIC_API_URL ||
  (__DEV__ && metroHost ? `http://${metroHost}:3000/api` : 'https://alsel.netivon.com/api');

const API_ORIGIN = API_BASE.replace(/\/api\/?$/, '');

export function resolveImageUrl(value?: string | null) {
  if (!value || typeof value !== 'string') return null;
  const url = value.trim();
  if (!url) return null;
  if (/^(https?:)?\/\//i.test(url)) return url.startsWith('//') ? `https:${url}` : url;
  return `${API_ORIGIN}/${url.replace(/^\//, '')}`;
}

export function listingPhotos(value?: string[] | string | null) {
  if (Array.isArray(value)) return value.map(resolveImageUrl).filter((url): url is string => Boolean(url));
  if (typeof value !== 'string' || !value.trim()) return [];
  const normalized = value.trim();
  try {
    const parsed = JSON.parse(normalized);
    if (Array.isArray(parsed)) return parsed.map(resolveImageUrl).filter((url): url is string => Boolean(url));
  } catch {}
  const url = resolveImageUrl(normalized);
  return url ? [url] : [];
}

export const TOKEN_KEY = 'alsell_access_token';
export const USER_KEY = 'alsell_account';

export async function readToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function saveToken(token: string) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearToken() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(USER_KEY);
}

export async function readUser<T>() {
  const value = await SecureStore.getItemAsync(USER_KEY);
  return value ? JSON.parse(value) as T : null;
}

export async function saveUser(user: unknown) {
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
}

export async function apiRequest<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `Request failed (${response.status})`);
  return data as T;
}
