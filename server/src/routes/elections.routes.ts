import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireClubLeader } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import * as electionsService from '../services/elections.service.js';

const positionEnum = z.enum(['president', 'vice_president', 'secretary', 'treasurer']);

const clubIdParamsSchema = z.object({
  clubId: z.string().uuid('Invalid club ID'),
});

const electionIdParamsSchema = z.object({
  id: z.string().uuid('Invalid election ID'),
});

const candidateParamsSchema = z.object({
  id: z.string().uuid('Invalid election ID'),
  candidateId: z.string().uuid('Invalid candidate ID'),
});

const createElectionSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().optional(),
  nominationStart: z.string().datetime({ offset: true }),
  nominationEnd: z.string().datetime({ offset: true }),
  votingStart: z.string().datetime({ offset: true }),
  votingEnd: z.string().datetime({ offset: true }),
});

const statusSchema = z.object({
  status: z.enum(['nomination', 'voting', 'closed', 'results_published']),
});

const nominateSchema = z.object({
  position: positionEnum,
  manifesto: z.string().trim().min(10, 'Manifesto must be at least 10 characters').max(2000),
});

const validateCandidateSchema = z.object({
  validationStatus: z.enum(['validated', 'rejected']),
});

const voteSchema = z.object({
  position: positionEnum,
  candidateId: z.string().uuid('Invalid candidate ID'),
});

export const electionsRouter = Router();
export const clubElectionsRouter = Router({ mergeParams: true });

clubElectionsRouter.get(
  '/',
  requireAuth,
  validate({ params: clubIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const elections = await electionsService.listClubElections(req.params.clubId, {
        id: req.user!.id,
        role: req.user!.role,
      });
      res.status(200).json({ elections });
    } catch (err) {
      next(err);
    }
  }
);

clubElectionsRouter.post(
  '/',
  requireAuth,
  validate({ params: clubIdParamsSchema, body: createElectionSchema }),
  requireClubLeader('clubId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const election = await electionsService.createElection(
        req.params.clubId,
        req.body,
        req.user!.id,
        req.ip
      );
      res.status(201).json({ election });
    } catch (err) {
      next(err);
    }
  }
);

electionsRouter.get(
  '/:id',
  requireAuth,
  validate({ params: electionIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const detail = await electionsService.getElectionDetail(req.params.id, {
        id: req.user!.id,
        role: req.user!.role,
      });
      res.status(200).json(detail);
    } catch (err) {
      next(err);
    }
  }
);

electionsRouter.patch(
  '/:id/status',
  requireAuth,
  validate({ params: electionIdParamsSchema, body: statusSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const election = await electionsService.updateElectionStatus(
        req.params.id,
        req.body.status,
        { id: req.user!.id, role: req.user!.role },
        req.ip
      );
      res.status(200).json({ election });
    } catch (err) {
      next(err);
    }
  }
);

electionsRouter.post(
  '/:id/nominate',
  requireAuth,
  validate({ params: electionIdParamsSchema, body: nominateSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const candidate = await electionsService.nominateSelf(
        req.params.id,
        req.body,
        req.user!.id,
        req.ip
      );
      res.status(201).json({ candidate });
    } catch (err) {
      next(err);
    }
  }
);

electionsRouter.patch(
  '/:id/candidates/:candidateId/validate',
  requireAuth,
  validate({ params: candidateParamsSchema, body: validateCandidateSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const candidate = await electionsService.validateCandidate(
        req.params.id,
        req.params.candidateId,
        req.body.validationStatus,
        { id: req.user!.id, role: req.user!.role },
        req.ip
      );
      res.status(200).json({ candidate });
    } catch (err) {
      next(err);
    }
  }
);

electionsRouter.post(
  '/:id/vote',
  requireAuth,
  validate({ params: electionIdParamsSchema, body: voteSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const vote = await electionsService.castVote(
        req.params.id,
        req.body,
        req.user!.id,
        req.ip
      );
      res.status(201).json({ vote });
    } catch (err) {
      next(err);
    }
  }
);

electionsRouter.get(
  '/:id/results',
  requireAuth,
  validate({ params: electionIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const results = await electionsService.getElectionResults(req.params.id, {
        id: req.user!.id,
        role: req.user!.role,
      });
      res.status(200).json(results);
    } catch (err) {
      next(err);
    }
  }
);
