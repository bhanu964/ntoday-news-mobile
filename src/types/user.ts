export interface UserProfile {
  id: string;
  mobile: string;
  name: string;
  email?: string;
  isVerified: boolean;
  verifiedAt: string;
  avatarUrl?: string;
  avatarColor?: string;
  preferredLanguage?: 'te' | 'en';
  role?: 'user' | 'reporter' | 'editor';
  createdAt: string;
  updatedAt: string;
}

export type AppearanceMode = 'dark' | 'light' | 'system';

export type ReadingFontSize = 'small' | 'medium' | 'large' | 'xlarge';

export type FeedLocationId = 'telangana' | 'andhra' | 'india' | 'global';

export interface FeedPreferences {
  locations: FeedLocationId[];
  districts: string[];
  categories: string[];
}

export interface NotificationPreferences {
  masterEnabled: boolean;
  breakingNews: boolean;
  telangana: boolean;
  andhra: boolean;
  national: boolean;
  politics: boolean;
  crimeSafety: boolean;
  general: boolean;
  followedTopics: boolean;
}

export interface UserPreferences {
  appearance: AppearanceMode;
  fontSize: ReadingFontSize;
  feed: FeedPreferences;
  notifications: NotificationPreferences;
}

export type SubmissionStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'published'
  | 'rejected';

export interface UserSubmission {
  id: string;
  title: string;
  summary?: string;
  category?: string;
  mediaType?: 'image' | 'video' | 'text';
  mediaUrl?: string;
  status: SubmissionStatus;
  rejectionReason?: string;
  submittedAt: string;
}

export type AccountFeedbackCategory =
  | 'bug'
  | 'improvement'
  | 'content_issue'
  | 'incorrect_info'
  | 'suggestion'
  | 'other';

export interface FeedbackHistoryItem {
  id: string;
  category: AccountFeedbackCategory;
  message: string;
  screenshotUri?: string;
  status: 'submitted' | 'failed';
  errorMessage?: string;
  submittedAt: string;
}

export interface UserCommentHistoryItem {
  id: string;
  articleId: string;
  articleTitle: string;
  articleCategory?: string;
  text: string;
  replyText?: string;
  createdAt: string;
}
