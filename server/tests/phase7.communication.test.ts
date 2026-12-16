import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';

interface MockUser {
  id: string;
  email: string;
  role: 'student' | 'faculty_advisor' | 'student_union_admin';
  username: string | null;
  student_id: string | null;
  full_name: string;
  is_active: boolean;
}

interface MockAnnouncement {
  id: string;
  club_id: string | null;
  author_id: string;
  title: string;
  body: string;
  audience: 'public' | 'members_only' | 'leaders_only';
  created_at: string;
}

interface MockTask {
  id: string;
  club_id: string;
  assigned_to: string | null;
  created_by: string;
  title: string;
  description: string | null;
  status: 'todo' | 'in_progress' | 'completed';
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
}

interface MockNotification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const LEADER_ID = '22222222-2222-4222-8222-222222222222';
const MEMBER_ID = '33333333-3333-4333-8333-333333333333';
const OUTSIDER_ID = '44444444-4444-4444-8444-444444444444';
const CLUB_ID = 'aaaaaaa1-1111-4111-8111-111111111111';

const state = {
  users: [] as MockUser[],
  clubs: [{ id: CLUB_ID, name: 'SciTech Club' }],
  memberships: [
    { user_id: LEADER_ID, club_id: CLUB_ID, club_role: 'president', status: 'active' },
    { user_id: MEMBER_ID, club_id: CLUB_ID, club_role: 'member', status: 'active' },
  ],
  announcements: [] as MockAnnouncement[],
  tasks: [] as MockTask[],
  notifications: [] as MockNotification[],
};

function signToken(u: MockUser) {
  return jwt.sign({ sub: u.id, email: u.email, role: u.role, type: 'access' }, env.jwtAccessSecret);
}

