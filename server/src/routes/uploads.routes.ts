import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { BadRequestError } from '../utils/errors.js';

const ALLOWED_FOLDERS = new Set(['logos', 'banners', 'receipts']);
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const rawFolder = typeof req.body?.folder === 'string' ? req.body.folder : 'logos';
    const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : 'logos';
    const targetDir = path.resolve(env.uploadDir, folder);
    fs.mkdirSync(targetDir, { recursive: true });
    cb(null, targetDir);
  },
  filename: (_req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] ?? path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: env.maxFileSizeMb * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new BadRequestError('Unsupported file type. Allowed: jpg, png, webp, pdf'));
      return;
    }
    cb(null, true);
  },
});

export const uploadsRouter = Router();

uploadsRouter.post(
  '/',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          next(new BadRequestError(`File exceeds maximum size of ${env.maxFileSizeMb} MB`));
          return;
        }
        next(err);
        return;
      }

      if (!req.file) {
        next(new BadRequestError('File is required'));
        return;
      }

      const rawFolder = typeof req.body?.folder === 'string' ? req.body.folder : 'logos';
      if (!ALLOWED_FOLDERS.has(rawFolder)) {
        fs.unlink(req.file.path, () => undefined);
        next(new BadRequestError('Invalid folder. Must be logos, banners, or receipts'));
        return;
      }

      res.status(201).json({
        url: `/uploads/${rawFolder}/${req.file.filename}`,
        filename: req.file.filename,
        size: req.file.size,
        mimeType: req.file.mimetype,
      });
    });
  }
);
