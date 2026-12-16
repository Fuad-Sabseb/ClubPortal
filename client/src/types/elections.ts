export type ElectionStatus =
  | 'draft'
  | 'nomination'
  | 'voting'
  | 'closed'
  | 'results_published';

export type ElectionPosition =
  | 'president'
  | 'vice_president'
  | 'secretary'
  | 'treasurer';

export type CandidateValidationStatus = 'pending' | 'validated' | 'rejected';

export interface ElectionItem {
  id: string;
  clubId: string;
  clubName: string | null;
  createdBy: string;
  title: string;
  description: string | null;
  nominationStart: string;
  nominationEnd: string;
  votingStart: string;
  votingEnd: string;
  status: ElectionStatus;
  createdAt: string;
}

export interface CandidateItem {
  id: string;
  electionId: string;
  userId: string;
  fullName: string | null;
  studentId: string | null;
  position: ElectionPosition;
  manifesto: string | null;
  validationStatus: CandidateValidationStatus;
  validatedBy: string | null;
  createdAt: string;
}

export interface ElectionDetailResponse {
  election: ElectionItem;
  candidates: CandidateItem[];
  hasVotedPositions: ElectionPosition[];
}

export interface ElectionResultEntry {
  candidateId: string;
  userId: string;
  fullName: string;
  voteCount: number;
}

export interface ElectionResultsResponse {
  resultsByPosition: Partial<Record<ElectionPosition, ElectionResultEntry[]>>;
}
