export type EventStatus =
  | 'draft'
  | 'pending_advisor'
  | 'pending_union'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export interface EventItem {
  id: string;
  clubId: string;
  clubName: string | null;
  clubSlug: string | null;
  createdBy: string;
  title: string;
  description: string;
  location: string;
  startTime: string;
  endTime: string;
  bannerUrl: string | null;
  isMajor: boolean;
  capacity: number | null;
  status: EventStatus;
  advisorReviewedBy: string | null;
  advisorReviewedAt: string | null;
  unionReviewedBy: string | null;
  unionReviewedAt: string | null;
  reviewNotes: string | null;
  rsvpCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface EventsListResponse {
  data: EventItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
  };
}

export interface EventDetailResponse {
  event: EventItem;
  rsvpCount: number;
  myRsvp: {
    rsvpStatus: 'registered' | 'cancelled';
    attended: boolean;
    registeredAt: string;
  } | null;
}

export interface EventRegistrationItem {
  id: string;
  eventId: string;
  userId: string;
  rsvpStatus: 'registered' | 'cancelled';
  attended: boolean;
  checkedInAt: string | null;
  registeredAt: string;
  user: {
    fullName: string;
    email: string;
    studentId: string | null;
  };
}
