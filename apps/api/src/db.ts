import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient({
  // Los costos nunca salen de la base salvo que se pidan con omit: { cost: false }.
  // Así no se filtran a la tienda pública ni a roles sin permiso de finanzas.
  omit: { product: { cost: true }, orderItem: { unitCost: true } },
});

export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
export type Db = typeof prisma | Tx;
