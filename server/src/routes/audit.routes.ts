import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { query } from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const auditQuerySchema = z.object({
  actorId: z.string().uuid().optional(),
  entityType: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const auditLogsRouter = Router();

auditLogsRouter.use(requireAuth, requireRole('student_union_admin'));

auditLogsRouter.get(
  '/',
  validate({ query: auditQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { actorId, entityType, page, limit } = req.query as unknown as z.infer<
        typeof auditQuerySchema
      >;
      const conditions: string[] = [];
      const values: unknown[] = [];

      if (actorId) {
        values.push(actorId);
        conditions.push(`al.actor_id = $${values.length}`);
      }
      if (entityType) {
        values.push(entityType);
        conditions.push(`al.entity_type = $${values.length}`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const offset = (page - 1) * limit;

      const countRes = await query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM audit_logs al ${whereClause}`,
        values
      );
      const total = Number.parseInt(countRes.rows[0]?.count ?? '0', 10);

      const dataValues = [...values, limit, offset];
      const { rows } = await query<{
        id: number;
        actor_id: string | null;
        actor_name: string | null;
        actor_email: string | null;
        action: string;
        entity_type: string;
        entity_id: string | null;
        metadata: unknown;
        ip_address: string | null;
        created_at: string;
      }>(
        `SELECT al.id, al.actor_id, u.full_name AS actor_name, u.email AS actor_email,
                al.action, al.entity_type, al.entity_id, al.metadata, al.ip_address, al.created_at
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.actor_id
         ${whereClause}
         ORDER BY al.created_at DESC
         LIMIT $${dataValues.length - 1} OFFSET $${dataValues.length}`,
        dataValues
      );

      res.status(200).json({
        data: rows.map((r) => ({
          id: r.id,
          actorId: r.actor_id,
          actorName: r.actor_name,
          actorEmail: r.actor_email,
          action: r.action,
          entityType: r.entity_type,
          entityId: r.entity_id,
          metadata: r.metadata,
          ipAddress: r.ip_address,
          createdAt: r.created_at,
        })),
        pagination: { page, limit, total },
      });
    } catch (err) {
      next(err);
    }
  }
);
