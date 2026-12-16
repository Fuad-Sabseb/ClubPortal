export interface OverviewReportResponse {
  kpis: {
    totalClubs: number;
    activeMemberships: number;
    approvedEvents: number;
    totalIncome: number;
    totalExpense: number;
  };
  membershipTrends: Array<{
    month: string;
    newMembers: number;
  }>;
  eventParticipation: Array<{
    clubName: string;
    eventCount: number;
    rsvpCount: number;
    attendedCount: number;
  }>;
  financialSummary: Array<{
    clubName: string;
    approvedBudget: number;
    income: number;
    expense: number;
  }>;
  clubCompliance: Array<{
    clubId: string;
    clubName: string;
    complianceStatus: 'compliant' | 'pending_review' | 'overdue';
    memberCount: number;
    lastSemesterUpdatedAt: string | null;
  }>;
}

export interface AuditLogItem {
  id: number;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface AuditLogsResponse {
  data: AuditLogItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
  };
}
