'use client';
import { use } from 'react';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { OrderView } from '@/components/OrderView';

function Inner({ id }: { id: string }) {
  const sp = useSearchParams();
  return <OrderView id={id} fresh={sp.get('nuevo') === '1'} />;
}

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Suspense>
      <Inner id={id} />
    </Suspense>
  );
}
