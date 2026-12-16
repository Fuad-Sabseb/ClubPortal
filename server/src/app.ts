import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import { env } from './config/env.js';
import { checkDatabaseHealth } from './config/db.js';
import { apiRateLimiter } from './middleware/rateLimit.middleware.js';
import { auditLogsRouter } from './routes/audit.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { categoriesRouter } from './routes/categories.routes.js';
import { clubsRouter } from './routes/clubs.routes.js';
import { announcementsRouter, clubTasksRouter } from './routes/communication.routes.js';
import { clubElectionsRouter, electionsRouter } from './routes/elections.routes.js';
import { clubEventsRouter, eventsRouter } from './routes/events.routes.js';
import { budgetsRouter, clubFinanceRouter } from './routes/finance.routes.js';
import { clubMembershipsRouter, membershipsRouter } from './routes/memberships.routes.js';
import { notificationsRouter } from './routes/notifications.routes.js';
import { reportsRouter } from './routes/reports.routes.js';
import { uploadsRouter } from './routes/uploads.routes.js';
import { usersRouter } from './routes/users.routes.js';
import { AppError } from './utils/errors.js';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: env.clientUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use('/uploads', express.static(path.resolve(env.uploadDir)));
  app.use('/api', apiRateLimiter);

  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      const dbOk = await checkDatabaseHealth();
      res.status(200).json({
        status: 'ok',
        service: 'jusu-portal-api',
        database: dbOk ? 'connected' : 'disconnected',
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(503).json({
        status: 'degraded',
        service: 'jusu-portal-api',
        database: 'disconnected',
        error: error instanceof Error ? error.message : 'Database connection failed',
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/categories', categoriesRouter);
  app.use('/api/clubs', clubsRouter);
  app.use('/api/clubs/:clubId/memberships', clubMembershipsRouter);
  app.use('/api/clubs/:clubId/events', clubEventsRouter);
  app.use('/api/clubs/:clubId/elections', clubElectionsRouter);
  app.use('/api/clubs/:clubId/tasks', clubTasksRouter);
  app.use('/api/clubs/:clubId', clubFinanceRouter);
  app.use('/api/memberships', membershipsRouter);
  app.use('/api/events', eventsRouter);
  app.use('/api/budgets', budgetsRouter);
  app.use('/api/elections', electionsRouter);
  app.use('/api/announcements', announcementsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/audit-logs', auditLogsRouter);
  app.use('/api/uploads', uploadsRouter);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not Found' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      });
      return;
    }

    console.error('Unhandled error:', err);
    res.status(500).json({
      error: env.nodeEnv === 'production' ? 'Internal Server Error' : err.message,
    });
  });

  return app;
}
