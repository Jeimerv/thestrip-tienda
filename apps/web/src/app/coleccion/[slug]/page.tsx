import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { CatalogView } from '@/components/CatalogView';
import { serverApi } from '@/lib/server';
import type { Collection } from '@/lib/types';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const c = await serverApi<Collection>(`/collections/${slug}`);
  return { title: c?.name ?? 'Colección', description: c?.description ?? undefined };
}

export default async function CollectionPage({ params }: Params) {
  const { slug } = await params;
  const c = await serverApi<Collection>(`/collections/${slug}`);
  if (!c) notFound();
  return (
    <Suspense>
      <CatalogView fixedCollection={slug} title={c.name} description={c.description} />
    </Suspense>
  );
}
