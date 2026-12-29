export interface Totals {
  orders: number;
  units: number;
  revenue: number;
  cogs: number;
  fees: number;
  expenses: number;
  damaged: number;
  purchased: number;
  unitsWithoutCost: number;
  spent: number;
  profit: number;
}
export interface Report {
  from: string;
  to: string;
  days: number;
  totals: Totals;
  previous: Totals;
  series: { date: string; profit: number }[];
  expensesByCategory: { category: string; amount: number }[];
  products: { id: string; name: string; units: number; revenue: number; profit: number | null }[];
}
export interface FinanceProduct {
  id: string;
  name: string;
  price: number;
  cost: number | null;
  active: boolean;
  image: string | null;
  stock: number;
  stockValue: number;
}
export interface FinanceSettings {
  goal: number;
  wompiPct: number;
  wompiFixed: number;
  addiPct: number;
  monthlyFixed: number;
  pendingThisMonth: number;
}

/** Fecha de hoy en Colombia (YYYY-MM-DD). */
export const today = () => new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);
export const shiftDays = (key: string, n: number) => new Date(Date.parse(key) + n * 86_400_000).toISOString().slice(0, 10);

export const marginPct = (price: number, cost: number) => (price > 0 ? Math.round(((price - cost) / price) * 100) : 0);

/** Unidades para juntar un monto. null = imposible (no se gana nada por unidad). */
export const unitsFor = (amount: number, profitPerUnit: number) => (amount <= 0 ? 0 : profitPerUnit > 0 ? Math.ceil(amount / profitPerUnit) : null);

/** Precio y costo promedio por prenda: de las ventas reales si tienen costo; si no, del catálogo. */
export function averageUnit(report: Report, products: FinanceProduct[]) {
  const t = report.totals;
  if (t.units > 0 && t.unitsWithoutCost === 0) {
    return { source: 'sales' as const, price: t.revenue / t.units, cost: (t.cogs + t.fees + t.damaged) / t.units };
  }
  const known = products.filter((p) => p.active && p.cost != null);
  if (!known.length) return null;
  return {
    source: 'catalog' as const,
    price: known.reduce((s, p) => s + p.price, 0) / known.length,
    cost: known.reduce((s, p) => s + p.cost!, 0) / known.length,
  };
}
