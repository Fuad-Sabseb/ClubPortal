import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import * as usersService from '../services/users.service.js';

const roleEnum = z.enum(['student', 'faculty_advisor', 'student_union_admin']);

const listUsersQuerySchema = z.object({
  role: roleEnum.optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const userIdParamsSchema = z.object({
  id: z.string().uuid('Invalid user ID'),
});

const updateUserRoleSchema = z.object({
  role: roleEnum,
  isActive: z.boolean().optional(),
});

export const usersRouter = Router();

usersRouter.use(requireAuth, requireRole('student_union_admin'));

usersRouter.get(
  '/',
  validate({ query: listUsersQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { role, search, page, limit } = req.query as unknown as z.infer<
        typeof listUsersQuerySchema
      >;
      const result = await usersService.listUsers({ role, search, page, limit });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

usersRouter.patch(
  '/:id/role',
  validate({ params: userIdParamsSchema, body: updateUserRoleSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await usersService.updateUserRole(
        req.params.id,
        req.body,
        req.user!.id,
        req.ip
      );
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  }
);
