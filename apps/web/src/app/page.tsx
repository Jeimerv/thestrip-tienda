import { ClassicHome } from '@/components/home/ClassicHome';
import { RackHome } from '@/components/home2/RackHome';
import { serverApi } from '@/lib/server';
import type { PublicSettings } from '@/lib/types';

export const revalidate = 60;

/** La portada se elige en el panel → Configuración → Portada. */
export default async function HomePage() {
  // Se consulta seguido para que el cambio se vea pronto
  const settings = await serverApi<PublicSettings>('/settings', 15);
  return settings?.home?.design === 'rack' ? <RackHome /> : <ClassicHome />;
}
