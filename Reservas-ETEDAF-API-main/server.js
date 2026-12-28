require('dotenv').config();
const Sentry = require('./instrument');

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const compression = require('compression');
const pinoHttp = require('pino-http');

const authRoutes = require('./routes/authRoutes');
const classReservationsRoutes = require('./routes/class_reservationsRoutes');
const equipmentReservationsRoutes = require('./routes/equipmentReservationsRoutes');
const equipmentsRoutes = require('./routes/equipmentsRoutes');
const salasRoutes = require('./routes/salasRoutes');
const userRoutes = require('./routes/userRoutes');
const db = require('./config/dbTurso');
const {
  getAllowedOrigins,
  getAndroidAppPolicy,
  port,
  validateStartupConfig,
} = require('./config/appConfig');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const logger = require('./utils/logger');

const app = express();
const allowedOrigins = getAllowedOrigins();

app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  })
);

app.use(compression());
app.use(pinoHttp({ logger }));
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error('Não permitido por CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Session-Retry', 'sentry-trace', 'baggage'],
  })
);

app.use('/api/auth', authRoutes);
app.use('/api/class_reservations', classReservationsRoutes);
app.use('/api/equipments', equipmentsRoutes);
app.use('/api/equipment_reservations', equipmentReservationsRoutes);
app.use('/api/salas', salasRoutes);
app.use('/api/users', userRoutes);

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.get('/health/ready', async (req, res) => {
  try {
    await db.execute('SELECT 1 AS ok');
    return res.status(200).json({ status: 'ready', database: 'ok' });
  } catch {
    return res.status(503).json({ status: 'degraded', database: 'unavailable' });
  }
});

app.get('/api/app/bootstrap', (req, res) => {
  const platform = String(req.query.platform || 'web').toLowerCase();
  const version = typeof req.query.version === 'string' ? req.query.version.trim() : '';

  if (platform === 'android') {
    return res.status(200).json(getAndroidAppPolicy(version));
  }

  return res.status(200).json({
    platform,
    currentVersion: version || null,
    minimumSupportedVersion: null,
    latestVersion: null,
    updateRequired: false,
    updateAvailable: false,
    storeUrl: null,
    message: null,
  });
});

app.use(notFoundHandler);
Sentry.setupExpressErrorHandler(app);
app.use(errorHandler);

if (require.main === module) {
  validateStartupConfig();
  app.listen(port, () => {
    logger.info({ port }, 'Servidor rodando');
  });
}

module.exports = app;
