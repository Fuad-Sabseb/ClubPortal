import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { query } from '../config/db.js';
import type { GlobalRole } from '../middleware/auth.middleware.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';

export type ExportReportType = 'summary' | 'members' | 'events' | 'finance';

async function isAssignedAdvisor(userId: string, clubId: string) {
  const { rows } = await query<{ id: string }>(
    `SELECT id FROM club_advisors WHERE club_id = $1 AND advisor_user_id = $2 LIMIT 1`,
    [clubId, userId]
  );
  return rows.length > 0;
}

async function isClubLeader(userId: string, clubId: string) {
  const { rows } = await query<{ id: string }>(
    `SELECT id FROM memberships
     WHERE user_id = $1 AND club_id = $2 AND status = 'active'
       AND club_role IN ('president', 'vice_president', 'secretary', 'treasurer')
     LIMIT 1`,
    [userId, clubId]
  );
  return rows.length > 0;
}

export async function getOverviewReport(
  actor: { id: string; role: GlobalRole },
  semester?: string
) {
  const isAdvisor = actor.role === 'faculty_advisor';
  const clubScopeFilter = isAdvisor
    ? `EXISTS (SELECT 1 FROM club_advisors ca WHERE ca.club_id = c.id AND ca.advisor_user_id = $1)`
    : `TRUE`;
  const scopeParams = isAdvisor ? [actor.id] : [];

  const kpiRes = await query<{
    total_clubs: number;
    active_memberships: number;
    approved_events: number;
    total_income: string | number;
    total_expense: string | number;
  }>(
    `SELECT
       (SELECT COUNT(*)::int FROM clubs c WHERE c.is_active = TRUE AND ${clubScopeFilter}) AS total_clubs,
       (SELECT COUNT(*)::int FROM memberships m JOIN clubs c ON c.id = m.club_id WHERE m.status = 'active' AND ${clubScopeFilter}) AS active_memberships,
       (SELECT COUNT(*)::int FROM events e JOIN clubs c ON c.id = e.club_id WHERE e.status = 'approved' AND ${clubScopeFilter}) AS approved_events,
       (SELECT COALESCE(SUM(ft.amount), 0) FROM financial_transactions ft JOIN clubs c ON c.id = ft.club_id WHERE ft.tx_type = 'income' AND ${clubScopeFilter}) AS total_income,
       (SELECT COALESCE(SUM(ft.amount), 0) FROM financial_transactions ft JOIN clubs c ON c.id = ft.club_id WHERE ft.tx_type = 'expense' AND ${clubScopeFilter}) AS total_expense`,
    scopeParams
  );

  const trendsRes = await query<{ month: string; new_members: number }>(
    `SELECT TO_CHAR(DATE_TRUNC('month', COALESCE(m.joined_at, m.requested_at)), 'YYYY-MM') AS month,
            COUNT(*)::int AS new_members
     FROM memberships m
     JOIN clubs c ON c.id = m.club_id
     WHERE m.status = 'active' AND ${clubScopeFilter}
     GROUP BY 1
     ORDER BY 1 ASC
     LIMIT 12`,
    scopeParams
  );

  const eventPartRes = await query<{
    club_name: string;
    event_count: number;
    rsvp_count: number;
    attended_count: number;
  }>(
    `SELECT c.name AS club_name,
            COUNT(DISTINCT e.id)::int AS event_count,
            COUNT(er.id) FILTER (WHERE er.rsvp_status = 'registered')::int AS rsvp_count,
            COUNT(er.id) FILTER (WHERE er.attended = TRUE)::int AS attended_count
     FROM clubs c
     LEFT JOIN events e ON e.club_id = c.id AND e.status = 'approved'
     LEFT JOIN event_registrations er ON er.event_id = e.id
     WHERE ${clubScopeFilter}
     GROUP BY c.id, c.name
     ORDER BY rsvp_count DESC, c.name ASC
     LIMIT 20`,
    scopeParams
  );

  const finParams: unknown[] = [...scopeParams];
  const semFilter = semester
    ? `AND b.semester = $${finParams.push(semester)}`
    : '';

  const financeRes = await query<{
    club_name: string;
    approved_budget: string | number;
    income: string | number;
    expense: string | number;
  }>(
    `SELECT c.name AS club_name,
            COALESCE((SELECT SUM(b.approved_amount) FROM budget_requests b WHERE b.club_id = c.id AND b.status = 'approved' ${semFilter}), 0)::numeric(12,2) AS approved_budget,
            COALESCE((SELECT SUM(ft.amount) FROM financial_transactions ft WHERE ft.club_id = c.id AND ft.tx_type = 'income'), 0)::numeric(12,2) AS income,
            COALESCE((SELECT SUM(ft.amount) FROM financial_transactions ft WHERE ft.club_id = c.id AND ft.tx_type = 'expense'), 0)::numeric(12,2) AS expense
     FROM clubs c
     WHERE ${clubScopeFilter}
     ORDER BY c.name ASC`,
    finParams
  );

  const complianceRes = await query<{
    club_id: string;
    club_name: string;
    compliance_status: string;
    member_count: number;
    last_semester_updated_at: string | null;
  }>(
    `SELECT c.id AS club_id, c.name AS club_name, c.compliance_status, c.last_semester_updated_at,
            COUNT(m.id) FILTER (WHERE m.status = 'active')::int AS member_count
     FROM clubs c
     LEFT JOIN memberships m ON m.club_id = c.id
     WHERE ${clubScopeFilter}
     GROUP BY c.id, c.name, c.compliance_status, c.last_semester_updated_at
     ORDER BY c.name ASC`,
    scopeParams
  );

  const kpi = kpiRes.rows[0] ?? {
    total_clubs: 0,
    active_memberships: 0,
    approved_events: 0,
    total_income: 0,
    total_expense: 0,
  };

  return {
    kpis: {
      totalClubs: Number(kpi.total_clubs),
      activeMemberships: Number(kpi.active_memberships),
      approvedEvents: Number(kpi.approved_events),
      totalIncome: Number(kpi.total_income),
      totalExpense: Number(kpi.total_expense),
    },
    membershipTrends: trendsRes.rows.map((r) => ({
      month: r.month,
      newMembers: Number(r.new_members),
    })),
    eventParticipation: eventPartRes.rows.map((r) => ({
      clubName: r.club_name,
      eventCount: Number(r.event_count),
      rsvpCount: Number(r.rsvp_count),
      attendedCount: Number(r.attended_count),
    })),
    financialSummary: financeRes.rows.map((r) => ({
      clubName: r.club_name,
      approvedBudget: Number(r.approved_budget),
      income: Number(r.income),
      expense: Number(r.expense),
    })),
    clubCompliance: complianceRes.rows.map((r) => ({
      clubId: r.club_id,
      clubName: r.club_name,
      complianceStatus: r.compliance_status,
      memberCount: Number(r.member_count),
      lastSemesterUpdatedAt: r.last_semester_updated_at,
    })),
  };
}

