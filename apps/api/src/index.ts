import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import { ensureBaseData } from './bootstrap';
import { prisma } from './db';
import { loadDemoCatalog } from './demo/loadCatalog';
import { env, isProd, webOrigins } from './env';
import { errorHandler, notFound } from './http';
import { cancelOrder } from './lib/orderService';
import { loadUser } from './middleware/auth';
import { adminCatalogRouter } from './routes/admin/catalog';
import { adminMarketingRouter } from './routes/admin/marketing';
import { adminOpsRouter } from './routes/admin/ops';
import { adminSalesRouter } from './routes/admin/sales';
import { adminFinanceRouter } from './routes/admin/finance';
import { adminExtrasRouter } from './routes/admin/extras';
import { authRouter } from './routes/auth';
import { extrasRouter } from './routes/extras';
import { catalogRouter } from './routes/catalog';
import { paymentsRouter } from './routes/payments';
import { adminWhatsappRouter } from './routes/admin/whatsapp';
import { whatsappRouter } from './routes/whatsapp';
import { shopRouter } from './routes/shop';

const app = express();

// Render/Vercel van detrás de proxies: necesario para IP real y cookies seguras
app.set('trust proxy', env.TRUST_PROXY);
app.disable('x-powered-by');

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: (origin, cb) => cb(null, !origin || webOrigins.includes(origin) || !isProd),
    credentials: true,
  }),
);
app.use(morgan(isProd ? 'combined' : 'dev'));
// Va antes del lector de JSON: la firma de Meta se calcula sobre el cuerpo sin procesar
app.use('/api/whatsapp', whatsappRouter);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.use(rateLimit({ windowMs: 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false }));
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

app.get('/health', async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ ok: true });
});

// Los webhooks de pago no usan sesión
app.use('/api/payments', paymentsRouter);

app.use(loadUser);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth', authRouter);
app.use('/api', catalogRouter);
app.use('/api', extrasRouter);
app.use('/api', shopRouter);
app.use(
  '/api/admin',
  adminSalesRouter,
  adminCatalogRouter,
  adminMarketingRouter,
  adminOpsRouter,
  adminExtrasRouter,
  adminFinanceRouter,
  adminWhatsappRouter,
);

app.use(notFound);
app.use(errorHandler);

// Libera el stock de pedidos con pago en línea que nunca se completaron (2 horas)
async function expireStalePayments() {
  try {
    const cutoff = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const stale = await prisma.order.findMany({
      where: { status: 'PENDING', paymentMethod: { in: ['WOMPI', 'ADDI'] }, paymentStatus: { not: 'APPROVED' }, createdAt: { lt: cutoff } },
      select: { id: true },
      take: 50,
    });
    for (const o of stale) await cancelOrder(o.id, 'Pago no completado a tiempo');
    if (stale.length) console.log(`Pedidos expirados: ${stale.length}`);
  } catch (e) {
    console.error('expireStalePayments', e);
  }
}

const server = app.listen(env.PORT, () => {
  console.log(`THE STRIP API escuchando en :${env.PORT} (${env.NODE_ENV})`);
  setInterval(expireStalePayments, 10 * 60 * 1000).unref();
  ensureBaseData()
    .then(() => loadDemoCatalog())
    .catch((e) => console.error('Carga de datos iniciales falló', e));
});

const shutdown = () => {
  server.close(() => prisma.$disconnect().finally(() => process.exit(0)));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
