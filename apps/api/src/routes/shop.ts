import crypto from 'crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db';
import { env, isProd, primaryWebUrl } from '../env';
import { asyncHandler, HttpError } from '../http';
import { requireAuth } from '../middleware/auth';
import { adjustStock } from '../lib/inventory';
import { emailLayout, escapeHtml, sendMail } from '../lib/mailer';
import { cancelOrder, money, sendOrderEmail } from '../lib/orderService';
import { buildQuote } from '../lib/pricing';
import { getSetting } from '../lib/settings';
import { addiEnabled, createAddiApplication } from '../payments/addi';
import { wompiCheckoutUrl, wompiEnabled } from '../payments/wompi';

export const shopRouter = Router();

const itemsSchema = z
  .array(z.object({ variantId: z.string().min(1), qty: z.coerce.number().int().min(1).max(10) }))
  .min(1, 'Tu carrito está vacío')
  .max(30);

// ───────────── Cotización (carrito / checkout) ─────────────

shopRouter.post(
  '/quote',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        items: z.array(z.object({ variantId: z.string(), qty: z.coerce.number().int().min(1).max(10) })).max(30),
        couponCode: z.string().optional(),
        email: z.string().optional(),
        method: z.enum(['DELIVERY', 'PICKUP']).default('DELIVERY'),
        department: z.string().optional(),
        city: z.string().optional(),
      })
      .parse(req.body);
    res.json(await buildQuote(prisma, body, false));
  }),
);

// ───────────── Crear pedido ─────────────

const orderSchema = z
  .object({
    customer: z.object({
      name: z.string().trim().min(2, 'Escribe tu nombre'),
      email: z.string().trim().toLowerCase().email('Correo inválido'),
      phone: z.string().trim().min(7, 'Teléfono inválido'),
      docType: z.enum(['CC', 'CE', 'NIT', 'PASAPORTE']).optional(),
      docNumber: z.string().trim().optional(),
    }),
    shipping: z.object({
      method: z.enum(['DELIVERY', 'PICKUP']),
      department: z.string().trim().optional(),
      city: z.string().trim().optional(),
      address: z.string().trim().optional(),
      notes: z.string().trim().max(300).optional(),
    }),
    items: itemsSchema,
    couponCode: z.string().trim().optional(),
    paymentMethod: z.enum(['WOMPI', 'ADDI', 'COD', 'TRANSFER']),
    whatsappOptIn: z.boolean().default(false),
  })
  .refine((d) => d.shipping.method === 'PICKUP' || (d.shipping.department && d.shipping.city && d.shipping.address), {
    message: 'Completa la dirección de entrega',
    path: ['shipping'],
  })
  .refine((d) => d.paymentMethod !== 'ADDI' || (d.customer.docNumber && d.customer.docType === 'CC'), {
    message: 'Addi solo está disponible con cédula de ciudadanía (CC)',
    path: ['customer'],
  });

async function assertPaymentAllowed(method: string, total: number, shipMethod: string) {
  const s = await getSetting('payments');
  if (method === 'WOMPI' && !(s.wompi && wompiEnabled())) throw new HttpError(400, 'Pago con tarjeta/PSE no disponible por ahora');
  if (method === 'ADDI') {
    if (!(s.addi && addiEnabled())) throw new HttpError(400, 'Addi no está disponible por ahora');
    if (total < s.addiMin) throw new HttpError(400, `Addi aplica desde ${money(s.addiMin)}`);
    if (s.addiMax > 0 && total > s.addiMax) throw new HttpError(400, `Addi aplica hasta ${money(s.addiMax)}`);
  }
  if (method === 'COD') {
    if (!s.cod) throw new HttpError(400, 'Pago contra entrega no disponible');
    if (shipMethod !== 'DELIVERY') throw new HttpError(400, 'El pago contra entrega solo aplica para domicilios');
    if (s.codMax > 0 && total > s.codMax) throw new HttpError(400, `Contra entrega aplica hasta ${money(s.codMax)}`);
  }
  if (method === 'TRANSFER' && !s.transfer) throw new HttpError(400, 'Transferencia no disponible');
}

async function startPayment(order: Awaited<ReturnType<typeof loadOrderForPayment>>) {
  if (order.paymentMethod === 'WOMPI') {
    return { method: 'WOMPI' as const, redirectUrl: wompiCheckoutUrl({ ...order, paymentRef: order.paymentRef! }) };
  }
  if (order.paymentMethod === 'ADDI') {
    const url = await createAddiApplication({
      number: order.number,
      publicId: order.publicId,
      paymentRef: order.paymentRef!,
      subtotal: order.subtotal,
      discount: order.discount,
      shipping: order.shipping,
      total: order.total,
      email: order.email,
      name: order.name,
      phone: order.phone,
      docType: order.docType,
      docNumber: order.docNumber,
      shipCity: order.shipCity,
      shipAddress: order.shipAddress,
      items: order.items.map((i) => ({ sku: i.sku, name: i.name, qty: i.qty, unitPrice: i.unitPrice, image: i.image })),
    });
    return { method: 'ADDI' as const, redirectUrl: url };
  }
  if (order.paymentMethod === 'TRANSFER') {
    const s = await getSetting('payments');
    return { method: 'TRANSFER' as const, instructions: s.transferInstructions };
  }
  return { method: 'COD' as const };
}

