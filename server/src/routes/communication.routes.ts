import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  optionalAuth,
  requireAuth,
  requireClubLeader,
} from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import * as commService from '../services/communication.service.js';

const listAnnouncementsQuerySchema = z.object({
  clubId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const createAnnouncementSchema = z.object({
  clubId: z.string().uuid().optional(),
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(5),
  audience: z.enum(['public', 'members_only', 'leaders_only']).default('members_only'),
});

const clubIdParamsSchema = z.object({
  clubId: z.string().uuid('Invalid club ID'),
});

const taskParamsSchema = z.object({
  clubId: z.string().uuid('Invalid club ID'),
  taskId: z.string().uuid('Invalid task ID'),
});

const listTasksQuerySchema = z.object({
  status: z.enum(['todo', 'in_progress', 'completed']).optional(),
});

const createTaskSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional(),
  assignedTo: z.string().uuid().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dueDate must be YYYY-MM-DD').optional(),
});

const updateTaskSchema = z.object({
  status: z.enum(['todo', 'in_progress', 'completed']).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  assignedTo: z.string().uuid().nullable().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export const announcementsRouter = Router();
export const clubTasksRouter = Router({ mergeParams: true });

announcementsRouter.get(
  '/',
  optionalAuth,
  validate({ query: listAnnouncementsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = req.query as unknown as z.infer<typeof listAnnouncementsQuerySchema>;
      const actor = req.user ? { id: req.user.id, role: req.user.role } : undefined;
      const result = await commService.listAnnouncements(q, actor);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

announcementsRouter.post(
  '/',
  requireAuth,
  validate({ body: createAnnouncementSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const announcement = await commService.createAnnouncement(
        req.body,
        { id: req.user!.id, role: req.user!.role },
        req.ip
      );
      res.status(201).json({ announcement });
    } catch (err) {
      next(err);
    }
  }
);

clubTasksRouter.get(
  '/',
  requireAuth,
  validate({ params: clubIdParamsSchema, query: listTasksQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { status } = req.query as z.infer<typeof listTasksQuerySchema>;
      const tasks = await commService.listClubTasks(req.params.clubId, status, {
        id: req.user!.id,
        role: req.user!.role,
      });
      res.status(200).json({ tasks });
    } catch (err) {
      next(err);
    }
  }
);

clubTasksRouter.post(
  '/',
  requireAuth,
  validate({ params: clubIdParamsSchema, body: createTaskSchema }),
  requireClubLeader('clubId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const task = await commService.createClubTask(
        req.params.clubId,
        req.body,
        req.user!.id,
        req.ip
      );
      res.status(201).json({ task });
    } catch (err) {
      next(err);
    }
  }
);

clubTasksRouter.patch(
  '/:taskId',
  requireAuth,
  validate({ params: taskParamsSchema, body: updateTaskSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const task = await commService.updateClubTask(
        req.params.clubId,
        req.params.taskId,
        req.body,
        { id: req.user!.id, role: req.user!.role },
        req.ip
      );
      res.status(200).json({ task });
    } catch (err) {
      next(err);
    }
  }
);
