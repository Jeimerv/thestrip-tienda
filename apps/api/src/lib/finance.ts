/**
 * Cálculo de ganancias. Todo en COP.
 *
 *   ventas netas (prendas, ya con descuentos y devoluciones)
 * − costo de las prendas vendidas
 * − comisiones de pago − gastos − mercancía dañada
 * = ganancia
 *
 * El domicilio que paga el cliente no cuenta como venta: se asume que va a la transportadora.
 */
import type { Expense, OrderStatus } from '@prisma/client';
import { prisma } from '../db';
import { itemsOf } from './returns';
import { getSetting } from './settings';

const DAY = 86_400_000;
const SOLD: OrderStatus[] = ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'];
// Colombia no tiene horario de verano
const OFFSET = 5 * 3_600_000;

export const dayKey = (d: Date) => new Date(d.getTime() - OFFSET).toISOString().slice(0, 10);
export const addDays = (key: string, n: number) => new Date(Date.parse(key) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;
const rangeOf = (from: string, to: string) => ({ gte: new Date(Date.parse(from) + OFFSET), lt: new Date(Date.parse(to) + DAY + OFFSET) });

/** Fechas en que un gasto cae dentro del rango (los mensuales se repiten el mismo día). */
export function occurrences(e: Pick<Expense, 'date' | 'monthly' | 'endsAt'>, from: string, to: string): string[] {
  const start = e.date.toISOString().slice(0, 10);
  if (!e.monthly) return start >= from && start <= to ? [start] : [];
  const end = e.endsAt?.toISOString().slice(0, 10);
  const day = Number(start.slice(8));
  const first = start > from ? start : from;
  const out: string[] = [];
  for (let y = Number(first.slice(0, 4)), m = Number(first.slice(5, 7)); ; m++) {
    if (m > 12) {
      m = 1;
      y++;
    }
    // Un gasto del día 31 cae el último día en los meses más cortos
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const key = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
    if (key > to || (end && key > end)) return out;
    if (key >= first) out.push(key);
  }
}

export interface ProductResult {
  id: string;
  name: string;
  units: number;
  revenue: number;
  /** null si a alguna unidad le falta el costo */
  profit: number | null;
}

export async function financeReport(from: string, to: string) {
  const range = rangeOf(from, to);
  const [cfg, orders, expenses, movements] = await Promise.all([
    getSetting('finance'),
    prisma.order.findMany({
      where: { createdAt: range, status: { in: [...SOLD, 'REFUNDED'] } },
      select: {
        status: true, subtotal: true, discount: true, total: true, couponCode: true, paymentMethod: true, stockReleased: true, createdAt: true,
        items: { select: { id: true, productId: true, name: true, unitPrice: true, unitCost: true, qty: true } },
        returns: { where: { status: 'RESOLVED' }, select: { items: true, resolution: true, restocked: true } },
      },
    }),
    prisma.expense.findMany({ where: { date: { lte: new Date(to) } } }),
    prisma.inventoryMovement.findMany({
      where: { createdAt: range, reason: { in: ['INITIAL', 'RESTOCK', 'DAMAGED'] } },
      select: { delta: true, reason: true, createdAt: true, variant: { select: { product: { select: { cost: true } } } } },
    }),
  ]);

  const ids = [...new Set(orders.flatMap((o) => o.items.map((i) => i.productId)).filter((x): x is string => !!x))];
  const codes = [...new Set(orders.map((o) => o.couponCode).filter((x): x is string => !!x))];
  const [products, credits] = await Promise.all([
    prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, cost: true } }),
    prisma.returnRequest.findMany({ where: { couponCode: { in: codes } }, select: { couponCode: true } }),
  ]);
  const byId = new Map(products.map((p) => [p.id, p]));
  // Un saldo a favor es plata que el cliente ya había pagado, no un descuento
  const creditCodes = new Set(credits.map((c) => c.couponCode));

  const t = { orders: 0, units: 0, revenue: 0, cogs: 0, fees: 0, expenses: 0, damaged: 0, purchased: 0, unitsWithoutCost: 0 };
  const profitByDay = new Map<string, number>();
  const bump = (key: string, n: number) => profitByDay.set(key, (profitByDay.get(key) ?? 0) + n);
  const perProduct = new Map<string, ProductResult & { cost: number; missing: boolean }>();

  for (const o of orders) {
    const refunded = o.status === 'REFUNDED';
    const discount = o.couponCode && creditCodes.has(o.couponCode) ? 0 : o.discount;
    const ratio = o.subtotal ? (o.subtotal - discount) / o.subtotal : 0;
    let day = 0;
    if (!refunded) t.orders++;
    for (const i of o.items) {
      const p = i.productId ? byId.get(i.productId) : undefined;
      const unitCost = i.unitCost ?? p?.cost ?? null;
      let back = 0; // unidades cuyo dinero se devolvió
      let costUnits = refunded && o.stockReleased ? 0 : i.qty; // unidades que ya no están en inventario
      for (const r of o.returns) {
        const qty = itemsOf(r).filter((x) => x.orderItemId === i.id).reduce((s, x) => s + x.qty, 0);
        if (r.resolution === 'EXCHANGE') {
          // La que llegó dañada se pierde además de la que se envió
          if (!r.restocked) costUnits += qty;
        } else {
          back += qty;
          if (r.restocked && !(refunded && o.stockReleased)) costUnits -= qty;
        }
      }
      const units = refunded ? 0 : i.qty - back;
      const revenue = i.unitPrice * units * ratio;
      const cost = costUnits * (unitCost ?? 0);
      const missing = unitCost == null && costUnits > 0;
      t.units += units;
      t.revenue += revenue;
      t.cogs += cost;
      if (missing) t.unitsWithoutCost += costUnits;
      day += revenue - cost;

      const key = i.productId ?? i.name;
      const row = perProduct.get(key) ?? { id: key, name: p?.name ?? i.name, units: 0, revenue: 0, profit: null, cost: 0, missing: false };
      row.units += units;
      row.revenue += revenue;
      row.cost += cost;
      row.missing ||= missing;
      perProduct.set(key, row);
    }
    const fee =
      o.paymentMethod === 'WOMPI' ? (o.total * cfg.wompiPct) / 100 + (o.total ? cfg.wompiFixed : 0) : o.paymentMethod === 'ADDI' ? (o.total * cfg.addiPct) / 100 : 0;
    t.fees += fee;
    bump(dayKey(o.createdAt), day - fee);
  }

  const byCategory = new Map<string, number>();
  for (const e of expenses) {
    for (const key of occurrences(e, from, to)) {
      t.expenses += e.amount;
      byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount);
      bump(key, -e.amount);
    }
  }
  for (const m of movements) {
    const value = m.delta * (m.variant.product.cost ?? 0);
    if (m.reason === 'DAMAGED') {
      t.damaged -= value;
      bump(dayKey(m.createdAt), value);
    } else t.purchased += value;
  }

  for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] = Math.round(t[k]);
  const spent = t.cogs + t.fees + t.expenses + t.damaged;
  const profit = t.revenue - spent;

  // Por día hasta dos meses; por mes en rangos más largos
  const monthly = daysBetween(from, to) > 62;
  const series = new Map<string, number>();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const key = monthly ? d.slice(0, 7) : d;
    series.set(key, (series.get(key) ?? 0) + (profitByDay.get(d) ?? 0));
  }

  return {
    totals: { ...t, spent, profit },
    series: [...series].map(([date, value]) => ({ date, profit: Math.round(value) })),
    expensesByCategory: [...byCategory].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
    products: [...perProduct.values()]
      .map(({ cost, missing, ...r }): ProductResult => ({ ...r, revenue: Math.round(r.revenue), profit: missing ? null : Math.round(r.revenue - cost) }))
      .sort((a, b) => (b.profit ?? -Infinity) - (a.profit ?? -Infinity)),
  };
}
