import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  optionalAuth,
  requireAuth,
  requireClubLeader,
} from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import * as eventsService from '../services/events.service.js';

const statusEnum = z.enum([
  'draft',
  'pending_advisor',
  'pending_union',
  'approved',
  'rejected',
  'cancelled',
]);

const listEventsQuerySchema = z.object({
  clubId: z.string().uuid().optional(),
  status: statusEnum.optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  isMajor: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const clubIdParamsSchema = z.object({
  clubId: z.string().uuid('Invalid club ID'),
});

const eventIdParamsSchema = z.object({
  id: z.string().uuid('Invalid event ID'),
});

const attendanceParamsSchema = z.object({
  id: z.string().uuid('Invalid event ID'),
  userId: z.string().uuid('Invalid user ID'),
});

const createEventSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10),
  location: z.string().trim().min(2).max(160),
  startTime: z.string().datetime({ offset: true }),
  endTime: z.string().datetime({ offset: true }),
  isMajor: z.boolean().default(false),
  capacity: z.coerce.number().int().positive().nullable().optional(),
  bannerUrl: z.string().trim().optional(),
  submit: z.boolean().optional(),
});

const updateEventSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(10).optional(),
  location: z.string().trim().min(2).max(160).optional(),
  startTime: z.string().datetime({ offset: true }).optional(),
  endTime: z.string().datetime({ offset: true }).optional(),
  isMajor: z.boolean().optional(),
  capacity: z.coerce.number().int().positive().nullable().optional(),
  bannerUrl: z.string().trim().nullable().optional(),
});

const reviewEventSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reviewNotes: z.string().trim().max(1000).optional(),
});

const rsvpSchema = z.object({
  rsvpStatus: z.enum(['registered', 'cancelled']),
});

const attendanceSchema = z.object({
  attended: z.boolean(),
});

export const eventsRouter = Router();
export const clubEventsRouter = Router({ mergeParams: true });

eventsRouter.get(
  '/',
  optionalAuth,
  validate({ query: listEventsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const queryParams = req.query as unknown as z.infer<typeof listEventsQuerySchema>;
      const actor = req.user ? { id: req.user.id, role: req.user.role } : undefined;
      const result = await eventsService.listEvents(queryParams, actor);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.get(
  '/:id',
  optionalAuth,
  validate({ params: eventIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = req.user ? { id: req.user.id, role: req.user.role } : undefined;
      const result = await eventsService.getEventDetail(req.params.id, actor);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

clubEventsRouter.post(
  '/',
  requireAuth,
  validate({ params: clubIdParamsSchema, body: createEventSchema }),
  requireClubLeader('clubId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = await eventsService.createEvent(
        req.params.clubId,
        req.body,
        req.user!.id,
        req.ip
      );
      res.status(201).json({ event });
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.patch(
  '/:id',
  requireAuth,
  validate({ params: eventIdParamsSchema, body: updateEventSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = await eventsService.updateEvent(
        req.params.id,
        req.body,
        { id: req.user!.id, role: req.user!.role },
        req.ip
      );
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.post(
  '/:id/submit',
  requireAuth,
  validate({ params: eventIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = await eventsService.submitEvent(
        req.params.id,
        { id: req.user!.id, role: req.user!.role },
        req.ip
      );
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.patch(
  '/:id/review',
  requireAuth,
  validate({ params: eventIdParamsSchema, body: reviewEventSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = await eventsService.reviewEvent(
        req.params.id,
        req.body,
        { id: req.user!.id, role: req.user!.role },
        req.ip
      );
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.post(
  '/:id/rsvp',
  requireAuth,
  validate({ params: eventIdParamsSchema, body: rsvpSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const registration = await eventsService.rsvpEvent(
        req.params.id,
        req.user!.id,
        req.body.rsvpStatus
      );
      res.status(200).json({ registration });
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.get(
  '/:id/attendance',
  requireAuth,
  validate({ params: eventIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const registrations = await eventsService.getEventAttendance(req.params.id, {
        id: req.user!.id,
        role: req.user!.role,
      });
      res.status(200).json({ registrations });
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.patch(
  '/:id/attendance/:userId',
  requireAuth,
  validate({ params: attendanceParamsSchema, body: attendanceSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const registration = await eventsService.markEventAttendance(
        req.params.id,
        req.params.userId,
        req.body.attended,
        { id: req.user!.id, role: req.user!.role }
      );
      res.status(200).json({ registration });
    } catch (err) {
      next(err);
    }
  }
);
