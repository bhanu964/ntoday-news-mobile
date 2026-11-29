export type ShortVideoPlatform =
  | 'youtube'
  | 'instagram'
  | 'facebook'
  | 'x'
  | 'cloudflare_stream'
  | 'uploaded';

export type ShortVideoContentType = 'embed' | 'hosted';

export type ShortPlaybackType =
  | 'youtube_embed'
  | 'instagram_embed'
  | 'facebook_embed'
  | 'x_embed'
  | 'hosted_video';

export type ShortModerationStatus =
  | 'approved'
  | 'pending_review'
  | 'rejected'
  | 'disabled'
  | 'unavailable';

export type ShortRightsStatus =
  | 'permitted_embed'
  | 'licensed'
  | 'owned'
  | 'pending_verification'
  | 'revoked';

export type ShortDiscoverySource =
  | 'auto_api'
  | 'channel_rss'
  | 'admin_manual'
  | 'scheduled_cron'
  | 'publisher_upload';

export type ShortFeedMixMode = 'balanced' | 'trending' | 'latest';

export interface NewsShortCategory {
  id: string;
  name: string;
  name_te: string;
  slug: string;
  sort_order?: number;
}

export interface ShortPublisher {
  id: string;
  name: string;
  platform: ShortVideoPlatform;
  officialAccountUrl: string;
  platformChannelId?: string;
  region: string;
  language: 'te' | 'en' | 'hi';
  categorySlug: string;
  trustLevel: number;
  verificationStatus: 'verified' | 'trusted' | 'pending' | 'revoked';
  isActive: boolean;
}

export interface ShortDiscoveryKeyword {
  id: string;
  keyword: string;
  language: 'en' | 'te' | 'hi';
  categoryHint: string;
  regionHint: string;
  isActive: boolean;
}

export interface TnifaWeights {
  relevanceWeight: number;
  freshnessWeight: number;
  engagementWeight: number;
  trustWeight: number;
  regionalWeight: number;
  userInterestWeight: number;
  samePublisherPenalty: number;
  sameClusterPenalty: number;
  minRelevanceThreshold: number;
}

export interface NewsShort {
  id: string;
  title: string;
  description: string;
  sourcePlatform: ShortVideoPlatform;
  contentType: ShortVideoContentType;
  playbackType: ShortPlaybackType;
  originalUrl: string;
  embedUrl?: string | null;
  providerVideoId?: string | null;
  hostedVideoId?: string | null;
  playbackUrl?: string | null;
  thumbnailUrl?: string | null;
  captionsUrl?: string | null;
  durationSeconds: number;
  publisherId?: string | null;
  publisherName: string;
  publisherVerificationStatus?: string;
  publisherUrl?: string | null;
  attribution: string;
  categoryId?: string | null;
  categoryName: string;
  categoryNameTe: string;
  categorySlug: string;
  language: 'te' | 'en' | 'hi' | string;
  region: string;
  eventLocation: string;
  clusterKey?: string;
  moderationStatus: ShortModerationStatus;
  rightsStatus: ShortRightsStatus;
  discoverySource: ShortDiscoverySource;
  licenseStatus: string;
  isBreaking: boolean;
  isSample?: boolean;
  viewsCount: number;
  likesCount: number;
  bookmarksCount: number;
  commentsCount: number;
  sharesCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
  publishedAt?: string | null;
  createdAt?: string | null;
  timeAgo: string;
  tnifaScore?: number | null;
}

export interface ProviderStatusInfo {
  platform: ShortVideoPlatform | 'cloudflare_stream';
  connected: boolean;
  autoDiscovery: boolean;
  mode: string;
  lastError?: string | null;
  quotaNote?: string | null;
}

export interface RejectedShortLog {
  title: string;
  platform: ShortVideoPlatform;
  reason: string;
  score: number;
}

export interface PlayerErrorLog {
  timestamp: string;
  shortId: string;
  platform: ShortVideoPlatform;
  message: string;
}

export interface ShortsDiagnosticsSnapshot {
  sourceMode: 'backend_api' | 'local_expo_db';
  backendStatus: string;
  webViewAvailable: boolean;
  webViewMethod: string;
  expoVideoAvailable: boolean;
  appVersion: string;
  runtimeVersion: string;
  lastDiscoveryAt: string | null;
  discoveredPerPlatform: Record<string, number>;
  eligibleCount: number;
  pendingModerationCount: number;
  rejectedCount: number;
  rejectedReasons: RejectedShortLog[];
  providers: ProviderStatusInfo[];
  playerErrors: PlayerErrorLog[];
}

export const SHORT_REPORT_REASONS = [
  { key: 'misleading', labelEn: 'Misleading / Unverified Claim', labelTe: 'తప్పుదోవ పట్టించే / అవాస్తవ సమాచారం' },
  { key: 'non_news', labelEn: 'Not News / Entertainment Content', labelTe: 'వార్త కాదు / వినోద కంటెంట్' },
  { key: 'duplicate', labelEn: 'Duplicate / Repeated Story', labelTe: 'పునరావృత వీడియో' },
  { key: 'rights', labelEn: 'Copyright / Unauthorized Use', labelTe: 'కాపీరైట్ / అనుమతి లేని వీడియో' },
  { key: 'broken', labelEn: 'Video Broken or Unavailable', labelTe: 'వీడియో ప్లే కావడం లేదు' },
] as const;