export async function getClubReport(
  clubId: string,
  actor: { id: string; role: GlobalRole },
  semester?: string
) {
  const clubRes = await query<{
    id: string;
    name: string;
    compliance_status: string;
    last_semester_updated_at: string | null;
  }>(
    `SELECT id, name, compliance_status, last_semester_updated_at FROM clubs WHERE id = $1`,
    [clubId]
  );
  const club = clubRes.rows[0];
  if (!club) {
    throw new NotFoundError('Club not found');
  }

  if (actor.role !== 'student_union_admin') {
    const advisor = actor.role === 'faculty_advisor' && (await isAssignedAdvisor(actor.id, clubId));
    const leader = await isClubLeader(actor.id, clubId);
    if (!advisor && !leader) {
      throw new ForbiddenError('Club leader, assigned advisor, or admin required');
    }
  }

  const memStats = await query<{ status: string; count: number }>(
    `SELECT status, COUNT(*)::int AS count FROM memberships WHERE club_id = $1 GROUP BY status`,
    [clubId]
  );

  const evStats = await query<{ total_events: number; approved_events: number; total_attended: number }>(
    `SELECT COUNT(DISTINCT e.id)::int AS total_events,
            COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'approved')::int AS approved_events,
            COUNT(er.id) FILTER (WHERE er.attended = TRUE)::int AS total_attended
     FROM events e
     LEFT JOIN event_registrations er ON er.event_id = e.id
     WHERE e.club_id = $1`,
    [clubId]
  );

  const txStats = await query<{ income: string | number; expense: string | number }>(
    `SELECT COALESCE(SUM(amount) FILTER (WHERE tx_type = 'income'), 0)::numeric(12,2) AS income,
            COALESCE(SUM(amount) FILTER (WHERE tx_type = 'expense'), 0)::numeric(12,2) AS expense
     FROM financial_transactions
     WHERE club_id = $1`,
    [clubId]
  );

  const taskStats = await query<{ status: string; count: number }>(
    `SELECT status, COUNT(*)::int AS count FROM club_tasks WHERE club_id = $1 GROUP BY status`,
    [clubId]
  );

  return {
    clubReport: {
      clubId: club.id,
      clubName: club.name,
      semester: semester ?? 'All',
      complianceStatus: club.compliance_status,
      lastSemesterUpdatedAt: club.last_semester_updated_at,
      membershipsByStatus: memStats.rows,
      events: evStats.rows[0] ?? { total_events: 0, approved_events: 0, total_attended: 0 },
      finance: {
        income: Number(txStats.rows[0]?.income ?? 0),
        expense: Number(txStats.rows[0]?.expense ?? 0),
        balance: Number(txStats.rows[0]?.income ?? 0) - Number(txStats.rows[0]?.expense ?? 0),
      },
      tasksByStatus: taskStats.rows,
    },
  };
}

