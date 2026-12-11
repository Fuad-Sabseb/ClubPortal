import { query, withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import type { GlobalRole } from '../middleware/auth.middleware.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';

export type BudgetStatus = 'pending_advisor' | 'pending_union' | 'approved' | 'rejected';
export type TxType = 'income' | 'expense';

interface BudgetRow {
  id: string;
  club_id: string;
  club_name?: string;
  submitted_by: string;
  submitted_by_name?: string;
  event_id: string | null;
  title: string;
  description: string;
  requested_amount: string | number;
  approved_amount: string | number | null;
  semester: string;
  status: BudgetStatus;
  advisor_reviewed_by: string | null;
  advisor_reviewed_at: string | null;
  union_reviewed_by: string | null;
  union_reviewed_at: string | null;
  review_notes: string | null;
  created_at: string;
  updated_at: string;
}

interface TransactionRow {
  id: string;
  club_id: string;
  budget_request_id: string | null;
  recorded_by: string;
  recorded_by_name?: string;
  tx_type: TxType;
  amount: string | number;
  category: string;
  description: string;
  receipt_url: string | null;
  tx_date: string;
  reported_to_union: boolean;
  created_at: string;
}

function mapBudget(row: BudgetRow) {
  return {
    id: row.id,
    clubId: row.club_id,
    clubName: row.club_name ?? null,
    submittedBy: row.submitted_by,
    submittedByName: row.submitted_by_name ?? null,
    eventId: row.event_id,
    title: row.title,
    description: row.description,
    requestedAmount: Number(row.requested_amount),
    approvedAmount: row.approved_amount !== null ? Number(row.approved_amount) : null,
    semester: row.semester,
    status: row.status,
    advisorReviewedBy: row.advisor_reviewed_by,
    advisorReviewedAt: row.advisor_reviewed_at,
    unionReviewedBy: row.union_reviewed_by,
    unionReviewedAt: row.union_reviewed_at,
    reviewNotes: row.review_notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTransaction(row: TransactionRow) {
  return {
    id: row.id,
    clubId: row.club_id,
    budgetRequestId: row.budget_request_id,
    recordedBy: row.recorded_by,
    recordedByName: row.recorded_by_name ?? null,
    txType: row.tx_type,
    amount: Number(row.amount),
    category: row.category,
    description: row.description,
    receiptUrl: row.receipt_url,
    txDate: row.tx_date,
    reportedToUnion: row.reported_to_union,
    createdAt: row.created_at,
  };
}

async function isAssignedAdvisor(userId: string, clubId: string) {
  const { rows } = await query<{ id: string }>(
    `SELECT id FROM club_advisors WHERE club_id = $1 AND advisor_user_id = $2 LIMIT 1`,
    [clubId, userId]
  );
  return rows.length > 0;
}

export async function listBudgets(
  filters: { clubId?: string; status?: BudgetStatus; semester?: string },
  actor: { id: string; role: GlobalRole }
) {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (filters.clubId) {
    values.push(filters.clubId);
    conditions.push(`b.club_id = $${values.length}`);
  }
  if (filters.status) {
    values.push(filters.status);
    conditions.push(`b.status = $${values.length}`);
  }
  if (filters.semester) {
    values.push(filters.semester.trim());
    conditions.push(`b.semester = $${values.length}`);
  }

  if (actor.role === 'faculty_advisor') {
    values.push(actor.id);
    conditions.push(
      `EXISTS (SELECT 1 FROM club_advisors ca WHERE ca.club_id = b.club_id AND ca.advisor_user_id = $${values.length})`
    );
  } else if (actor.role === 'student') {
    values.push(actor.id);
    conditions.push(
      `EXISTS (
        SELECT 1 FROM memberships m
        WHERE m.club_id = b.club_id
          AND m.user_id = $${values.length}
          AND m.status = 'active'
          AND m.club_role IN ('president', 'vice_president', 'secretary', 'treasurer')
      )`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query<BudgetRow>(
    `SELECT b.*, c.name AS club_name, u.full_name AS submitted_by_name
     FROM budget_requests b
     JOIN clubs c ON c.id = b.club_id
     JOIN users u ON u.id = b.submitted_by
     ${whereClause}
     ORDER BY b.created_at DESC`,
    values
  );

  return rows.map(mapBudget);
}

export async function createBudgetRequest(
  clubId: string,
  input: {
    title: string;
    description: string;
    requestedAmount: number;
    semester: string;
    eventId?: string;
  },
  actorId: string,
  ipAddress?: string
) {
  const clubCheck = await query<{ id: string }>(`SELECT id FROM clubs WHERE id = $1`, [clubId]);
  if (clubCheck.rows.length === 0) {
    throw new NotFoundError('Club not found');
  }

  if (input.eventId) {
    const evCheck = await query<{ id: string }>(
      `SELECT id FROM events WHERE id = $1 AND club_id = $2`,
      [input.eventId, clubId]
    );
    if (evCheck.rows.length === 0) {
      throw new BadRequestError('Referenced event does not belong to this club');
    }
  }

  const { rows } = await query<BudgetRow>(
    `INSERT INTO budget_requests (
       club_id, submitted_by, event_id, title, description, requested_amount, semester, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending_advisor')
     RETURNING *`,
    [
      clubId,
      actorId,
      input.eventId ?? null,
      input.title.trim(),
      input.description.trim(),
      input.requestedAmount,
      input.semester.trim(),
    ]
  );

  await recordAuditLog({
    actorId,
    action: 'BUDGET_SUBMITTED',
    entityType: 'budget_request',
    entityId: rows[0].id,
    metadata: { clubId, requestedAmount: input.requestedAmount, semester: input.semester },
    ipAddress,
  });

  return mapBudget(rows[0]);
}

export async function reviewBudgetRequest(
  budgetId: string,
  input: { decision: 'approve' | 'reject'; approvedAmount?: number; reviewNotes?: string },
  actor: { id: string; role: GlobalRole },
  ipAddress?: string
) {
  const existingRes = await query<BudgetRow>(
    `SELECT * FROM budget_requests WHERE id = $1`,
    [budgetId]
  );
  const existing = existingRes.rows[0];
  if (!existing) {
    throw new NotFoundError('Budget request not found');
  }

  const requestedAmount = Number(existing.requested_amount);
  const isMajorBudget = requestedAmount >= env.majorBudgetThresholdEtb;
  let nextStatus: BudgetStatus;
  let updateSql: string;
  let params: unknown[];

  if (existing.status === 'pending_advisor') {
    const isAdmin = actor.role === 'student_union_admin';
    const advisor =
      actor.role === 'faculty_advisor' && (await isAssignedAdvisor(actor.id, existing.club_id));
    if (!isAdmin && !advisor) {
      throw new ForbiddenError('Assigned Faculty Advisor or Student Union Admin required');
    }

    if (input.decision === 'reject') {
      nextStatus = 'rejected';
      updateSql = `UPDATE budget_requests
                   SET status = $1,
                       advisor_reviewed_by = $2,
                       advisor_reviewed_at = NOW(),
                       review_notes = $3,
                       updated_at = NOW()
                   WHERE id = $4
                   RETURNING *`;
      params = [nextStatus, actor.id, input.reviewNotes?.trim() ?? null, budgetId];
    } else {
      nextStatus = isMajorBudget ? 'pending_union' : 'approved';
      const approvedAmt = input.approvedAmount ?? requestedAmount;
      updateSql = `UPDATE budget_requests
                   SET status = $1,
                       approved_amount = $2,
                       advisor_reviewed_by = $3,
                       advisor_reviewed_at = NOW(),
                       review_notes = $4,
                       updated_at = NOW()
                   WHERE id = $5
                   RETURNING *`;
      params = [nextStatus, approvedAmt, actor.id, input.reviewNotes?.trim() ?? null, budgetId];
    }
  } else if (existing.status === 'pending_union') {
    if (actor.role !== 'student_union_admin') {
      throw new ForbiddenError(
        `Student Union Admin approval is required for budgets >= ${env.majorBudgetThresholdEtb} ETB (BR-5)`
      );
    }

    if (input.decision === 'reject') {
      nextStatus = 'rejected';
      updateSql = `UPDATE budget_requests
                   SET status = $1,
                       union_reviewed_by = $2,
                       union_reviewed_at = NOW(),
                       review_notes = $3,
                       updated_at = NOW()
                   WHERE id = $4
                   RETURNING *`;
      params = [nextStatus, actor.id, input.reviewNotes?.trim() ?? null, budgetId];
    } else {
      nextStatus = 'approved';
      const approvedAmt =
        input.approvedAmount ??
        (existing.approved_amount !== null ? Number(existing.approved_amount) : requestedAmount);
      updateSql = `UPDATE budget_requests
                   SET status = $1,
                       approved_amount = $2,
                       union_reviewed_by = $3,
                       union_reviewed_at = NOW(),
                       review_notes = $4,
                       updated_at = NOW()
                   WHERE id = $5
                   RETURNING *`;
      params = [nextStatus, approvedAmt, actor.id, input.reviewNotes?.trim() ?? null, budgetId];
    }
  } else {
    throw new BadRequestError(`Budget request with status '${existing.status}' is not awaiting review`);
  }

  const { rows } = await query<BudgetRow>(updateSql, params);

  await recordAuditLog({
    actorId: actor.id,
    action: 'BUDGET_REVIEWED',
    entityType: 'budget_request',
    entityId: budgetId,
    metadata: { decision: input.decision, nextStatus, approvedAmount: rows[0].approved_amount },
    ipAddress,
  });

  return mapBudget(rows[0]);
}

export async function listClubTransactions(
  clubId: string,
  filters: { txType?: TxType; from?: string; to?: string }
) {
  const clubCheck = await query<{ id: string }>(`SELECT id FROM clubs WHERE id = $1`, [clubId]);
  if (clubCheck.rows.length === 0) {
    throw new NotFoundError('Club not found');
  }

  const conditions = [`ft.club_id = $1`];
  const values: unknown[] = [clubId];

  if (filters.txType) {
    values.push(filters.txType);
    conditions.push(`ft.tx_type = $${values.length}`);
  }
  if (filters.from) {
    values.push(filters.from);
    conditions.push(`ft.tx_date >= $${values.length}`);
  }
  if (filters.to) {
    values.push(filters.to);
    conditions.push(`ft.tx_date <= $${values.length}`);
  }

  const { rows } = await query<TransactionRow>(
    `SELECT ft.*, u.full_name AS recorded_by_name
     FROM financial_transactions ft
     JOIN users u ON u.id = ft.recorded_by
     WHERE ${conditions.join(' AND ')}
     ORDER BY ft.tx_date DESC, ft.created_at DESC`,
    values
  );

  const summaryRes = await query<{ total_income: string | number; total_expense: string | number }>(
    `SELECT
       COALESCE(SUM(amount) FILTER (WHERE tx_type = 'income'), 0)::numeric(12,2) AS total_income,
       COALESCE(SUM(amount) FILTER (WHERE tx_type = 'expense'), 0)::numeric(12,2) AS total_expense
     FROM financial_transactions
     WHERE club_id = $1`,
    [clubId]
  );

  const totalIncome = Number(summaryRes.rows[0]?.total_income ?? 0);
  const totalExpense = Number(summaryRes.rows[0]?.total_expense ?? 0);

  return {
    transactions: rows.map(mapTransaction),
    summary: {
      totalIncome,
      totalExpense,
      balance: Number((totalIncome - totalExpense).toFixed(2)),
    },
  };
}

export async function createClubTransaction(
  clubId: string,
  input: {
    txType: TxType;
    amount: number;
    category: string;
    description: string;
    txDate: string;
    budgetRequestId?: string;
    receiptUrl?: string;
    reportedToUnion?: boolean;
  },
  actorId: string,
  ipAddress?: string
) {
  const clubCheck = await query<{ id: string }>(`SELECT id FROM clubs WHERE id = $1`, [clubId]);
  if (clubCheck.rows.length === 0) {
    throw new NotFoundError('Club not found');
  }

  if (input.budgetRequestId) {
    const bRes = await query<{ id: string }>(
      `SELECT id FROM budget_requests WHERE id = $1 AND club_id = $2`,
      [input.budgetRequestId, clubId]
    );
    if (bRes.rows.length === 0) {
      throw new BadRequestError('Referenced budget request does not belong to this club');
    }
  }

  const { rows } = await query<TransactionRow>(
    `INSERT INTO financial_transactions (
       club_id, budget_request_id, recorded_by, tx_type, amount, category,
       description, receipt_url, tx_date, reported_to_union
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      clubId,
      input.budgetRequestId ?? null,
      actorId,
      input.txType,
      input.amount,
      input.category.trim(),
      input.description.trim(),
      input.receiptUrl?.trim() ?? null,
      input.txDate,
      Boolean(input.reportedToUnion),
    ]
  );

  await recordAuditLog({
    actorId,
    action: 'TRANSACTION_RECORDED',
    entityType: 'financial_transaction',
    entityId: rows[0].id,
    metadata: { clubId, txType: input.txType, amount: input.amount },
    ipAddress,
  });

  return mapTransaction(rows[0]);
}

export async function submitSemesterReport(
  clubId: string,
  notes: string | undefined,
  actorId: string,
  ipAddress?: string
) {
  const club = await withTransaction(async (client) => {
    const { rows } = await client.query<{
      id: string;
      name: string;
      compliance_status: string;
      last_semester_updated_at: string;
    }>(
      `UPDATE clubs
       SET last_semester_updated_at = NOW(),
           compliance_status = 'compliant',
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, compliance_status, last_semester_updated_at`,
      [clubId]
    );

    if (rows.length === 0) {
      throw new NotFoundError('Club not found');
    }

    await client.query(
      `UPDATE financial_transactions
       SET reported_to_union = TRUE
       WHERE club_id = $1 AND reported_to_union = FALSE`,
      [clubId]
    );

    return rows[0];
  });

  await recordAuditLog({
    actorId,
    action: 'SEMESTER_REPORT_SUBMITTED',
    entityType: 'club',
    entityId: clubId,
    metadata: { notes: notes?.trim() ?? null },
    ipAddress,
  });

  return {
    id: club.id,
    name: club.name,
    complianceStatus: club.compliance_status,
    lastSemesterUpdatedAt: club.last_semester_updated_at,
  };
}
