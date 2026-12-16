import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import * as notificationsService from '../services/notifications.service.js';

const listQuerySchema = z.object({
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

const notificationIdParamsSchema = z.object({
  id: z.string().uuid('Invalid notification ID'),
});

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get(
  '/',
  validate({ query: listQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { unreadOnly } = req.query as unknown as z.infer<typeof listQuerySchema>;
      const result = await notificationsService.listUserNotifications(req.user!.id, unreadOnly);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

notificationsRouter.patch(
  '/:id/read',
  validate({ params: notificationIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const notification = await notificationsService.markNotificationRead(
        req.params.id,
        req.user!.id
      );
      res.status(200).json({ notification });
    } catch (err) {
      next(err);
    }
  }
);

notificationsRouter.post('/read-all', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await notificationsService.markAllNotificationsRead(req.user!.id);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
