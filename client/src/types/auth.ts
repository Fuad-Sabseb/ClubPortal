export type GlobalRole = 'student' | 'faculty_advisor' | 'student_union_admin';

export type ClubRole =
  | 'member'
  | 'president'
  | 'vice_president'
  | 'secretary'
  | 'treasurer';

export type MembershipStatus = 'pending' | 'active' | 'rejected' | 'inactive';

export interface User {
  id: string;
  studentId: string | null;
  username: string | null;
  fullName: string;
  email: string;
  role: GlobalRole;
  department: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface UserMembershipSummary {
  id: string;
  clubId: string;
  clubName: string;
  clubSlug: string;
  clubLogoUrl: string | null;
  clubRole: ClubRole;
  status: MembershipStatus;
  requestedAt: string;
  joinedAt: string | null;
}

export interface AuthTokensResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface MeResponse {
  user: User;
  memberships: UserMembershipSummary[];
}

export interface ApiErrorPayload {
  error: string;
  details?: Array<{ path?: string; message: string }> | Record<string, unknown>;
}
