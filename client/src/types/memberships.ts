import type { ClubRole, MembershipStatus } from './auth';

export interface MyMembershipItem {
  id: string;
  userId: string;
  clubId: string;
  clubName: string;
  clubSlug: string;
  clubLogoUrl: string | null;
  categoryName: string | null;
  clubRole: ClubRole;
  status: MembershipStatus;
  motivation: string | null;
  requestedAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
  joinedAt: string | null;
  deactivatedAt: string | null;
}

export interface MyMembershipsResponse {
  memberships: MyMembershipItem[];
  activeCount: number;
  maxAllowed: number;
}

export interface ClubMembershipRecord {
  id: string;
  userId: string;
  clubId: string;
  clubRole: ClubRole;
  status: MembershipStatus;
  motivation: string | null;
  requestedAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  joinedAt: string | null;
  deactivatedAt: string | null;
  user: {
    id: string;
    fullName: string;
    email: string;
    studentId: string | null;
    department: string | null;
  };
}

export interface ClubMembershipsResponse {
  memberships: ClubMembershipRecord[];
}
