import nodemailer from 'nodemailer';
import { query } from '../config/db.js';
import { NotFoundError } from '../utils/errors.js';

export interface NotificationInput {
  userId: string;
  type: string;
  title: string;
  message: string;
  linkUrl?: string | null;
  email?: string | null;
}

interface NotificationRow {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

function mapNotification(row: NotificationRow) {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    title: row.title,
    message: row.message,
    linkUrl: row.link_url,
    isRead: row.is_read,
    createdAt: row.created_at,
  };
}

let mailTransporter: nodemailer.Transporter | null = null;

function getMailTransporter(): nodemailer.Transporter | null {
  if (mailTransporter) return mailTransporter;
  const host = process.env.SMTP_HOST;
  if (!host) return null;

  const port = Number.parseInt(process.env.SMTP_PORT ?? '587', 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  mailTransporter = nodemailer.createTransport({
    host,
    port: Number.isNaN(port) ? 587 : port,
    secure: port === 465,
    auth: user && pass ? { user, pass } : undefined,
  });
  return mailTransporter;
}

/**
 * Inserts an in-app notification and optionally sends an email if SMTP is configured.
 */
export async function createNotification(input: NotificationInput) {
  const { rows } = await query<NotificationRow>(
    `INSERT INTO notifications (user_id, type, title, message, link_url)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [input.userId, input.type, input.title, input.message, input.linkUrl ?? null]
  );

  const transporter = getMailTransporter();
  if (transporter && input.email) {
    const from = process.env.SMTP_FROM ?? 'JUSU Portal <noreply@ju.edu.et>';
    transporter
      .sendMail({
        from,
        to: input.email,
        subject: `[JUSU Portal] ${input.title}`,
        text: input.message,
      })
      .catch((err) => {
        console.error('Optional SMTP notification failed:', err);
      });
  }

  return mapNotification(rows[0]);
}

/**
 * Bulk-creates in-app notifications for multiple recipients.
 */
export async function createNotificationsForUsers(
  userIds: string[],
  payload: Omit<NotificationInput, 'userId' | 'email'>
) {
  const uniqueIds = [...new Set(userIds)];
  if (uniqueIds.length === 0) return;

  await query(
    `INSERT INTO notifications (user_id, type, title, message, link_url)
     SELECT uid, $2, $3, $4, $5
     FROM UNNEST($1::uuid[]) AS uid`,
    [uniqueIds, payload.type, payload.title, payload.message, payload.linkUrl ?? null]
  );
}

export async function listUserNotifications(userId: string, unreadOnly = false) {
  const filter = unreadOnly ? `AND is_read = FALSE` : '';
  const { rows } = await query<NotificationRow>(
    `SELECT *
     FROM notifications
     WHERE user_id = $1 ${filter}
     ORDER BY created_at DESC
     LIMIT 50`,
    [userId]
  );

  const unreadRes = await query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
     FROM notifications
     WHERE user_id = $1 AND is_read = FALSE`,
    [userId]
  );

  return {
    notifications: rows.map(mapNotification),
    unreadCount: Number(unreadRes.rows[0]?.count ?? 0),
  };
}

export async function markNotificationRead(notificationId: string, userId: string) {
  const { rows } = await query<NotificationRow>(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    [notificationId, userId]
  );

  if (rows.length === 0) {
    throw new NotFoundError('Notification not found');
  }

  return mapNotification(rows[0]);
}

export async function markAllNotificationsRead(userId: string) {
  const res = await query(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE user_id = $1 AND is_read = FALSE`,
    [userId]
  );
  return { updated: res.rowCount ?? 0 };
}
