import AsyncStorage from '@react-native-async-storage/async-storage';
import { APP_CONFIG } from '@/config/appConfig';
import { NewsComment } from '@/types/news';
import { NewsShort, NewsShortCategory, ShortFeedMixMode } from '@/types/shorts';
import { NtodayApiService, formatRelativeTime } from './ntodayApiService';
import { StorageService } from './storageService';

const API_V1_BASE = `${APP_CONFIG.apiBaseUrl.replace(/\/+$/, '')}/v1`;
const SHORTS_CACHE_KEY = '@ntoday_shorts_feed_cache_v1';
const SHORTS_SAVED_MAP_KEY = '@ntoday_saved_shorts_meta_v1';
const SHORTS_LIKED_KEY = '@ntoday_liked_shorts_v1';
const REQUEST_TIMEOUT_MS = 10000;
const isServer = typeof window === 'undefined';

export const DEFAULT_NEWS_SHORT_CATEGORIES: NewsShortCategory[] = [
  { id: 'all', name: 'All News', name_te: 'అన్నీ', slug: 'all', sort_order: 0 },
  { id: '1', name: 'Breaking News', name_te: 'బ్రేకింగ్ న్యూస్', slug: 'breaking', sort_order: 1 },
  { id: '2', name: 'Telangana', name_te: 'తెలంగాణ', slug: 'telangana', sort_order: 2 },
  { id: '3', name: 'Andhra Pradesh', name_te: 'ఆంధ్రప్రదేశ్', slug: 'andhra-pradesh', sort_order: 3 },
  { id: '4', name: 'National', name_te: 'జాతీయం', slug: 'national', sort_order: 4 },
  { id: '5', name: 'Politics', name_te: 'రాజకీయాలు', slug: 'politics', sort_order: 5 },
  { id: '6', name: 'Government', name_te: 'ప్రభుత్వం', slug: 'government', sort_order: 6 },
  { id: '7', name: 'Crime & Police', name_te: 'క్రైమ్ & పోలీస్', slug: 'crime-police', sort_order: 7 },
  { id: '8', name: 'Public Safety', name_te: 'ప్రజా భద్రత', slug: 'public-safety', sort_order: 8 },
];

/**
 * Sample-only fallback used strictly when backend & offline cache are unreachable.
 * Always visibly tagged `isSample: true` so readers never confuse sample content with live news.
 */
const OFFLINE_SAMPLE_SHORTS: NewsShort[] = [
  {
    id: 'sample-short-1',
    title: 'Sample Bulletin: Hyderabad Civic Traffic & Monsoon Readiness Update',
    description: 'Sample development bulletin demonstrating News Shorts vertical playback when offline.',
    sourcePlatform: 'youtube',
    contentType: 'embed',
    originalUrl: 'https://www.youtube.com/watch?v=nUoyl9Z0MeQ',
    embedUrl: 'https://www.youtube.com/embed/nUoyl9Z0MeQ?enablejsapi=1&playsinline=1&rel=0&modestbranding=1&cc_load_policy=1',
    providerVideoId: 'nUoyl9Z0MeQ',
    thumbnailUrl: 'https://i.ytimg.com/vi/nUoyl9Z0MeQ/hqdefault.jpg',
    durationSeconds: 45,
    publisherName: 'NTODAY NEWS Official',
    publisherVerificationStatus: 'verified',
    attribution: 'NTODAY NEWS (Sample Offline Bulletin)',
    categoryName: 'Telangana',
    categoryNameTe: 'తెలంగాణ',
    categorySlug: 'telangana',
    language: 'te',
    region: 'telangana',
    eventLocation: 'Hyderabad',
    isBreaking: false,
    isSample: true,
    licenseStatus: 'permitted_embed',
    viewsCount: 0,
    likesCount: 0,
    bookmarksCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    isLiked: false,
    isBookmarked: false,
    publishedAt: new Date().toISOString(),
    timeAgo: 'Sample',
  },
];

