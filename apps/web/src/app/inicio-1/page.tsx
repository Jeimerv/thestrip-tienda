import type { Metadata } from 'next';
import { DesignSwitch } from '@/components/DesignSwitch';
import { ClassicHome } from '@/components/home/ClassicHome';

// Vista previa de la portada 1, sea o no la que está activa
export const revalidate = 60;
export const metadata: Metadata = { title: 'Portada · Diseño 1', robots: { index: false, follow: false } };

export default function Preview() {
  return (
    <>
      <ClassicHome />
      <DesignSwitch current={1} />
    </>
  );
}
