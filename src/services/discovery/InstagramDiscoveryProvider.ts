import {
  NewsShort,
  ProviderStatusInfo,
  ShortDiscoveryKeyword,
  ShortPublisher,
} from '@/types/shorts';
import { ProviderDiscoverOutput, VideoDiscoveryProvider } from './types';

export function parseInstagramShortcode(rawUrl: string): { kind: 'reel' | 'p' | 'tv'; code: string } | null {
  try {
    const url = new URL(rawUrl.trim());
    if (!url.hostname.toLowerCase().includes('instagram.com')) return null;
    const match = url.pathname.match(/\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
    if (!match) return null;
    const kind = match[1] === 'reels' ? 'reel' : (match[1] as 'reel' | 'p' | 'tv');
    return { kind, code: match[2] };
  } catch {
    return null;
  }
}

export const InstagramDiscoveryProvider: VideoDiscoveryProvider = {
  platform: 'instagram',

  getStatus(): ProviderStatusInfo {
    return {
      platform: 'instagram',
      connected: true,
      autoDiscovery: false,
      mode: 'Official /embed/ player for curated public Reels; automatic keyword discovery requires backend META_ACCESS_TOKEN + Meta Graph Business Discovery',
      quotaNote: 'Public Reel URL curation active',
    };
  },

  async discover(
    _publishers: ShortPublisher[],
    _keywords: ShortDiscoveryKeyword[]
  ): Promise<ProviderDiscoverOutput> {
    // Public unauthenticated Instagram Reels keyword discovery is blocked by Meta platform policy (never scrape).
    return {
      platform: 'instagram',
      candidates: [],
      errors: [
        'Instagram Graph API does not expose open public Reels search from mobile apps without an approved backend META_ACCESS_TOKEN. Submit public Reel URLs via Diagnostics / Admin to display Instagram Reels in the unified feed.',
      ],
      quotaNote: 'Requires backend META_ACCESS_TOKEN for automatic Business Discovery',
    };
  },

  async resolveUrl(rawUrl: string, customTitle?: string, publisherName?: string) {
    const parsed = parseInstagramShortcode(rawUrl);
    if (!parsed) {
      return { valid: false, error: 'Enter a valid public Instagram Reel or Post URL (instagram.com/reel/...).' };
    }
    const canonical = `https://www.instagram.com/${parsed.kind}/${parsed.code}/`;
    const embedUrl = `https://www.instagram.com/${parsed.kind}/${parsed.code}/embed/`;
    const now = new Date().toISOString();

    const candidate: NewsShort = {
      id: `ig-${parsed.code}`,
      title: customTitle?.trim() || `Instagram News Reel (${parsed.code})`,
      description: '',
      sourcePlatform: 'instagram',
      contentType: 'embed',
      playbackType: 'instagram_embed',
      originalUrl: canonical,
      embedUrl,
      providerVideoId: parsed.code,
      thumbnailUrl: null,
      durationSeconds: 0,
      publisherName: publisherName?.trim() || 'Instagram Publisher',
      publisherUrl: null,
      attribution: publisherName?.trim() || 'Instagram',
      categoryName: '',
      categoryNameTe: '',
      categorySlug: 'breaking',
      language: 'te',
      region: 'telangana',
      eventLocation: '',
      moderationStatus: 'approved',
      rightsStatus: 'permitted_embed',
      discoverySource: 'admin_manual',
      licenseStatus: 'permitted_embed',
      isBreaking: false,
      viewsCount: 0,
      likesCount: 0,
      bookmarksCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      isLiked: false,
      isBookmarked: false,
      publishedAt: now,
      createdAt: now,
      timeAgo: 'Just now',
    };

    return { valid: true, candidate };
  },
};
