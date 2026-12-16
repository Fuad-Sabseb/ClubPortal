import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import * as reportsService from '../services/reports.service.js';

const overviewQuerySchema = z.object({
  semester: z.string().trim().optional(),
});

const clubIdParamsSchema = z.object({
  clubId: z.string().uuid('Invalid club ID'),
});

const exportQuerySchema = z.object({
  clubId: z.string().uuid().optional(),
  type: z.enum(['summary', 'members', 'events', 'finance']).default('summary'),
});

export const reportsRouter = Router();

reportsRouter.use(requireAuth);

reportsRouter.get(
  '/overview',
  requireRole('student_union_admin', 'faculty_advisor'),
  validate({ query: overviewQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { semester } = req.query as z.infer<typeof overviewQuerySchema>;
      const report = await reportsService.getOverviewReport(
        { id: req.user!.id, role: req.user!.role },
        semester
      );
      res.status(200).json(report);
    } catch (err) {
      next(err);
    }
  }
);

reportsRouter.get(
  '/clubs/:clubId',
  validate({ params: clubIdParamsSchema, query: overviewQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { semester } = req.query as z.infer<typeof overviewQuerySchema>;
      const report = await reportsService.getClubReport(
        req.params.clubId,
        { id: req.user!.id, role: req.user!.role },
        semester
      );
      res.status(200).json(report);
    } catch (err) {
      next(err);
    }
  }
);

reportsRouter.get(
  '/export/pdf',
  validate({ query: exportQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { clubId, type } = req.query as unknown as z.infer<typeof exportQuerySchema>;
      const buffer = await reportsService.generatePdfExport(
        { id: req.user!.id, role: req.user!.role },
        type,
        clubId
      );
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="jusu-${type}-report.pdf"`);
      res.status(200).send(buffer);
    } catch (err) {
      next(err);
    }
  }
);

reportsRouter.get(
  '/export/excel',
  validate({ query: exportQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { clubId, type } = req.query as unknown as z.infer<typeof exportQuerySchema>;
      const buffer = await reportsService.generateExcelExport(
        { id: req.user!.id, role: req.user!.role },
        type,
        clubId
      );
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="jusu-${type}-report.xlsx"`);
      res.status(200).send(buffer);
    } catch (err) {
      next(err);
    }
  }
);
