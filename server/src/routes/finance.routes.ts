import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  requireAuth,
  requireClubLeader,
  requireClubLeaderOrAdvisor,
} from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import * as financeService from '../services/finance.service.js';

const budgetStatusEnum = z.enum([
  'pending_advisor',
  'pending_union',
  'approved',
  'rejected',
]);

const clubIdParamsSchema = z.object({
  clubId: z.string().uuid('Invalid club ID'),
});

const budgetIdParamsSchema = z.object({
  id: z.string().uuid('Invalid budget ID'),
});

const listBudgetsQuerySchema = z.object({
  clubId: z.string().uuid().optional(),
  status: budgetStatusEnum.optional(),
  semester: z.string().trim().optional(),
});

const createBudgetSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5),
  requestedAmount: z.coerce.number().positive('Requested amount must be positive'),
  semester: z.string().trim().min(2).max(30),
  eventId: z.string().uuid().optional(),
});

const reviewBudgetSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  approvedAmount: z.coerce.number().nonnegative().optional(),
  reviewNotes: z.string().trim().max(1000).optional(),
});

const listTxQuerySchema = z.object({
  txType: z.enum(['income', 'expense']).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

const createTxSchema = z.object({
  txType: z.enum(['income', 'expense']),
  amount: z.coerce.number().positive('Amount must be positive'),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().min(3),
  txDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'txDate must be YYYY-MM-DD'),
  budgetRequestId: z.string().uuid().optional(),
  receiptUrl: z.string().trim().optional(),
  reportedToUnion: z.boolean().optional(),
});

const semesterReportSchema = z.object({
  notes: z.string().trim().max(1000).optional(),
});

export const budgetsRouter = Router();
export const clubFinanceRouter = Router({ mergeParams: true });

budgetsRouter.get(
  '/',
  requireAuth,
  validate({ query: listBudgetsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = req.query as z.infer<typeof listBudgetsQuerySchema>;
      const budgets = await financeService.listBudgets(filters, {
        id: req.user!.id,
        role: req.user!.role,
      });
      res.status(200).json({ budgets });
    } catch (err) {
      next(err);
    }
  }
);

budgetsRouter.patch(
  '/:id/review',
  requireAuth,
  validate({ params: budgetIdParamsSchema, body: reviewBudgetSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const budget = await financeService.reviewBudgetRequest(
        req.params.id,
        req.body,
        { id: req.user!.id, role: req.user!.role },
        req.ip
      );
      res.status(200).json({ budget });
    } catch (err) {
      next(err);
    }
  }
);

clubFinanceRouter.post(
  '/budgets',
  requireAuth,
  validate({ params: clubIdParamsSchema, body: createBudgetSchema }),
  requireClubLeader('clubId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const budget = await financeService.createBudgetRequest(
        req.params.clubId,
        req.body,
        req.user!.id,
        req.ip
      );
      res.status(201).json({ budget });
    } catch (err) {
      next(err);
    }
  }
);

clubFinanceRouter.get(
  '/transactions',
  requireAuth,
  validate({ params: clubIdParamsSchema, query: listTxQuerySchema }),
  requireClubLeaderOrAdvisor('clubId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = req.query as z.infer<typeof listTxQuerySchema>;
      const result = await financeService.listClubTransactions(req.params.clubId, filters);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

clubFinanceRouter.post(
  '/transactions',
  requireAuth,
  validate({ params: clubIdParamsSchema, body: createTxSchema }),
  requireClubLeader('clubId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const transaction = await financeService.createClubTransaction(
        req.params.clubId,
        req.body,
        req.user!.id,
        req.ip
      );
      res.status(201).json({ transaction });
    } catch (err) {
      next(err);
    }
  }
);

clubFinanceRouter.patch(
  '/semester-report',
  requireAuth,
  validate({ params: clubIdParamsSchema, body: semesterReportSchema }),
  requireClubLeader('clubId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const club = await financeService.submitSemesterReport(
        req.params.clubId,
        req.body.notes,
        req.user!.id,
        req.ip
      );
      res.status(200).json({ club });
    } catch (err) {
      next(err);
    }
  }
);
