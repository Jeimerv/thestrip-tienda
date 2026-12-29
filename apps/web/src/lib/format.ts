export const money = (n: number | null | undefined) => {
  const v = Math.round(n ?? 0);
  return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('es-CO');
};

export const dateShort = (d: string | Date) =>
  new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });

export const dateTime = (d: string | Date) =>
  new Date(d).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export const ORDER_STATUS: Record<string, { label: string; tone: string }> = {
  PENDING: { label: 'Pendiente', tone: 'bg-amber-200 text-amber-900' },
  PAID: { label: 'Pagado', tone: 'bg-lime text-ink' },
  PROCESSING: { label: 'Preparando', tone: 'bg-sky-200 text-sky-900' },
  SHIPPED: { label: 'Enviado', tone: 'bg-indigo-200 text-indigo-900' },
  DELIVERED: { label: 'Entregado', tone: 'bg-emerald-200 text-emerald-900' },
  CANCELLED: { label: 'Cancelado', tone: 'bg-red-200 text-red-900' },
  REFUNDED: { label: 'Reembolsado', tone: 'bg-zinc-300 text-zinc-800' },
};

export const PAYMENT_METHOD: Record<string, string> = {
  WOMPI: 'Tarjeta / PSE / Nequi (Wompi)',
  ADDI: 'Addi (cuotas)',
  COD: 'Contra entrega',
  TRANSFER: 'Transferencia',
};

export const PAYMENT_STATUS: Record<string, string> = {
  PENDING: 'Pendiente',
  APPROVED: 'Aprobado',
  DECLINED: 'Rechazado',
  VOIDED: 'Anulado',
  ERROR: 'Error',
};

export const DEPARTMENTS = [
  'Amazonas', 'Antioquia', 'Arauca', 'Atlántico', 'Bogotá D.C.', 'Bolívar', 'Boyacá', 'Caldas', 'Caquetá', 'Casanare',
  'Cauca', 'Cesar', 'Chocó', 'Córdoba', 'Cundinamarca', 'Guainía', 'Guaviare', 'Huila', 'La Guajira', 'Magdalena',
  'Meta', 'Nariño', 'Norte de Santander', 'Putumayo', 'Quindío', 'Risaralda', 'San Andrés y Providencia', 'Santander',
  'Sucre', 'Tolima', 'Valle del Cauca', 'Vaupés', 'Vichada',
];

export const RETURN_STATUS: Record<string, { label: string; tone: string }> = {
  REQUESTED: { label: 'Nueva', tone: 'bg-amber-200 text-amber-900' },
  APPROVED: { label: 'Aprobada', tone: 'bg-sky-200 text-sky-900' },
  RECEIVED: { label: 'Recibida', tone: 'bg-indigo-200 text-indigo-900' },
  RESOLVED: { label: 'Resuelta', tone: 'bg-emerald-200 text-emerald-900' },
  REJECTED: { label: 'Rechazada', tone: 'bg-red-200 text-red-900' },
};

export const RESOLUTION: Record<string, string> = { CREDIT: 'Saldo a favor', MONEY: 'Reembolso', EXCHANGE: 'Cambio' };
