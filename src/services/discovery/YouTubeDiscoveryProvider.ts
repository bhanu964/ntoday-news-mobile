import { formatRelativeTime } from '@/services/ntodayApiService';
import {
  NewsShort,
  ProviderStatusInfo,
  ShortDiscoveryKeyword,
  ShortPublisher,
} from '@/types/shorts';
import { ProviderDiscoverOutput, VideoDiscoveryProvider } from './types';

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseAtomEntries(xmlText: string, publisher: ShortPublisher): NewsShort[] {
  const entries: NewsShort[] = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
  let match: RegExpExecArray | null;

  while ((match = entryRegex.exec(xmlText)) !== null) {
    const block = match[1];
    const vidMatch = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i);
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const pubDateMatch = block.match(/<published>([^<]+)<\/published>/i);
    const descMatch = block.match(/<media:description>([\s\S]*?)<\/media:description>/i);

    const videoId = vidMatch?.[1]?.trim();
    const rawTitle = titleMatch?.[1] ? decodeXmlEntities(titleMatch[1].trim()) : '';
    if (!videoId || !rawTitle) continue;

    const publishedAt = pubDateMatch?.[1]?.trim() || new Date().toISOString();
    const description = descMatch?.[1] ? decodeXmlEntities(descMatch[1].trim()).slice(0, 260) : '';

    entries.push({
      id: `yt-${videoId}`,
      title: rawTitle,
      description,
      sourcePlatform: 'youtube',
      contentType: 'embed',
      playbackType: 'youtube_embed',
      originalUrl: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1&enablejsapi=1&rel=0&modestbranding=1`,
      providerVideoId: videoId,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      durationSeconds: 0,
      publisherId: publisher.id,
      publisherName: publisher.name,
      publisherVerificationStatus: publisher.verificationStatus,
      publisherUrl: publisher.officialAccountUrl,
      attribution: publisher.name,
      categoryName: '',
      categoryNameTe: '',
      categorySlug: publisher.categorySlug || 'breaking',
      language: publisher.language || 'te',
      region: publisher.region || 'india',
      eventLocation: '',
      moderationStatus: 'approved',
      rightsStatus: 'permitted_embed',
      discoverySource: 'channel_rss',
      licenseStatus: 'permitted_embed',
      isBreaking: rawTitle.includes('🔴') || /breaking/i.test(rawTitle),
      isSample: false,
      viewsCount: 0,
      likesCount: 0,
      bookmarksCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      isLiked: false,
      isBookmarked: false,
      publishedAt,
      createdAt: publishedAt,
      timeAgo: formatRelativeTime(publishedAt),
    });

    if (entries.length >= 4) break; // Keep per-channel sample bounded so feed stays diverse
  }

  return entries;
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl.trim());
    const host = url.hostname.toLowerCase();
    if (host.includes('youtu.be')) {
      const id = url.pathname.replace(/^\/+/, '').split('/')[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    const segMatch = url.pathname.match(/\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/);
    if (segMatch) return segMatch[1];
    const vParam = url.searchParams.get('v');
    return vParam && /^[A-Za-z0-9_-]{11}$/.test(vParam) ? vParam : null;
  } catch {
    return null;
  }
}

export const YouTubeDiscoveryProvider: VideoDiscoveryProvider = {
  platform: 'youtube',

  getStatus(): ProviderStatusInfo {
    const apiKey = process.env.EXPO_PUBLIC_YOUTUBE_DATA_API_KEY?.trim() || '';
    return {
      platform: 'youtube',
      connected: true,
      autoDiscovery: true,
      mode: apiKey
        ? 'YouTube Data API v3 multi-keyword search + multi-channel Atom RSS'
        : 'Multi-channel public Atom RSS across TV9, NTV, ABN, Sakshi, V6, ETV, 10TV, DD News & Intoday + official oEmbed',
      quotaNote: apiKey ? 'Data API key configured' : 'Using zero-quota public channel Atom RSS feeds',
    };
  },

  async discover(publishers: ShortPublisher[], keywords: ShortDiscoveryKeyword[]): Promise<ProviderDiscoverOutput> {
    const errors: string[] = [];
    const seenIds = new Set<string>();
    const candidates: NewsShort[] = [];

    // 1. Multi-keyword YouTube Data API v3 search when client public key is optionally supplied
    const apiKey = process.env.EXPO_PUBLIC_YOUTUBE_DATA_API_KEY?.trim() || '';
    if (apiKey) {
      const publishedAfter = new Date(Date.now() - 72 * 3600000).toISOString();
      const queries = keywords.filter((k) => k.isActive).slice(0, 3);
      for (const q of queries) {
        try {
          const url =
            `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true` +
            `&regionCode=IN&relevanceLanguage=${encodeURIComponent(q.language)}&videoDuration=short` +
            `&order=date&maxResults=6&publishedAfter=${encodeURIComponent(publishedAfter)}` +
            `&q=${encodeURIComponent(q.keyword)}&key=${encodeURIComponent(apiKey)}`;
          const res = await fetch(url);
          const data = await res.json();
          if (!res.ok || data?.error) {
            errors.push(data?.error?.message || `YouTube search failed for "${q.keyword}"`);
            continue;
          }
          for (const item of data.items || []) {
            const vidId = item?.id?.videoId;
            const sn = item?.snippet;
            if (!vidId || !sn || seenIds.has(vidId)) continue;
            seenIds.add(vidId);
            candidates.push({
              id: `yt-${vidId}`,
              title: String(sn.title || ''),
              description: String(sn.description || ''),
              sourcePlatform: 'youtube',
              contentType: 'embed',
              playbackType: 'youtube_embed',
              originalUrl: `https://www.youtube.com/watch?v=${vidId}`,
              embedUrl: `https://www.youtube.com/embed/${vidId}?autoplay=1&mute=1&playsinline=1&enablejsapi=1&rel=0&modestbranding=1`,
              providerVideoId: vidId,
              thumbnailUrl: sn.thumbnails?.high?.url || `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`,
              durationSeconds: 0,
              publisherName: String(sn.channelTitle || ''),
              attribution: String(sn.channelTitle || ''),
              categoryName: '',
              categoryNameTe: '',
              categorySlug: q.categoryHint || 'breaking',
              language: q.language,
              region: q.regionHint || 'india',
              eventLocation: '',
              moderationStatus: 'approved',
              rightsStatus: 'permitted_embed',
              discoverySource: 'auto_api',
              licenseStatus: 'permitted_embed',
              isBreaking: false,
              viewsCount: 0,
              likesCount: 0,
              bookmarksCount: 0,
              commentsCount: 0,
              sharesCount: 0,
              isLiked: false,
              isBookmarked: false,
              publishedAt: sn.publishedAt || new Date().toISOString(),
              createdAt: sn.publishedAt || new Date().toISOString(),
              timeAgo: formatRelativeTime(sn.publishedAt),
            });
          }
        } catch (err: any) {
          errors.push(err?.message || 'YouTube Data API network failure');
        }
      }
    }

    // 2. Multi-channel public Atom RSS across ALL active trusted news publishers (never Intoday-only!)
    const ytPubs = publishers.filter(
      (p) => p.platform === 'youtube' && p.isActive && Boolean(p.platformChannelId)
    );

    await Promise.all(
      ytPubs.map(async (pub) => {
        try {
          const cid = encodeURIComponent(pub.platformChannelId!.trim());
          const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
          const timer = setTimeout(() => controller?.abort(), 7000);
          const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${cid}`, {
            ...(controller ? { signal: controller.signal } : {}),
          });
          clearTimeout(timer);
          if (!res.ok) {
            errors.push(`${pub.name}: HTTP ${res.status}`);
            return;
          }
          const xmlText = await res.text();
          const parsed = parseAtomEntries(xmlText, pub);
          for (const entry of parsed) {
            if (entry.providerVideoId && !seenIds.has(entry.providerVideoId)) {
              seenIds.add(entry.providerVideoId);
              candidates.push(entry);
            }
          }
        } catch (err: any) {
          errors.push(`${pub.name}: ${err?.message || 'RSS fetch failed'}`);
        }
      })
    );

    return {
      platform: 'youtube',
      candidates,
      errors,
      quotaNote: `Queried ${ytPubs.length} public YouTube news channels`,
    };
  },

  async resolveUrl(rawUrl: string) {
    const vidId = extractYouTubeVideoId(rawUrl);
    if (!vidId) {
      return { valid: false, error: 'Invalid YouTube / YouTube Shorts URL.' };
    }
    const canonical = `https://www.youtube.com/watch?v=${vidId}`;
    let title = 'YouTube News Video';
    let authorName = '';
    let authorUrl = '';
    let thumb = `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`;

    try {
      const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(canonical)}`);
      if (res.ok) {
        const meta = await res.json();
        title = meta.title || title;
        authorName = meta.author_name || '';
        authorUrl = meta.author_url || '';
        thumb = meta.thumbnail_url || thumb;
      }
    } catch {
      // Proceed cleanly with canonical ID & thumbnail
    }

    const now = new Date().toISOString();
    return {
      valid: true,
      candidate: {
        id: `yt-${vidId}`,
        title,
        description: '',
        sourcePlatform: 'youtube',
        contentType: 'embed',
        playbackType: 'youtube_embed',
        originalUrl: canonical,
        embedUrl: `https://www.youtube.com/embed/${vidId}?autoplay=1&mute=1&playsinline=1&enablejsapi=1&rel=0&modestbranding=1`,
        providerVideoId: vidId,
        thumbnailUrl: thumb,
        durationSeconds: 0,
        publisherName: authorName,
        publisherUrl: authorUrl || null,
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
      },
    };
  },
};
