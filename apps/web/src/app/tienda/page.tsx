import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CatalogView } from '@/components/CatalogView';

export const metadata: Metadata = { title: 'Tienda', description: 'Toda la ropa y accesorios de THE STRIP.' };

export default function ShopPage() {
  return (
    <Suspense>
      <CatalogView />
    </Suspense>
  );
}
