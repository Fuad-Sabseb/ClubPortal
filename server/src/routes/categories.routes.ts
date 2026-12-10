import { Router, type NextFunction, type Request, type Response } from 'express';
import { query } from '../config/db.js';

export const categoriesRouter = Router();

categoriesRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query<{ id: number; name: string; slug: string }>(
      `SELECT id, name, slug FROM categories ORDER BY name ASC`
    );
    res.status(200).json({ categories: rows });
  } catch (err) {
    next(err);
  }
});