async function assertExportAccess(
  actor: { id: string; role: GlobalRole },
  clubId?: string
) {
  if (actor.role === 'student_union_admin') return;
  if (!clubId) {
    if (actor.role !== 'faculty_advisor') {
      throw new ForbiddenError('Club ID is required for club leader report exports');
    }
    return;
  }
  const advisor = actor.role === 'faculty_advisor' && (await isAssignedAdvisor(actor.id, clubId));
  const leader = await isClubLeader(actor.id, clubId);
  if (!advisor && !leader) {
    throw new ForbiddenError('Insufficient permissions to export this club report');
  }
}

export async function generatePdfExport(
  actor: { id: string; role: GlobalRole },
  type: ExportReportType,
  clubId?: string
): Promise<Buffer> {
  await assertExportAccess(actor, clubId);

  const doc = new PDFDocument({ margin: 48, size: 'A4' });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));

  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  doc.fontSize(18).text('Jimma University Students Union (JUSU) Portal', { align: 'left' });
  doc.fontSize(12).fillColor('#4b5563').text(`Official Report — Type: ${type.toUpperCase()}`);
  doc.fontSize(10).text(`Generated: ${new Date().toISOString()}`);
  doc.moveDown(1.2).fillColor('#111827');

  if (clubId) {
    const { clubReport } = await getClubReport(clubId, actor);
    doc.fontSize(14).text(`Club: ${clubReport.clubName}`);
    doc.fontSize(10).text(`Compliance Status: ${clubReport.complianceStatus}`);
    doc.text(
      `Finance — Income: ${clubReport.finance.income.toFixed(2)} ETB | Expense: ${clubReport.finance.expense.toFixed(2)} ETB | Balance: ${clubReport.finance.balance.toFixed(2)} ETB`
    );
    doc.moveDown(0.8);
  } else {
    const overview = await getOverviewReport(actor);
    doc.fontSize(13).text('University-Wide Summary');
    doc.fontSize(10).text(
      `Total Clubs: ${overview.kpis.totalClubs} | Active Memberships: ${overview.kpis.activeMemberships} | Approved Events: ${overview.kpis.approvedEvents}`
    );
    doc.text(
      `Total Income: ${overview.kpis.totalIncome.toFixed(2)} ETB | Total Expense: ${overview.kpis.totalExpense.toFixed(2)} ETB`
    );
    doc.moveDown(1);
    doc.fontSize(12).text('Club Compliance & Membership Overview');
    doc.moveDown(0.4);
    for (const c of overview.clubCompliance) {
      doc
        .fontSize(9)
        .text(`• ${c.clubName} — Members: ${c.memberCount} | Status: ${c.complianceStatus}`);
    }
  }

  doc.end();
  return done;
}

export async function generateExcelExport(
  actor: { id: string; role: GlobalRole },
  type: ExportReportType,
  clubId?: string
): Promise<Buffer> {
  await assertExportAccess(actor, clubId);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'JUSU Portal';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(`JUSU_${type}`);

  if (clubId) {
    const { clubReport } = await getClubReport(clubId, actor);
    sheet.columns = [
      { header: 'Metric', key: 'metric', width: 32 },
      { header: 'Value', key: 'value', width: 32 },
    ];
    sheet.addRow({ metric: 'Club Name', value: clubReport.clubName });
    sheet.addRow({ metric: 'Compliance Status', value: clubReport.complianceStatus });
    sheet.addRow({ metric: 'Total Income (ETB)', value: clubReport.finance.income });
    sheet.addRow({ metric: 'Total Expense (ETB)', value: clubReport.finance.expense });
    sheet.addRow({ metric: 'Balance (ETB)', value: clubReport.finance.balance });
    sheet.addRow({ metric: 'Approved Events', value: clubReport.events.approved_events });
    sheet.addRow({ metric: 'Total Attended', value: clubReport.events.total_attended });
  } else {
    const overview = await getOverviewReport(actor);
    sheet.columns = [
      { header: 'Club Name', key: 'clubName', width: 36 },
      { header: 'Active Members', key: 'memberCount', width: 16 },
      { header: 'Compliance Status', key: 'complianceStatus', width: 20 },
      { header: 'Last Semester Update', key: 'lastUpdate', width: 26 },
    ];
    for (const row of overview.clubCompliance) {
      sheet.addRow({
        clubName: row.clubName,
        memberCount: row.memberCount,
        complianceStatus: row.complianceStatus,
        lastUpdate: row.lastSemesterUpdatedAt ?? 'Never',
      });
    }
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
