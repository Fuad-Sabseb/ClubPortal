import type { ClubRole, MembershipStatus } from './auth';

export interface Category {
  id: number;
  name: string;
  slug: string;
}

export interface ClubAdvisorSummary {
  id: string;
  fullName: string;
  email: string;
  department: string | null;
}

export type ComplianceStatus = 'compliant' | 'pending_review' | 'overdue';

export interface ClubItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  mission: string | null;
  logoUrl: string | null;
  categoryId: number | null;
  categoryName: string | null;
  categorySlug: string | null;
  isUmbrella: boolean;
  isActive: boolean;
  complianceStatus: ComplianceStatus;
  lastSemesterUpdatedAt: string | null;
  memberCount: number;
  advisors: ClubAdvisorSummary[];
  createdAt: string;
  updatedAt: string;
}

export interface ClubsListResponse {
  data: ClubItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
  };
}

export interface ClubMembershipInfo {
  id: string;
  clubRole: ClubRole;
  status: MembershipStatus;
  requestedAt: string;
  joinedAt: string | null;
}

export interface ClubDetailResponse {
  club: ClubItem;
  advisors: ClubAdvisorSummary[];
  memberCount: number;
  myMembership: ClubMembershipInfo | null;
}

export interface UploadResponse {
  url: string;
  filename: string;
  size: number;
  mimeType: string;
}
