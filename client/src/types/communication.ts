export type AnnouncementAudience = 'public' | 'members_only' | 'leaders_only';
export type TaskStatus = 'todo' | 'in_progress' | 'completed';

export interface AnnouncementItem {
  id: string;
  clubId: string | null;
  clubName: string | null;
  authorId: string;
  authorName: string | null;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  createdAt: string;
}

export interface AnnouncementsListResponse {
  data: AnnouncementItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
  };
}

export interface ClubTaskItem {
  id: string;
  clubId: string;
  assignedTo: string | null;
  assignedToName: string | null;
  createdBy: string;
  createdByName: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  notifications: NotificationItem[];
  unreadCount: number;
}