function runMockQuery(sql: string, params: unknown[] = []) {
  const normalized = sql.replace(/\s+/g, ' ').trim();

  if (normalized.startsWith('SELECT id, email, role, username, student_id, full_name, is_active FROM users WHERE id = $1')) {
    const [id] = params as [string];
    const u = state.users.find((usr) => usr.id === id);
    return { rows: u ? [u] : [] };
  }

  if (normalized.includes("AND club_role IN ('president', 'vice_president', 'secretary', 'treasurer')")) {
    const [userId, clubId] = params as [string, string];
    return {
      rows: state.memberships.filter(
        (m) =>
          m.user_id === userId &&
          m.club_id === clubId &&
          m.status === 'active' &&
          m.club_role !== 'member'
      ),
    };
  }

  if (normalized.startsWith("SELECT club_role FROM memberships WHERE user_id = $1 AND club_id = $2 AND status = 'active'")) {
    const [userId, clubId] = params as [string, string];
    return {
      rows: state.memberships.filter(
        (m) => m.user_id === userId && m.club_id === clubId && m.status === 'active'
      ),
    };
  }

  if (normalized.startsWith("SELECT user_id FROM memberships WHERE club_id = $1 AND status = 'active'")) {
    const [clubId] = params as [string];
    const leadersOnly = normalized.includes('club_role IN');
    return {
      rows: state.memberships
        .filter(
          (m) =>
            m.club_id === clubId &&
            m.status === 'active' &&
            (!leadersOnly || m.club_role !== 'member')
        )
        .map((m) => ({ user_id: m.user_id })),
    };
  }

  if (normalized.startsWith('SELECT id FROM clubs WHERE id = $1')) {
    const [id] = params as [string];
    return { rows: state.clubs.filter((c) => c.id === id).map((c) => ({ id: c.id })) };
  }

  if (normalized.startsWith('INSERT INTO announcements')) {
    const [club_id, author_id, title, body, audience] = params as [
      string | null,
      string,
      string,
      string,
      MockAnnouncement['audience'],
    ];
    const a: MockAnnouncement = {
      id: `ann-${state.announcements.length + 1}`,
      club_id,
      author_id,
      title,
      body,
      audience,
      created_at: new Date().toISOString(),
    };
    state.announcements.push(a);
    return { rows: [a] };
  }

  if (normalized.startsWith('INSERT INTO notifications (user_id, type, title, message, link_url) SELECT')) {
    const [uids, type, title, message, link_url] = params as [
      string[],
      string,
      string,
      string,
      string | null,
    ];
    for (const uid of uids) {
      state.notifications.push({
        id: `10000000-0000-4000-8000-${String(state.notifications.length + 1).padStart(12, '0')}`,
        user_id: uid,
        type,
        title,
        message,
        link_url,
        is_read: false,
        created_at: new Date().toISOString(),
      });
    }
    return { rows: [] };
  }

  if (normalized.startsWith('INSERT INTO notifications (user_id, type, title, message, link_url) VALUES')) {
    const [user_id, type, title, message, link_url] = params as [
      string,
      string,
      string,
      string,
      string | null,
    ];
    const n: MockNotification = {
      id: `10000000-0000-4000-8000-${String(state.notifications.length + 1).padStart(12, '0')}`,
      user_id,
      type,
      title,
      message,
      link_url,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    state.notifications.push(n);
    return { rows: [n] };
  }

  if (normalized.startsWith('SELECT COUNT(*)::text AS count FROM announcements a')) {
    return { rows: [{ count: String(state.announcements.length) }] };
  }

  if (normalized.includes('FROM announcements a LEFT JOIN clubs c')) {
    let list = [...state.announcements];
    if (normalized.includes("a.audience = 'public'") && !normalized.includes('members_only')) {
      list = list.filter((a) => a.audience === 'public');
    } else if (normalized.includes('members_only')) {
      const uid = params[params.length - 3] as string;
      list = list.filter((a) => {
        if (a.audience === 'public') return true;
        const mem = state.memberships.find(
          (m) => m.club_id === a.club_id && m.user_id === uid && m.status === 'active'
        );
        if (!mem) return false;
        if (a.audience === 'members_only') return true;
        return mem.club_role !== 'member';
      });
    }
    return {
      rows: list.map((a) => ({
        ...a,
        club_name: a.club_id ? 'SciTech Club' : null,
        author_name: 'Author',
      })),
    };
  }

  if (normalized.startsWith('INSERT INTO club_tasks')) {
    const [club_id, assigned_to, created_by, title, description, due_date] = params as [
      string,
      string | null,
      string,
      string,
      string | null,
      string | null,
    ];
    const t: MockTask = {
      id: `20000000-0000-4000-8000-${String(state.tasks.length + 1).padStart(12, '0')}`,
      club_id,
      assigned_to,
      created_by,
      title,
      description,
      status: 'todo',
      due_date,
      completed_at: null,
      created_at: new Date().toISOString(),
    };
    state.tasks.push(t);
    return { rows: [t] };
  }

  if (normalized.startsWith('SELECT * FROM club_tasks WHERE id = $1 AND club_id = $2')) {
    const [taskId, clubId] = params as [string, string];
    return { rows: state.tasks.filter((t) => t.id === taskId && t.club_id === clubId) };
  }

  if (normalized.startsWith('UPDATE club_tasks SET status = $1')) {
    const [status, title, , , , , , taskId] = params as [
      MockTask['status'],
      string | null,
      string | null,
      boolean,
      string | null,
      boolean,
      string | null,
      string,
    ];
    const t = state.tasks.find((x) => x.id === taskId)!;
    t.status = status;
    if (title !== null) t.title = title;
    t.completed_at = status === 'completed' ? new Date().toISOString() : null;
    return { rows: [t] };
  }

  if (normalized.startsWith('SELECT * FROM notifications WHERE user_id = $1')) {
    const [userId] = params as [string];
    const unreadOnly = normalized.includes('is_read = FALSE');
    return {
      rows: state.notifications.filter(
        (n) => n.user_id === userId && (!unreadOnly || !n.is_read)
      ),
    };
  }

  if (normalized.startsWith('SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1')) {
    const [userId] = params as [string];
    return {
      rows: [{ count: state.notifications.filter((n) => n.user_id === userId && !n.is_read).length }],
    };
  }

  if (normalized.startsWith('UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2')) {
    const [id, userId] = params as [string, string];
    const n = state.notifications.find((x) => x.id === id && x.user_id === userId);
    if (!n) return { rows: [] };
    n.is_read = true;
    return { rows: [n] };
  }

  if (normalized.startsWith('UPDATE notifications SET is_read = TRUE WHERE user_id = $1')) {
    const [userId] = params as [string];
    let updated = 0;
    for (const n of state.notifications) {
      if (n.user_id === userId && !n.is_read) {
        n.is_read = true;
        updated++;
      }
    }
    return { rows: [], rowCount: updated };
  }

  return { rows: [] };
}

vi.mock('../src/config/db.js', () => ({
  query: vi.fn(async (sql: string, params?: unknown[]) => runMockQuery(sql, params)),
  withTransaction: vi.fn(async (fn: (client: { query: typeof runMockQuery }) => Promise<unknown>) =>
    fn({ query: async (sql: string, params?: unknown[]) => runMockQuery(sql, params) })
  ),
  checkDatabaseHealth: vi.fn(async () => true),
}));

const { createApp } = await import('../src/app.js');

describe('Phase 7: Announcements, Club Tasks & Notifications', () => {
  const app = createApp();

  beforeEach(() => {
    state.users = [
      {
        id: ADMIN_ID,
        email: 'admin@ju.edu.et',
        role: 'student_union_admin',
        username: 'admin',
        student_id: null,
        full_name: 'JUSU Admin',
        is_active: true,
      },
      {
        id: LEADER_ID,
        email: 'leader@ju.edu.et',
        role: 'student',
        username: 'leader',
        student_id: 'RU0908/17',
        full_name: 'Club President',
        is_active: true,
      },
      {
        id: MEMBER_ID,
        email: 'member@ju.edu.et',
        role: 'student',
        username: 'member',
        student_id: 'RU0021/17',
        full_name: 'Active Member',
        is_active: true,
      },
      {
        id: OUTSIDER_ID,
        email: 'outsider@ju.edu.et',
        role: 'student',
        username: 'outsider',
        student_id: 'RU0999/17',
        full_name: 'Outsider',
        is_active: true,
      },
    ];
    state.announcements = [];
    state.tasks = [];
    state.notifications = [];
  });

  it('scopes announcements by audience and notifies target members', async () => {
    const leaderToken = signToken(state.users[1]);
    const memberToken = signToken(state.users[2]);

    // Regular member cannot post announcement
    const memberPost = await request(app)
      .post('/api/announcements')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        clubId: CLUB_ID,
        title: 'Unauthorized',
        body: 'Should fail',
        audience: 'public',
      });
    expect(memberPost.status).toBe(403);

    // Leader posts public + members_only + leaders_only announcements
    await request(app)
      .post('/api/announcements')
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        clubId: CLUB_ID,
        title: 'Public Welcome',
        body: 'Join our open coding session.',
        audience: 'public',
      });

    await request(app)
      .post('/api/announcements')
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        clubId: CLUB_ID,
        title: 'Members Meeting',
        body: 'Internal club sync this Friday.',
        audience: 'members_only',
      });

    await request(app)
      .post('/api/announcements')
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        clubId: CLUB_ID,
        title: 'Executive Sync',
        body: 'Leaders-only budget prep.',
        audience: 'leaders_only',
      });

    // Public viewer only sees public announcement
    const anonList = await request(app).get('/api/announcements');
    expect(anonList.status).toBe(200);
    expect(anonList.body.data).toHaveLength(1);

    // Active member sees public + members_only (2)
    const memList = await request(app)
      .get('/api/announcements')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(memList.body.data).toHaveLength(2);

    // Member received in-app notifications for public & members_only
    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.unreadCount).toBe(2);
  });

  it('creates tasks with notifications, allows assignee status updates, and marks notifications read', async () => {
    const leaderToken = signToken(state.users[1]);
    const memberToken = signToken(state.users[2]);

    const taskRes = await request(app)
      .post(`/api/clubs/${CLUB_ID}/tasks`)
      .set('Authorization', `Bearer ${leaderToken}`)
      .send({
        title: 'Prepare Hackathon Poster',
        description: 'Design banner for JiT main gate.',
        assignedTo: MEMBER_ID,
        dueDate: '2026-12-20',
      });
    expect(taskRes.status).toBe(201);
    const taskId = taskRes.body.task.id;

    // Assignee cannot rename task
    const forbiddenRename = await request(app)
      .patch(`/api/clubs/${CLUB_ID}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ title: 'Renamed' });
    expect(forbiddenRename.status).toBe(403);

    // Assignee can mark task completed
    const completeRes = await request(app)
      .patch(`/api/clubs/${CLUB_ID}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ status: 'completed' });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.task.status).toBe('completed');
    expect(completeRes.body.task.completedAt).toBeTruthy();

    // Mark notification read-all
    const notifBefore = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(notifBefore.body.unreadCount).toBe(1);

    const readAll = await request(app)
      .post('/api/notifications/read-all')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(readAll.status).toBe(200);
    expect(readAll.body.updated).toBe(1);
  });
});