const loadOrderForPayment = (id: string) => prisma.order.findUniqueOrThrow({ where: { id }, include: { items: true } });

shopRouter.post(
  '/orders',
  asyncHandler(async (req, res) => {
    const data = orderSchema.parse(req.body);

    const created = await prisma.$transaction(
      async (tx) => {
        const quote = await buildQuote(
          tx,
          {
            items: data.items,
            couponCode: data.couponCode,
            email: data.customer.email,
            method: data.shipping.method,
            department: data.shipping.department,
            city: data.shipping.city,
          },
          true,
        );
        await assertPaymentAllowed(data.paymentMethod, quote.total, data.shipping.method);

        // Reservar el cupón (uso único / límite de usos) de forma atómica
        if (quote.coupon) {
          const c = await tx.coupon.findUniqueOrThrow({ where: { id: quote.coupon.id } });
          const r = await tx.coupon.updateMany({
            where: { id: c.id, ...(c.maxUses != null ? { usedCount: { lt: c.maxUses } } : {}) },
            data: { usedCount: { increment: 1 } },
          });
          if (r.count === 0) throw new HttpError(400, 'El cupón ya alcanzó su límite de usos');
        }

        // El costo se congela en el pedido: si luego cambia, la ganancia de esta venta no se altera
        const costs = new Map(
          (await tx.product.findMany({ where: { id: { in: quote.lines.map((l) => l.productId) } }, select: { id: true, cost: true } })).map((p) => [p.id, p.cost]),
        );
        const order = await tx.order.create({
          data: {
            userId: req.user?.id,
            email: data.customer.email,
            name: data.customer.name,
            phone: data.customer.phone,
            whatsappOptIn: data.whatsappOptIn,
            docType: data.customer.docType,
            docNumber: data.customer.docNumber,
            shipMethod: data.shipping.method,
            shipDepartment: data.shipping.method === 'DELIVERY' ? data.shipping.department : null,
            shipCity: data.shipping.method === 'DELIVERY' ? data.shipping.city : null,
            shipAddress: data.shipping.method === 'DELIVERY' ? data.shipping.address : null,
            shipNotes: data.shipping.notes,
            subtotal: quote.subtotal,
            discount: quote.discount,
            shipping: quote.shipping,
            total: quote.total,
            couponCode: quote.coupon?.code,
            paymentMethod: data.paymentMethod,
            items: {
              create: quote.lines.map((l) => ({
                variantId: l.variantId,
                productId: l.productId,
                name: l.name,
                sku: l.sku,
                size: l.size,
                color: l.color,
                image: l.image,
                unitPrice: l.unitPrice,
                unitCost: costs.get(l.productId) ?? null,
                qty: l.qty,
              })),
            },
          },
        });
        for (const l of quote.lines) {
          await adjustStock(tx, l.variantId, -l.qty, 'SALE', { orderId: order.id, note: `Pedido #${order.number}` });
        }
        return tx.order.update({ where: { id: order.id }, data: { paymentRef: `TS${order.number}` } });
      },
      { timeout: 20000, maxWait: 10000 },
    );

    let payment;
    try {
      payment = await startPayment(await loadOrderForPayment(created.id));
    } catch (e) {
      await cancelOrder(created.id, 'No se pudo iniciar el pago');
      throw e;
    }
    if (payment.method === 'COD' || payment.method === 'TRANSFER') await sendOrderEmail(created.id, 'created');

    res.status(201).json({
      order: { publicId: created.publicId, number: created.number, total: created.total },
      payment,
    });
  }),
);

// ───────────── Ver / reintentar pago de un pedido ─────────────

function publicOrder(o: Awaited<ReturnType<typeof loadOrderForPayment>>) {
  return {
    publicId: o.publicId,
    number: o.number,
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    name: o.name,
    email: o.email,
    shipMethod: o.shipMethod,
    shipDepartment: o.shipDepartment,
    shipCity: o.shipCity,
    shipAddress: o.shipAddress,
    subtotal: o.subtotal,
    discount: o.discount,
    shipping: o.shipping,
    total: o.total,
    couponCode: o.couponCode,
    trackingNumber: o.trackingNumber,
    carrier: o.carrier,
    createdAt: o.createdAt,
    items: o.items.map((i) => ({ name: i.name, size: i.size, color: i.color, image: i.image, unitPrice: i.unitPrice, qty: i.qty })),
  };
}

shopRouter.get(
  '/orders/:publicId',
  asyncHandler(async (req, res) => {
    const o = await prisma.order.findUnique({ where: { publicId: String(req.params.publicId) }, include: { items: true } });
    if (!o) throw new HttpError(404, 'Pedido no encontrado');
    const s = await getSetting('payments');
    res.json({ ...publicOrder(o), transferInstructions: o.paymentMethod === 'TRANSFER' ? s.transferInstructions : undefined });
  }),
);

