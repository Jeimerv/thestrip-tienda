import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { env } from '../env';
import { asyncHandler, HttpError } from '../http';
import { applyPaymentResult } from '../lib/orderService';
import { mapAddiStatus } from '../payments/addi';
import { fetchWompiTransaction, mapWompiStatus, verifyWompiEvent } from '../payments/wompi';

export const paymentsRouter = Router();

async function applyWompiTransaction(tx: { id: string; status: string; reference: string; amount_in_cents: number }) {
  const order = await prisma.order.findUnique({ where: { paymentRef: tx.reference } });
  if (!order) return null;
  if (tx.amount_in_cents !== order.total * 100) {
    console.error(`Wompi: monto no coincide en pedido #${order.number}`, tx.amount_in_cents, order.total * 100);
    throw new HttpError(400, 'El monto de la transacción no coincide con el pedido');
  }
  return applyPaymentResult(order.id, 'WOMPI', mapWompiStatus(tx.status), {
    providerRef: tx.id,
    amount: order.total,
    raw: tx as unknown as object,
  });
}

// Webhook de eventos de Wompi (configurar en Wompi → Desarrolladores → URL de eventos)
paymentsRouter.post(
  '/wompi/webhook',
  asyncHandler(async (req, res) => {
    const body = req.body;
    const header = typeof req.headers['x-event-checksum'] === 'string' ? req.headers['x-event-checksum'] : undefined;
    if (!verifyWompiEvent(body, header)) throw new HttpError(401, 'Firma inválida');
    if (body.event === 'transaction.updated' && body.data?.transaction) {
      await applyWompiTransaction(body.data.transaction);
    }
    res.json({ ok: true });
  }),
);

// Al volver del checkout, el frontend confirma consultando la transacción directo a Wompi
paymentsRouter.post(
  '/wompi/confirm',
  asyncHandler(async (req, res) => {
    const { transactionId, orderPublicId } = z.object({ transactionId: z.string().min(1), orderPublicId: z.string().min(1) }).parse(req.body);
    const order = await prisma.order.findUnique({ where: { publicId: orderPublicId } });
    if (!order) throw new HttpError(404, 'Pedido no encontrado');
    const tx = await fetchWompiTransaction(transactionId);
    if (tx.reference !== order.paymentRef) throw new HttpError(400, 'La transacción no corresponde a este pedido');
    await applyWompiTransaction(tx);
    const fresh = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    res.json({ status: fresh.status, paymentStatus: fresh.paymentStatus });
  }),
);

const sameSecret = (a: string, b: string) => {
  const hash = (v: string) => crypto.createHash('sha256').update(v).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
};

// Callback de Addi (Basic Auth con las credenciales de notificación del portal de aliados)
paymentsRouter.post(
  '/addi/callback',
  asyncHandler(async (req, res) => {
    const { ADDI_CALLBACK_USER: user, ADDI_CALLBACK_PASSWORD: password } = env;
    const expected = `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
    if (!user || !password || !sameSecret(req.headers.authorization ?? '', expected)) throw new HttpError(401, 'No autorizado');

    const { orderId, status, applicationId, approvedAmount } = z
      .object({
        orderId: z.union([z.string(), z.number()]),
        status: z.string(),
        applicationId: z.string().optional(),
        approvedAmount: z.coerce.number().optional(),
      })
      .passthrough()
      .parse(req.body);
    const order = await prisma.order.findUnique({ where: { paymentRef: String(orderId) } });
    if (order) {
      const paymentStatus = mapAddiStatus(status);
      if (paymentStatus === 'APPROVED' && approvedAmount !== order.total) {
        console.error(`Addi: monto no coincide en pedido #${order.number}`, approvedAmount, order.total);
        throw new HttpError(400, 'El monto aprobado no coincide con el pedido');
      }
      await applyPaymentResult(order.id, 'ADDI', paymentStatus, { providerRef: applicationId, amount: order.total, raw: req.body });
    }
    // Addi exige recibir de vuelta el mismo JSON que envió
    res.json(req.body);
  }),
);