function mapRawShort(raw: Record<string, any>): NewsShort {
  const pubAt = raw.published_at || raw.created_at || null;
  return {
    id: String(raw.id),
    title: String(raw.title || ''),
    description: String(raw.description || ''),
    sourcePlatform: (raw.source_platform || 'youtube') as NewsShort['sourcePlatform'],
    contentType: (raw.content_type || 'embed') as NewsShort['contentType'],
    originalUrl: String(raw.original_url || ''),
    embedUrl: raw.embed_url ? String(raw.embed_url) : null,
    providerVideoId: raw.provider_video_id ? String(raw.provider_video_id) : null,
    hostedVideoId: raw.hosted_video_id ? String(raw.hosted_video_id) : null,
    playbackUrl: raw.playback_url ? String(raw.playback_url) : null,
    thumbnailUrl: raw.thumbnail_url ? String(raw.thumbnail_url) : null,
    captionsUrl: raw.captions_url ? String(raw.captions_url) : null,
    durationSeconds: Number(raw.duration_seconds ?? 0),
    publisherId: raw.publisher_id ? String(raw.publisher_id) : null,
    publisherName: String(raw.publisher_name || raw.attribution || 'NTODAY NEWS'),
    publisherVerificationStatus: raw.publisher_verification_status || 'verified',
    publisherUrl: raw.publisher_url ? String(raw.publisher_url) : null,
    attribution: String(raw.attribution || raw.publisher_name || 'NTODAY NEWS'),
    categoryId: raw.category_id ? String(raw.category_id) : null,
    categoryName: String(raw.category_name || 'Breaking News'),
    categoryNameTe: String(raw.category_name_te || raw.category_name || 'బ్రేకింగ్ న్యూస్'),
    categorySlug: String(raw.category_slug || 'breaking'),
    language: String(raw.language || 'te'),
    region: String(raw.region || 'india'),
    eventLocation: String(raw.event_location || 'India'),
    isBreaking: Boolean(raw.is_breaking),
    isSample: Boolean(raw.is_sample),
    licenseStatus: String(raw.license_status || 'permitted_embed'),
    viewsCount: Number(raw.views_count ?? 0),
    likesCount: Number(raw.likes_count ?? 0),
    bookmarksCount: Number(raw.bookmarks_count ?? 0),
    commentsCount: Number(raw.comments_count ?? 0),
    sharesCount: Number(raw.shares_count ?? 0),
    isLiked: Boolean(raw.is_liked),
    isBookmarked: Boolean(raw.is_bookmarked),
    publishedAt: pubAt ? String(pubAt) : null,
    timeAgo: formatRelativeTime(pubAt),
    tnifaScore: raw.tnifa_score !== undefined && raw.tnifa_score !== null ? Number(raw.tnifa_score) : null,
  };
}

function classifyFallbackRegion(text: string): { region: string; location: string; catName: string; catTe: string; slug: string } {
  const lower = text.toLowerCase();
  if (lower.includes('ఢిల్లీ') || lower.includes('delhi') || lower.includes('parliament') || lower.includes('భారత్')) {
    return { region: 'india', location: 'New Delhi', catName: 'National', catTe: 'జాతీయం', slug: 'national' };
  }
  if (lower.includes('అమరావతి') || lower.includes('విజయవాడ') || lower.includes('ఆంధ్ర') || lower.includes('టీడీపీ') || lower.includes('పవన్') || lower.includes('చంద్రబాబు') || lower.includes('పుంగనూరు') || lower.includes('రాయచోటి') || lower.includes('andhra') || lower.includes('vijayawada')) {
    return { region: 'andhra-pradesh', location: 'Andhra Pradesh', catName: 'Andhra Pradesh', catTe: 'ఆంధ్రప్రదేశ్', slug: 'andhra-pradesh' };
  }
  if (lower.includes('పోలీస') || lower.includes('కేసు') || lower.includes('అరెస్ట్') || lower.includes('crime') || lower.includes('police')) {
    return { region: 'telangana', location: 'Telangana', catName: 'Crime & Police', catTe: 'క్రైమ్ & పోలీస్', slug: 'crime-police' };
  }
  return { region: 'telangana', location: 'Hyderabad', catName: 'Telangana', catTe: 'తెలంగాణ', slug: 'telangana' };
}

