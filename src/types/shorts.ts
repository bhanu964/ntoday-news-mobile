export type ShortVideoPlatform =
  | 'youtube'
  | 'instagram'
  | 'facebook'
  | 'x'
  | 'cloudflare_stream'
  | 'uploaded';

export type ShortVideoContentType = 'embed' | 'hosted';

export type ShortFeedMixMode = 'balanced' | 'trending' | 'latest';

export interface NewsShortCategory {
  id: string;
  name: string;
  name_te: string;
  slug: string;
  sort_order?: number;
}

export interface NewsShort {
  id: string;
  title: string;
  description: string;
  sourcePlatform: ShortVideoPlatform;
  contentType: ShortVideoContentType;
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
  publisherVerificationStatus?: 'verified' | 'trusted' | 'pending' | 'revoked' | string;
  publisherUrl?: string | null;
  attribution: string;
  categoryId?: string | null;
  categoryName: string;
  categoryNameTe: string;
  categorySlug: string;
  language: 'te' | 'en' | 'hi' | string;
  region: string;
  eventLocation: string;
  isBreaking: boolean;
  isSample?: boolean;
  licenseStatus: string;
  viewsCount: number;
  likesCount: number;
  bookmarksCount: number;
  commentsCount: number;
  sharesCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
  publishedAt?: string | null;
  timeAgo: string;
  tnifaScore?: number | null;
}

export const SHORT_REPORT_REASONS = [
  { key: 'misleading', labelEn: 'Misleading / Unverified Claim', labelTe: 'తప్పుదోవ పట్టించే / అవాస్తవ సమాచారం' },
  { key: 'non_news', labelEn: 'Not News / Entertainment Content', labelTe: 'వార్త కాదు / వినోద కంటెంట్' },
  { key: 'duplicate', labelEn: 'Duplicate / Repeated Story', labelTe: 'పునరావృత వీడియో' },
  { key: 'rights', labelEn: 'Copyright / Unauthorized Use', labelTe: 'కాపీరైట్ / అనుమతి లేని వీడియో' },
  { key: 'broken', labelEn: 'Video Broken or Unavailable', labelTe: 'వీడియో ప్లే కావడం లేదు' },
] as const;
