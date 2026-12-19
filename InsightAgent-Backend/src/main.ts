import compression from 'compression';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });

  // Enable graceful shutdown hooks to ensure Node receives and handles SIGTERM from Railway properly
  app.enableShutdownHooks();

  // Trust proxy for correct rate limiting IP detection behind reverse proxies (like Railway)
  app.set('trust proxy', 1);

  // Security: Helmet for HTTP headers
  app.use(helmet());

  // Security: General rate limiting (300 requests per 15 minutes per IP)
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 300,
      message: {
        statusCode: 429,
        message: 'Too many requests, please try again later.',
      },
      standardHeaders: true,
      legacyHeaders: false,
      // Skip rate limiting for health probes and Polar webhooks
      skip: (req) =>
        req.path === '/api/health' ||
        req.originalUrl === '/api/health' ||
        req.path === '/api/polar/webhook' ||
        req.originalUrl === '/api/polar/webhook',
    }),
  );

  // Security: Stricter rate limit for AI query execution (30 requests per 15 minutes per IP)
  app.use(
    '/api/agent/query',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 30,
      message: {
        statusCode: 429,
        message:
          'Too many AI queries in a short period. Please wait a few minutes and try again.',
      },
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  // Performance: Compression
  app.use(compression());

  // Security: CORS with environment-based origins and preview URL regex patterns
  const allowedOrigins =
    process.env.ALLOWED_ORIGINS?.split(',')
      .map((o) => o.trim())
      .filter(Boolean) || [];

  const defaultPreviewPattern =
    '^https://insight-agent-front.*-hazem-solimans-projects-3629e232\\.vercel\\.app$';
  const rawPatterns = process.env.ALLOWED_ORIGIN_PATTERNS?.split(',')
    .map((p) => p.trim())
    .filter(Boolean) || [defaultPreviewPattern];

  const allowedOriginRegexes: RegExp[] = [];
  for (const pattern of rawPatterns) {
    try {
      allowedOriginRegexes.push(new RegExp(pattern));
    } catch {
      logger.warn(`Ignoring invalid ALLOWED_ORIGIN_PATTERNS regex: ${pattern}`);
    }
  }

  const isProduction = process.env.NODE_ENV === 'production';

  app.enableCors({
    origin: (
      origin: string,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Allow requests with no origin (mobile apps, curl, server-to-server, health check probes)
      if (!origin) {
        callback(null, true);
        return;
      }
      // Allow all origins if ALLOWED_ORIGINS contains '*'
      if (allowedOrigins.includes('*')) {
        callback(null, true);
        return;
      }
      // Check exact allowed origins
      if (allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      // Check preview deployment regex patterns
      if (allowedOriginRegexes.some((regex) => regex.test(origin))) {
        callback(null, true);
        return;
      }
      // In development, allow localhost
      if (!isProduction && origin.includes('localhost')) {
        callback(null, true);
        return;
      }
      callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });

  // Global validation pipe with security settings
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      disableErrorMessages: isProduction, // Hide detailed errors in production
    }),
  );

  // API prefix (exclude root path to handle e2e tests and custom/default Railway health check probes)
  app.setGlobalPrefix('api', {
    exclude: ['/'],
  });

  const port = parseInt(process.env.PORT || '3001', 10);
  await app.listen(port, '0.0.0.0');

  logger.log(`🚀 InsightAgent API running on http://localhost:${port}/api`);
  logger.log(`🔒 Environment: ${isProduction ? 'PRODUCTION' : 'DEVELOPMENT'}`);
  logger.log(
    `🌐 Allowed Origins: ${allowedOrigins.join(', ') || 'localhost (dev mode)'}`,
  );
}
void bootstrap();
