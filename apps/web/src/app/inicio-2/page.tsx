import type { Metadata } from 'next';
import { DesignSwitch } from '@/components/DesignSwitch';
import { RackHome } from '@/components/home2/RackHome';

// Vista previa de la portada 2, sea o no la que está activa
export const revalidate = 60;
export const metadata: Metadata = { title: 'Portada · Diseño 2', robots: { index: false, follow: false } };

export default function Preview() {
  return (
    <>
      <RackHome />
      <DesignSwitch current={2} />
    </>
  );
}