async function fetchJsonWithTimeout<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = setTimeout(() => {
    try {
      controller?.abort();
    } catch {
      // Ignore abort cleanup error
    }
  }, REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      ...init,
      ...(controller ? { signal: controller.signal } : {}),
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers || {}),
      },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (data && typeof data.message === 'string' && data.message) || `HTTP ${res.status}`;
      const err: Error & { status?: number } = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export const ShortsService = {
  async fetchCategories(): Promise<NewsShortCategory[]> {
    try {
      const res = await fetchJsonWithTimeout<{ status: boolean; categories?: NewsShortCategory[] }>(
        `${API_V1_BASE}/shorts/categories`
      );
      if (res.status && Array.isArray(res.categories) && res.categories.length > 0) {
        return [DEFAULT_NEWS_SHORT_CATEGORIES[0], ...res.categories];
      }
    } catch {
      // Fall back cleanly to approved news-only taxonomy
    }
    return DEFAULT_NEWS_SHORT_CATEGORIES;
  },

  async fetchShortsFeed(params: {
    page?: number;
    limit?: number;
    category?: string;
    region?: string;
    language?: string;
    mix?: ShortFeedMixMode;
  } = {}): Promise<{ shorts: NewsShort[]; hasMore: boolean; source: 'tnifa_api' | 'videos_fallback' | 'cache' | 'sample' }> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const category = params.category || 'all';
    const region = params.region || 'all';
    const language = params.language || 'all';
    const mix = params.mix || 'balanced';

    const [deviceId, prefs, savedIds, likedIds] = await Promise.all([
      StorageService.getDeviceId(),
      StorageService.getPreferences(),
      StorageService.getSavedShortIds(),
      ShortsService.getLocalLikedIds(),
    ]);

    const preferredRegions = (prefs.feed?.locations || ['telangana', 'andhra', 'india'])
      .map((r: string) => (r === 'andhra' ? 'andhra-pradesh' : r))
      .join(',');

    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        category,
        region,
        language,
        mix,
        device_id: deviceId,
        preferred_regions: preferredRegions,
      });
      const res = await fetchJsonWithTimeout<{
        status: boolean;
        shorts?: Record<string, any>[];
        has_more?: boolean;
      }>(`${API_V1_BASE}/shorts/feed?${qs.toString()}`);

      if (res.status && Array.isArray(res.shorts)) {
        const items = res.shorts.map((r) => {
          const mapped = mapRawShort(r);
          return {
            ...mapped,
            isBookmarked: mapped.isBookmarked || savedIds.includes(mapped.id),
            isLiked: mapped.isLiked || likedIds.includes(mapped.id),
          };
        });
        if (page === 1 && items.length > 0 && category === 'all') {
          ShortsService.saveCachedFeed(items).catch(() => {});
        }
        return { shorts: items, hasMore: Boolean(res.has_more), source: 'tnifa_api' };
      }
    } catch {
      // Fallback to live verified /api/v1/videos stream if /api/v1/shorts isn't deployed to cPanel yet
    }

    if (page === 1) {
      try {
        const vids = await NtodayApiService.fetchVideos();
        const combined: NewsShort[] = [];

        for (const av of vids.articleVideos || []) {
          if (!av.video_url) continue;
          const loc = classifyFallbackRegion(av.title || '');
          const sid = `art-${av.id}`;
          combined.push({
            id: sid,
            title: av.title,
            description: 'NTODAY NEWS official video report.',
            sourcePlatform: av.video_url.includes('youtube') || av.video_url.includes('youtu.be') ? 'youtube' : 'uploaded',
            contentType: av.video_url.includes('.mp4') || av.video_url.includes('.m3u8') ? 'hosted' : 'embed',
            originalUrl: av.video_url,
            playbackUrl: av.video_url.includes('.mp4') || av.video_url.includes('.m3u8') ? av.video_url : null,
            thumbnailUrl: av.thumbnail_url,
            durationSeconds: 60,
            publisherName: 'NTODAY NEWS Official',
            publisherVerificationStatus: 'verified',
            attribution: 'NTODAY NEWS Official',
            categoryName: loc.catName,
            categoryNameTe: loc.catTe,
            categorySlug: loc.slug,
            language: 'te',
            region: loc.region,
            eventLocation: loc.location,
            isBreaking: false,
            isSample: false,
            licenseStatus: 'owned',
            viewsCount: Number(av.view_count ?? 0),
            likesCount: Number(av.likes_count ?? 0),
            bookmarksCount: 0,
            commentsCount: 0,
            sharesCount: 0,
            isLiked: likedIds.includes(sid),
            isBookmarked: savedIds.includes(sid),
            publishedAt: av.published_at || null,
            timeAgo: formatRelativeTime(av.published_at),
          });
        }

        for (const yt of vids.youtubeVideos || []) {
          if (!yt.video_id) continue;
          const loc = classifyFallbackRegion(yt.title || '');
          const sid = `yt-${yt.video_id}`;
          combined.push({
            id: sid,
            title: yt.title,
            description: 'NTODAY NEWS verified YouTube bulletin.',
            sourcePlatform: 'youtube',
            contentType: 'embed',
            originalUrl: yt.link || `https://www.youtube.com/watch?v=${yt.video_id}`,
            embedUrl: `https://www.youtube.com/embed/${yt.video_id}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1&cc_load_policy=1`,
            providerVideoId: yt.video_id,
            thumbnailUrl: `https://i.ytimg.com/vi/${yt.video_id}/hqdefault.jpg`,
            durationSeconds: 60,
            publisherName: 'NTODAY NEWS Official',
            publisherVerificationStatus: 'verified',
            publisherUrl: 'https://youtube.com/@ntodaynews',
            attribution: 'YouTube • @NTODAYNEWS',
            categoryName: loc.catName,
            categoryNameTe: loc.catTe,
            categorySlug: loc.slug,
            language: 'te',
            region: loc.region,
            eventLocation: loc.location,
            isBreaking: (yt.title || '').includes('🔴') || (yt.title || '').toLowerCase().includes('breaking'),
            isSample: false,
            licenseStatus: 'permitted_embed',
            viewsCount: 0,
            likesCount: 0,
            bookmarksCount: 0,
            commentsCount: 0,
            sharesCount: 0,
            isLiked: likedIds.includes(sid),
            isBookmarked: savedIds.includes(sid),
            publishedAt: null,
            timeAgo: 'Latest',
          });
        }

        const filtered = combined.filter((item) => {
          if (category !== 'all' && item.categorySlug !== category && item.region !== category) return false;
          if (region !== 'all' && item.region !== region) return false;
          return true;
        });

        if (filtered.length > 0) {
          if (category === 'all') {
            ShortsService.saveCachedFeed(combined).catch(() => {});
          }
          return { shorts: filtered, hasMore: false, source: 'videos_fallback' };
        }
      } catch {
        // Proceed to local cache / offline sample fallback
      }
    }

    const cached = await ShortsService.getCachedFeed();
    if (cached.length > 0 && page === 1) {
      const filteredCache = category === 'all' ? cached : cached.filter((s) => s.categorySlug === category || s.region === category);
      return { shorts: filteredCache, hasMore: false, source: 'cache' };
    }

    if (page === 1 && category === 'all') {
      return { shorts: OFFLINE_SAMPLE_SHORTS, hasMore: false, source: 'sample' };
    }

    return { shorts: [], hasMore: false, source: 'cache' };
  },

  async trackViewEvent(
    shortId: string,
    payload: { eventType: 'impression' | 'play' | 'progress' | 'skip'; watchDuration?: number; completionPercentage?: number }
  ): Promise<void> {
    if (!/^\d+$/.test(shortId)) return;
    try {
      const deviceId = await StorageService.getDeviceId();
      await fetchJsonWithTimeout(`${API_V1_BASE}/shorts/${encodeURIComponent(shortId)}/view`, {
        method: 'POST',
        body: JSON.stringify({
          device_id: deviceId,
          event_type: payload.eventType,
          watch_duration: payload.watchDuration ?? 0,
          completion_percentage: payload.completionPercentage ?? 0,
        }),
      });
    } catch {
      // Telemetry is best-effort and never interrupts playback
    }
  },

  async toggleLike(shortId: string, currentLiked: boolean): Promise<{ isLiked: boolean; likesCount?: number }> {
    const nextLiked = !currentLiked;
    await ShortsService.setLocalLiked(shortId, nextLiked);
    if (/^\d+$/.test(shortId)) {
      try {
        const deviceId = await StorageService.getDeviceId();
        const res = await fetchJsonWithTimeout<{ status: boolean; is_liked: boolean; likes_count: number }>(
          `${API_V1_BASE}/shorts/${encodeURIComponent(shortId)}/like`,
          {
            method: nextLiked ? 'POST' : 'DELETE',
            body: JSON.stringify({ device_id: deviceId, liked: nextLiked }),
          }
        );
        if (res.status) {
          return { isLiked: Boolean(res.is_liked), likesCount: Number(res.likes_count ?? 0) };
        }
      } catch {
        // Retain optimistic local state
      }
    }
    return { isLiked: nextLiked };
  },

  async toggleBookmark(short: NewsShort): Promise<{ isBookmarked: boolean; bookmarksCount?: number }> {
    const existingIds = await StorageService.getSavedShortIds();
    const isCurrentlySaved = existingIds.includes(short.id);
    const nextSaved = !isCurrentlySaved;
    const updatedIds = nextSaved ? [short.id, ...existingIds] : existingIds.filter((id) => id !== short.id);
    await StorageService.setSavedShortIds(Array.from(new Set(updatedIds)));
    await ShortsService.persistSavedShortMeta(short, nextSaved);

    if (/^\d+$/.test(short.id)) {
      try {
        const deviceId = await StorageService.getDeviceId();
        const res = await fetchJsonWithTimeout<{ status: boolean; is_bookmarked: boolean; bookmarks_count: number }>(
          `${API_V1_BASE}/shorts/${encodeURIComponent(short.id)}/bookmark`,
          {
            method: nextSaved ? 'POST' : 'DELETE',
            body: JSON.stringify({ device_id: deviceId, bookmarked: nextSaved }),
          }
        );
        if (res.status) {
          return { isBookmarked: Boolean(res.is_bookmarked), bookmarksCount: Number(res.bookmarks_count ?? 0) };
        }
      } catch {
        // Keep local bookmark cleanly
      }
    }
    return { isBookmarked: nextSaved };
  },

  async recordShare(shortId: string): Promise<void> {
    if (!/^\d+$/.test(shortId)) return;
    try {
      await fetchJsonWithTimeout(`${API_V1_BASE}/shorts/${encodeURIComponent(shortId)}/share`, { method: 'POST' });
    } catch {
      // Ignore transient share telemetry failure
    }
  },

  async reportShort(shortId: string, reason: string, details: string): Promise<{ success: boolean; message: string }> {
    if (!/^\d+$/.test(shortId)) {
      return { success: true, message: 'Feedback logged for editorial moderation.' };
    }
    try {
      const deviceId = await StorageService.getDeviceId();
      const res = await fetchJsonWithTimeout<{ status: boolean; message?: string }>(
        `${API_V1_BASE}/shorts/${encodeURIComponent(shortId)}/report`,
        {
          method: 'POST',
          body: JSON.stringify({ device_id: deviceId, reason, details }),
        }
      );
      return {
        success: Boolean(res.status),
        message: res.message || 'Submitted to editorial review.',
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Could not submit report.' };
    }
  },

  async fetchComments(shortId: string): Promise<NewsComment[]> {
    if (!/^\d+$/.test(shortId)) return [];
    const res = await fetchJsonWithTimeout<{ status: boolean; comments?: any[] }>(
      `${API_V1_BASE}/shorts/${encodeURIComponent(shortId)}/comments`
    );
    return (res.comments || []).map((c) => ({
      id: String(c.id),
      userName: String(c.user_name || 'Reader'),
      text: String(c.comment_text || c.text || ''),
      timeAgo: formatRelativeTime(c.created_at),
      likesCount: 0,
    }));
  },

  async addComment(shortId: string, userName: string, text: string): Promise<NewsComment> {
    if (!/^\d+$/.test(shortId)) {
      return {
        id: `local-${Date.now()}`,
        userName,
        text,
        timeAgo: 'Just now',
        likesCount: 0,
      };
    }
    const deviceId = await StorageService.getDeviceId();
    const res = await fetchJsonWithTimeout<{ status: boolean; comment?: any }>(
      `${API_V1_BASE}/shorts/${encodeURIComponent(shortId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ device_id: deviceId, user_name: userName, text }),
      }
    );
    const c = res.comment || {};
    return {
      id: String(c.id || Date.now()),
      userName: String(c.user_name || userName),
      text: String(c.text || text),
      timeAgo: 'Just now',
      likesCount: 0,
    };
  },

  async getSavedShortsMetaList(): Promise<NewsShort[]> {
    if (isServer) return [];
    try {
      const [ids, rawMap] = await Promise.all([
        StorageService.getSavedShortIds(),
        AsyncStorage.getItem(SHORTS_SAVED_MAP_KEY),
      ]);
      const parsed: Record<string, NewsShort> = rawMap ? JSON.parse(rawMap) : {};
      return ids.map((id) => parsed[id]).filter(Boolean);
    } catch {
      return [];
    }
  },

  async persistSavedShortMeta(short: NewsShort, saved: boolean): Promise<void> {
    if (isServer) return;
    try {
      const raw = await AsyncStorage.getItem(SHORTS_SAVED_MAP_KEY);
      const map: Record<string, NewsShort> = raw ? JSON.parse(raw) : {};
      if (saved) {
        map[short.id] = { ...short, isBookmarked: true };
      } else {
        delete map[short.id];
      }
      await AsyncStorage.setItem(SHORTS_SAVED_MAP_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage error
    }
  },

  async getCachedFeed(): Promise<NewsShort[]> {
    if (isServer) return [];
    try {
      const raw = await AsyncStorage.getItem(SHORTS_CACHE_KEY);
      return raw ? (JSON.parse(raw) as NewsShort[]) : [];
    } catch {
      return [];
    }
  },

  async saveCachedFeed(items: NewsShort[]): Promise<void> {
    if (isServer) return;
    try {
      await AsyncStorage.setItem(SHORTS_CACHE_KEY, JSON.stringify(items.slice(0, 25)));
    } catch {
      // Ignore cache failure
    }
  },

  async getLocalLikedIds(): Promise<string[]> {
    if (isServer) return [];
    try {
      const raw = await AsyncStorage.getItem(SHORTS_LIKED_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  },

  async setLocalLiked(shortId: string, liked: boolean): Promise<void> {
    if (isServer) return;
    try {
      const current = await ShortsService.getLocalLikedIds();
      const updated = liked ? Array.from(new Set([...current, shortId])) : current.filter((id) => id !== shortId);
      await AsyncStorage.setItem(SHORTS_LIKED_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage failure
    }
  },
};
