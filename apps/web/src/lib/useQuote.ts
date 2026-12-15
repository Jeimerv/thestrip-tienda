'use client';
import useSWR from 'swr';
import { api } from './api';
import type { CartItem } from './cart';
import type { Quote } from './types';

export interface QuoteParams {
  items: CartItem[];
  couponCode?: string;
  email?: string;
  method: 'DELIVERY' | 'PICKUP';
  department?: string;
  city?: string;
}

/** Pide al servidor los precios reales (promociones, cupón y domicilio). El cliente nunca fija precios. */
export function useQuote(p: QuoteParams) {
  const payload = {
    items: p.items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
    couponCode: p.couponCode || undefined,
    email: p.email || undefined,
    method: p.method,
    department: p.department || undefined,
    city: p.city || undefined,
  };
  const key = p.items.length ? ['quote', JSON.stringify(payload)] : null;
  const { data, error, isLoading } = useSWR<Quote>(key, () => api<Quote>('/quote', { body: payload }), {
    keepPreviousData: true,
    revalidateOnFocus: false,
  });
  return { quote: data, error, loading: isLoading };
}
