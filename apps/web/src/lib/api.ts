import useSWR from 'swr';
import type { PublicSettings, SessionUser } from './types';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Llamada a la API desde el navegador (mismo dominio: Next reenvía /api/* al backend). */
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
    headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* respuesta no JSON */
  }
  if (!res.ok) throw new ApiError(res.status, json?.error ?? 'Ocurrió un error. Intenta de nuevo.');
  return json as T;
}

export const fetcher = <T = any>(path: string) => api<T>(path);

export function useSession() {
  const { data, mutate, isLoading } = useSWR<{ user: SessionUser | null }>('/auth/me', fetcher, { revalidateOnFocus: false });
  return { user: data?.user ?? null, loading: isLoading, mutate };
}

export function useSettings() {
  const { data } = useSWR<PublicSettings>('/settings', fetcher, { revalidateOnFocus: false, dedupingInterval: 60_000 });
  return data;
}

export const can = (user: SessionUser | null, perm: string) => !!user && (user.permissions.includes('*') || user.permissions.includes(perm));