shopRouter.post(
  '/orders/:publicId/pay',
  asyncHandler(async (req, res) => {
    const { paymentMethod } = z.object({ paymentMethod: z.enum(['WOMPI', 'ADDI']).optional() }).parse(req.body ?? {});
    const o = await prisma.order.findUnique({ where: { publicId: String(req.params.publicId) } });
    if (!o) throw new HttpError(404, 'Pedido no encontrado');
    if (o.status !== 'PENDING' || o.paymentStatus === 'APPROVED') throw new HttpError(400, 'Este pedido ya no admite pago');
    const method = paymentMethod ?? (o.paymentMethod === 'ADDI' ? 'ADDI' : 'WOMPI');
    await assertPaymentAllowed(method, o.total, o.shipMethod);
    // Nueva referencia en cada intento para evitar colisiones con intentos anteriores
    const updated = await prisma.order.update({
      where: { id: o.id },
      data: { paymentMethod: method, paymentStatus: 'PENDING', paymentRef: `TS${o.number}-${crypto.randomBytes(3).toString('hex')}` },
    });
    res.json({ payment: await startPayment(await loadOrderForPayment(updated.id)) });
  }),
);

// ───────────── Pedidos de la cuenta ─────────────

shopRouter.get(
  '/account/orders',
  requireAuth,
  asyncHandler(async (req, res) => {
    const list = await prisma.order.findMany({
      where: { OR: [{ userId: req.user!.id }, { email: req.user!.email }] },
      orderBy: { createdAt: 'desc' },
      include: { items: true },
      take: 50,
    });
    res.json(list.map(publicOrder));
  }),
);

// ───────────── Boletín con cupón de bienvenida ─────────────

const newsletterLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false });

shopRouter.post(
  '/newsletter/subscribe',
  newsletterLimiter,
  asyncHandler(async (req, res) => {
    const { email, name } = z
      .object({ email: z.string().trim().toLowerCase().email('Correo inválido'), name: z.string().trim().max(80).optional() })
      .parse(req.body);
    const cfg = await getSetting('newsletter');
    if (!cfg.enabled) throw new HttpError(400, 'La suscripción no está disponible');

    const existing = await prisma.subscriber.findUnique({ where: { email } });
    if (existing?.couponCode) {
      if (!existing.subscribed) await prisma.subscriber.update({ where: { id: existing.id }, data: { subscribed: true } });
      return res.json({ ok: true, alreadySubscribed: true });
    }

    const code = 'BIENVENIDO-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const endsAt = new Date(Date.now() + cfg.validDays * 24 * 60 * 60 * 1000);
    const [, subscriber] = await prisma.$transaction([
      prisma.coupon.create({
        data: {
          code,
          description: 'Cupón de bienvenida del boletín',
          type: cfg.couponType as 'PERCENT' | 'FIXED' | 'FREE_SHIPPING',
          value: cfg.couponValue,
          minSubtotal: cfg.minSubtotal,
          maxUses: 1,
          email,
          endsAt,
        },
      }),
      existing
        ? prisma.subscriber.update({ where: { id: existing.id }, data: { couponCode: code, subscribed: true, name: name ?? existing.name } })
        : prisma.subscriber.create({ data: { email, name, couponCode: code } }),
    ]);

    const offer =
      cfg.couponType === 'PERCENT' ? `${cfg.couponValue}% de descuento` : cfg.couponType === 'FIXED' ? `${money(cfg.couponValue)} de descuento` : 'envío gratis';
    const sent = await sendMail({
      to: email,
      subject: `Tu cupón de bienvenida: ${offer} · THE STRIP`,
      html: emailLayout({
        title: `Bienvenido a la lista`,
        bodyHtml: `<p>Gracias por suscribirte. Aquí está tu cupón de <b>${escapeHtml(offer)}</b>:</p>
          <p style="font-size:26px;font-weight:900;letter-spacing:.08em;background:#0b0b0c;color:#ffffff;padding:14px 18px;border-radius:12px;display:inline-block">${code}</p>
          <p>Válido hasta el ${endsAt.toLocaleDateString('es-CO')} y solo con este correo.</p>`,
        ctaLabel: 'Ir a la tienda',
        ctaUrl: `${primaryWebUrl}/tienda`,
        footer: `<a href="${env.API_URL}/api/newsletter/unsubscribe?token=${subscriber.unsubToken}">Cancelar suscripción</a>`,
      }),
    });

    // Sin servicio de correo y fuera de producción (desarrollo) se muestra el código en pantalla.
    // En producción nunca se devuelve: el código solo llega al correo, que prueba que el correo es real.
    res.status(201).json({ ok: true, alreadySubscribed: false, emailSent: sent, couponCode: sent || isProd ? undefined : code });
  }),
);

shopRouter.get(
  '/newsletter/unsubscribe',
  asyncHandler(async (req, res) => {
    const token = String(req.query.token ?? '');
    if (token) await prisma.subscriber.updateMany({ where: { unsubToken: token }, data: { subscribed: false } });
    res.redirect(`${primaryWebUrl}/?baja=1`);
  }),
);
