import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CatalogView } from '@/components/CatalogView';
import { serverApi } from '@/lib/server';
import type { Category } from '@/lib/types';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const cats = await serverApi<Category[]>('/categories');
  const c = cats?.find((x) => x.slug === slug);
  return { title: c?.name ?? 'Categoría', description: c?.description ?? undefined };
}

export default async function CategoryPage({ params }: Params) {
  const { slug } = await params;
  const cats = await serverApi<Category[]>('/categories');
  const c = cats?.find((x) => x.slug === slug);
  return (
    <Suspense>
      <CatalogView fixedCategory={slug} title={c?.name} description={c?.description} />
    </Suspense>
  );
}
