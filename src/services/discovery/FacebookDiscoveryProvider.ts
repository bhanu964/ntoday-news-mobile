import {
  NewsShort,
  ProviderStatusInfo,
  ShortDiscoveryKeyword,
  ShortPublisher,
} from '@/types/shorts';
import { ProviderDiscoverOutput, VideoDiscoveryProvider } from './types';

export function parseFacebookVideoUrl(rawUrl: string): { canonical: string; videoId: string } | null {
  try {
    const url = new URL(rawUrl.trim());
    const host = url.hostname.toLowerCase();
    if (!host.includes('facebook.com') && !host.includes('fb.watch')) return null;

    let videoId = '';
    const pathMatch = url.pathname.match(/\/(?:videos|reel)\/(\d+)/);
    if (pathMatch) {
      videoId = pathMatch[1];
    } else if (url.searchParams.get('v')) {
      videoId = url.searchParams.get('v') || '';
    } else {
      videoId = encodeURIComponent(url.pathname).replace(/[^A-Za-z0-9]/g, '').slice(0, 32) || String(Date.now());
    }

    return {
      canonical: url.toString(),
      videoId,
    };
  } catch {
    return null;
  }
}

export const FacebookDiscoveryProvider: VideoDiscoveryProvider = {
  platform: 'facebook',

  getStatus(): ProviderStatusInfo {
    return {
      platform: 'facebook',
      connected: true,
      autoDiscovery: false,
      mode: 'Official Facebook plugins/video.php embed for public video URLs; Page feed sync requires backend META_ACCESS_TOKEN',
      quotaNote: 'Public Facebook video URL curation active',
    };
  },

  async discover(
    _publishers: ShortPublisher[],
    _keywords: ShortDiscoveryKeyword[]
  ): Promise<ProviderDiscoverOutput> {
    return {
      platform: 'facebook',
      candidates: [],
      errors: [
        'Facebook Graph API Page video sync requires backend META_ACCESS_TOKEN (Page Public Content Access). Submit public Facebook video URLs via Diagnostics / Admin to play them inline in Shorts.',
      ],
      quotaNote: 'Requires backend META_ACCESS_TOKEN for automated Page video discovery',
    };
  },

  async resolveUrl(rawUrl: string, customTitle?: string, publisherName?: string) {
    const parsed = parseFacebookVideoUrl(rawUrl);
    if (!parsed) {
      return { valid: false, error: 'Enter a valid public Facebook video or reel URL (facebook.com/.../videos/...).' };
    }
    const embedUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(parsed.canonical)}&show_text=0&autoplay=1&muted=1&width=480`;
    const now = new Date().toISOString();

    const candidate: NewsShort = {
      id: `fb-${parsed.videoId}`,
      title: customTitle?.trim() || 'Facebook News Video',
      description: '',
      sourcePlatform: 'facebook',
      contentType: 'embed',
      playbackType: 'facebook_embed',
      originalUrl: parsed.canonical,
      embedUrl,
      providerVideoId: parsed.videoId,
      thumbnailUrl: null,
      durationSeconds: 0,
      publisherName: publisherName?.trim() || 'Facebook Page',
      publisherUrl: null,
      attribution: publisherName?.trim() || 'Facebook',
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
