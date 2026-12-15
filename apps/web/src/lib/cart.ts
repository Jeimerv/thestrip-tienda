'use client';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface CartItem {
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  image: string | null;
  size: string | null;
  color: string | null;
  colorHex: string | null;
  price: number;
  qty: number;
  maxStock: number;
}

interface CartState {
  items: CartItem[];
  open: boolean;
  couponCode: string;
  add: (item: Omit<CartItem, 'qty'>, qty?: number) => void;
  setQty: (variantId: string, qty: number) => void;
  remove: (variantId: string) => void;
  clear: () => void;
  setOpen: (open: boolean) => void;
  setCoupon: (code: string) => void;
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      open: false,
      couponCode: '',
      add: (item, qty = 1) =>
        set((s) => {
          const existing = s.items.find((i) => i.variantId === item.variantId);
          const max = Math.max(1, Math.min(item.maxStock, 10));
          if (existing) {
            return {
              items: s.items.map((i) => (i.variantId === item.variantId ? { ...i, ...item, qty: Math.min(max, i.qty + qty) } : i)),
              open: true,
            };
          }
          return { items: [...s.items, { ...item, qty: Math.min(max, qty) }], open: true };
        }),
      setQty: (variantId, qty) =>
        set((s) => ({
          items: s.items
            .map((i) => (i.variantId === variantId ? { ...i, qty: Math.max(0, Math.min(qty, Math.min(i.maxStock, 10))) } : i))
            .filter((i) => i.qty > 0),
        })),
      remove: (variantId) => set((s) => ({ items: s.items.filter((i) => i.variantId !== variantId) })),
      clear: () => set({ items: [], couponCode: '' }),
      setOpen: (open) => set({ open }),
      setCoupon: (couponCode) => set({ couponCode }),
    }),
    {
      name: 'thestrip-cart',
      partialize: (s) => ({ items: s.items, couponCode: s.couponCode }),
    },
  ),
);

export const cartCount = (items: CartItem[]) => items.reduce((n, i) => n + i.qty, 0);
