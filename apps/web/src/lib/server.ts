// Solo para componentes de servidor (SEO y primera carga rápida).
const API_URL = (process.env.API_URL || 'http://localhost:4000').replace(/\/$/, '');

export async function serverApi<T = any>(path: string, revalidate = 60): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}/api${path}`, { next: { revalidate } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
