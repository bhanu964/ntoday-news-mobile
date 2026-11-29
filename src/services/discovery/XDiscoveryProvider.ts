import {
  NewsShort,
  ProviderStatusInfo,
  ShortDiscoveryKeyword,
  ShortPublisher,
} from '@/types/shorts';
import { ProviderDiscoverOutput, VideoDiscoveryProvider } from './types';

export function parseXStatusId(rawUrl: string): { tweetId: string; handle: string } | null {
  try {
    const url = new URL(rawUrl.trim());
    const host = url.hostname.toLowerCase();
    if (!host.includes('x.com') && !host.includes('twitter.com')) return null;
    const match = url.pathname.match(/\/([A-Za-z0-9_]+)\/status\/(\d+)/);
    if (match) {
      return { handle: match[1], tweetId: match[2] };
    }
    const idOnly = url.pathname.match(/\/status\/(\d+)/);
    return idOnly ? { handle: 'i', tweetId: idOnly[1] } : null;
  } catch {
    return null;
  }
}

export const XDiscoveryProvider: VideoDiscoveryProvider = {
  platform: 'x',

  getStatus(): ProviderStatusInfo {
    return {
      platform: 'x',
      connected: true,
      autoDiscovery: false,
      mode: 'Official publish.twitter.com/oembed + Tweet.html embed for public video posts; automatic search needs backend X_BEARER_TOKEN',
      quotaNote: 'Official X oEmbed curation active without API key',
    };
  },

  async discover(
    _publishers: ShortPublisher[],
    _keywords: ShortDiscoveryKeyword[]
  ): Promise<ProviderDiscoverOutput> {
    return {
      platform: 'x',
      candidates: [],
      errors: [
        'X API v2 recent search requires a paid X_BEARER_TOKEN kept securely on the backend server. Official Tweet URLs can still be added directly via X oEmbed.',
      ],
      quotaNote: 'Requires backend X_BEARER_TOKEN (Basic/Pro X API tier)',
    };
  },

  async resolveUrl(rawUrl: string, customTitle?: string) {
    const parsed = parseXStatusId(rawUrl);
    if (!parsed) {
      return { valid: false, error: 'Enter a valid public X / Twitter status URL (x.com/.../status/...).' };
    }
    const canonical = `https://x.com/${parsed.handle}/status/${parsed.tweetId}`;
    const embedUrl = `https://platform.twitter.com/embed/Tweet.html?id=${parsed.tweetId}&theme=dark&dnt=true`;

    let title = customTitle?.trim() || `X News Update (@${parsed.handle})`;
    let authorName = `@${parsed.handle}`;
    let authorUrl = `https://x.com/${parsed.handle}`;

    // Official public X oEmbed endpoint works without bearer token
    try {
      const res = await fetch(
        `https://publish.twitter.com/oembed?url=${encodeURIComponent(canonical)}&omit_script=true`
      );
      if (res.ok) {
        const meta = await res.json();
        if (meta.author_name) authorName = String(meta.author_name);
        if (meta.author_url) authorUrl = String(meta.author_url);
        if (!customTitle?.trim() && meta.html) {
          const stripped = String(meta.html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          if (stripped) title = stripped.slice(0, 140);
        }
      }
    } catch {
      // Fallback cleanly to handle-based attribution
    }

    const now = new Date().toISOString();
    const candidate: NewsShort = {
      id: `x-${parsed.tweetId}`,
      title,
      description: '',
      sourcePlatform: 'x',
      contentType: 'embed',
      playbackType: 'x_embed',
      originalUrl: canonical,
      embedUrl,
      providerVideoId: parsed.tweetId,
      thumbnailUrl: null,
      durationSeconds: 0,
      publisherName: authorName,
      publisherUrl: authorUrl,
      attribution: authorName,
      categoryName: '',
      categoryNameTe: '',
      categorySlug: 'breaking',
      language: 'te',
      region: 'india',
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
