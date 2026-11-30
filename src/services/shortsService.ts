import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { APP_CONFIG } from '@/config/appConfig';
import { NewsComment } from '@/types/news';
import {
  NewsShort,
  NewsShortCategory,
  RejectedShortLog,
  ShortFeedMixMode,
  ShortsDiagnosticsSnapshot,
  ShortVideoPlatform,
} from '@/types/shorts';
import { isNativeWebViewAvailable } from '@/components/shorts/players/webViewAvailability';
import { FacebookDiscoveryProvider } from './discovery/FacebookDiscoveryProvider';
import { InstagramDiscoveryProvider } from './discovery/InstagramDiscoveryProvider';
import {
  SHORTS_NEWS_CATEGORIES,
  classifyShortCandidate,
  rankAndDiversifyShorts,
} from './discovery/shortsClassifierTnifa';
import { XDiscoveryProvider } from './discovery/XDiscoveryProvider';
import { formatRelativeTime } from './ntodayApiService';
import { ShortsLocalDb } from './shortsLocalDb';
import { StorageService } from './storageService';

const API_V1_BASE = `${APP_CONFIG.apiBaseUrl.replace(/\/+$/, '')}/v1`;
const SHORTS_SAVED_MAP_KEY = '@ntoday_saved_shorts_meta_v2';
const REQUEST_TIMEOUT_MS = 10000;
const isServer = typeof window === 'undefined';

function resolvePlaybackType(platform: ShortVideoPlatform, contentType: 'embed' | 'hosted'): NewsShort['playbackType'] {
  if (contentType === 'hosted') return 'hosted_video';
  if (platform === 'facebook') return 'facebook_embed';
  if (platform === 'x') return 'x_embed';
  return 'instagram_embed';
}

function mapBackendShort(raw: Record<string, any>): NewsShort {
  const pubAt = raw.published_at || raw.created_at || null;
  const platform = (raw.source_platform || 'instagram') as ShortVideoPlatform;
  const contentType = (raw.content_type || 'embed') as 'embed' | 'hosted';
  return {
    id: String(raw.id),
    title: String(raw.title || ''),
    description: String(raw.description || ''),
    sourcePlatform: platform,
    contentType,
    playbackType: resolvePlaybackType(platform, contentType),
    originalUrl: String(raw.original_url || ''),
    embedUrl: raw.embed_url ? String(raw.embed_url) : null,
    providerVideoId: raw.provider_video_id ? String(raw.provider_video_id) : null,
    hostedVideoId: raw.hosted_video_id ? String(raw.hosted_video_id) : null,
    playbackUrl: raw.playback_url ? String(raw.playback_url) : null,
    thumbnailUrl: raw.thumbnail_url ? String(raw.thumbnail_url) : null,
    captionsUrl: raw.captions_url ? String(raw.captions_url) : null,
    durationSeconds: Number(raw.duration_seconds ?? 0),
    publisherId: raw.publisher_id ? String(raw.publisher_id) : null,
    publisherName: String(raw.publisher_name || ''),
    publisherVerificationStatus: raw.publisher_verification_status || '',
    publisherUrl: raw.publisher_url ? String(raw.publisher_url) : null,
    attribution: String(raw.attribution || raw.publisher_name || ''),
    categoryId: raw.category_id ? String(raw.category_id) : null,
    categoryName: String(raw.category_name || ''),
    categoryNameTe: String(raw.category_name_te || raw.category_name || ''),
    categorySlug: String(raw.category_slug || ''),
    language: String(raw.language || 'te'),
    region: String(raw.region || ''),
    eventLocation: String(raw.event_location || ''),
    moderationStatus: 'approved',
    rightsStatus: (raw.license_status || 'permitted_embed') as NewsShort['rightsStatus'],
    discoverySource: (raw.discovery_source || 'auto_api') as NewsShort['discoverySource'],
    licenseStatus: String(raw.license_status || 'permitted_embed'),
    isBreaking: Boolean(raw.is_breaking),
    isSample: false,
    viewsCount: Number(raw.views_count ?? 0),
    likesCount: Number(raw.likes_count ?? 0),
    bookmarksCount: Number(raw.bookmarks_count ?? 0),
    commentsCount: Number(raw.comments_count ?? 0),
    sharesCount: Number(raw.shares_count ?? 0),
    isLiked: Boolean(raw.is_liked),
    isBookmarked: Boolean(raw.is_bookmarked),
    publishedAt: pubAt ? String(pubAt) : null,
    createdAt: raw.created_at ? String(raw.created_at) : null,
    timeAgo: pubAt ? formatRelativeTime(pubAt) : '',
    tnifaScore: raw.tnifa_score !== undefined && raw.tnifa_score !== null ? Number(raw.tnifa_score) : null,
  };
}

async function fetchJsonWithTimeout<T>(url: string, init?: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = setTimeout(() => {
    try {
      controller?.abort();
    } catch {
      // Ignore abort error
    }
  }, timeoutMs);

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
        return [SHORTS_NEWS_CATEGORIES[0], ...res.categories];
      }
    } catch {
      // Use full 12-category news taxonomy cleanly
    }
    return SHORTS_NEWS_CATEGORIES;
  },

  /**
   * Run multi-platform discovery across Instagram, Facebook, and X into the local Expo DB.
   */
  async syncLocalDiscoveryEngine(): Promise<{
    discoveredCount: number;
    rejectedLogs: RejectedShortLog[];
    providerErrors: Record<string, string[]>;
  }> {
    const [publishers, keywords] = await Promise.all([
      ShortsLocalDb.getPublishers(),
      ShortsLocalDb.getKeywords(),
    ]);

    const providers = [
      InstagramDiscoveryProvider,
      FacebookDiscoveryProvider,
      XDiscoveryProvider,
    ];

    const outputs = await Promise.all(providers.map((p) => p.discover(publishers, keywords)));
    const allCandidates: NewsShort[] = [];
    const providerErrors: Record<string, string[]> = {};

    for (const out of outputs) {
      providerErrors[out.platform] = out.errors;
      allCandidates.push(...out.candidates);
    }

    if (allCandidates.length > 0) {
      await ShortsLocalDb.upsertVideos(allCandidates);
    }

    const stored = await ShortsLocalDb.getVideos();
    const { rejectedLogs } = rankAndDiversifyShorts(stored, {
      publishers,
      keywords,
      preferredRegions: ['telangana', 'andhra-pradesh', 'india'],
      preferredLanguage: 'te',
    });

    await ShortsLocalDb.updateDiagMeta({
      lastDiscoveryAt: new Date().toISOString(),
      rejectedReasons: rejectedLogs.slice(0, 25),
      providerErrors,
    });

    return {
      discoveredCount: allCandidates.length,
      rejectedLogs,
      providerErrors,
    };
  },

  /**
   * Unified 3-Platform News Shorts Feed (Facebook + Instagram + X + Hosted).
   * Uses live ntodaynews.com backend if deployed, or seamlessly runs the Local Expo DB + TNIFA Aggregator.
   */
  async fetchShortsFeed(params: {
    page?: number;
    limit?: number;
    category?: string;
    region?: string;
    language?: string;
    mix?: ShortFeedMixMode;
    forceDiscovery?: boolean;
  } = {}): Promise<{
    shorts: NewsShort[];
    hasMore: boolean;
    source: 'backend_api' | 'local_expo_db';
  }> {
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
      ShortsLocalDb.getLikedIds(),
    ]);

    const preferredRegions = (prefs.feed?.locations || ['telangana', 'andhra', 'india']).map((r: string) =>
      r === 'andhra' ? 'andhra-pradesh' : r
    );

    // 1. Primary: Check real production backend `/api/v1/shorts/feed` when deployed on ntodaynews.com
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        category,
        region,
        language,
        mix,
        device_id: deviceId,
        preferred_regions: preferredRegions.join(','),
      });
      const res = await fetchJsonWithTimeout<{
        status: boolean;
        shorts?: Record<string, any>[];
        has_more?: boolean;
      }>(`${API_V1_BASE}/shorts/feed?${qs.toString()}`, undefined, 2500);

      if (res.status && Array.isArray(res.shorts) && res.shorts.length > 0) {
        const items = res.shorts
          .filter((r) => String(r?.source_platform || '').toLowerCase() !== 'youtube')
          .map((r) => {
            const mapped = mapBackendShort(r);
            return {
              ...mapped,
              isBookmarked: mapped.isBookmarked || savedIds.includes(mapped.id),
              isLiked: mapped.isLiked || likedIds.includes(mapped.id),
            };
          });
        if (items.length > 0) {
          return { shorts: items, hasMore: Boolean(res.has_more), source: 'backend_api' };
        }
      }
    } catch {
      // Backend /api/v1/shorts not available — proceed cleanly to Local Expo DB + 3-Provider Discovery
    }

    // 2. Local Expo Database + 3-Platform Discovery (Facebook, Instagram, X) + TNIFA Ranking
    let [storedVideos, diagMeta, publishers, keywords, weights, seenIds] = await Promise.all([
      ShortsLocalDb.getVideos(),
      ShortsLocalDb.getDiagMeta(),
      ShortsLocalDb.getPublishers(),
      ShortsLocalDb.getKeywords(),
      ShortsLocalDb.getTnifaWeights(),
      ShortsLocalDb.getSeenVideoIds(),
    ]);

    const lastSyncMs = diagMeta.lastDiscoveryAt ? Date.parse(diagMeta.lastDiscoveryAt) : 0;
    const isStale = !lastSyncMs || Date.now() - lastSyncMs > 15 * 60 * 1000;
    const uniquePubsCount = new Set(storedVideos.map((v) => v.publisherName)).size;

    if (params.forceDiscovery || (page === 1 && (storedVideos.length < 6 || uniquePubsCount <= 1 || isStale))) {
      await ShortsService.syncLocalDiscoveryEngine();
      storedVideos = await ShortsLocalDb.getVideos();
    }

    // Filter by optional category/region/language before pagination
    const { ranked } = rankAndDiversifyShorts(storedVideos, {
      publishers,
      keywords,
      preferredRegions,
      preferredLanguage: prefs.feed?.categories ? 'te' : 'te',
      weights,
      mix,
      seenIds,
    });

    const filtered = ranked.filter((item) => {
      if (category !== 'all' && item.categorySlug !== category && item.region !== category) return false;
      if (region !== 'all' && item.region !== region) return false;
      if (language !== 'all' && item.language !== language) return false;
      return true;
    });

    const offset = (page - 1) * limit;
    const pageItems = filtered.slice(offset, offset + limit).map((s) => ({
      ...s,
      isLiked: s.isLiked || likedIds.includes(s.id),
      isBookmarked: s.isBookmarked || savedIds.includes(s.id),
    }));

    return {
      shorts: pageItems,
      hasMore: offset + limit < filtered.length,
      source: 'local_expo_db',
    };
  },

  /**
   * Add a public video URL (Facebook Reel/Video, Instagram Reel, or X Status) directly into Local Expo DB.
   */
  async addManualVideoUrl(
    rawUrl: string,
    customTitle?: string,
    publisherName?: string
  ): Promise<{ success: boolean; candidate?: NewsShort; message: string }> {
    const trimmed = rawUrl.trim();
    let res: { valid: boolean; candidate?: NewsShort; error?: string };

    if (/instagram\.com/i.test(trimmed)) {
      res = await InstagramDiscoveryProvider.resolveUrl(trimmed);
    } else if (/facebook\.com|fb\.watch/i.test(trimmed)) {
      res = await FacebookDiscoveryProvider.resolveUrl(trimmed);
    } else if (/x\.com|twitter\.com/i.test(trimmed)) {
      res = await XDiscoveryProvider.resolveUrl(trimmed);
    } else if (/youtube\.com|youtu\.be/i.test(trimmed)) {
      res = {
        valid: false,
        error: 'YouTube Shorts are disabled. Only public Facebook, Instagram, and X URLs are allowed.',
      };
    } else {
      res = {
        valid: false,
        error: 'Unsupported URL. Paste a public Instagram Reel, Facebook Reel/Video, or X status URL.',
      };
    }

    if (!res.valid || !res.candidate) {
      return { success: false, message: res.error || 'Unsupported video URL.' };
    }

    const candidate: NewsShort = {
      ...res.candidate,
      title: customTitle?.trim() || res.candidate.title,
      publisherName: publisherName?.trim() || res.candidate.publisherName,
      attribution: publisherName?.trim() || res.candidate.attribution,
    };

    const keywords = await ShortsLocalDb.getKeywords();
    const cls = classifyShortCandidate(candidate, keywords, undefined, 25);
    const finalItem: NewsShort = {
      ...candidate,
      language: cls.language,
      region: cls.region,
      eventLocation: cls.eventLocation,
      categorySlug: cls.categorySlug,
      categoryName: cls.categoryName,
      categoryNameTe: cls.categoryNameTe,
      clusterKey: cls.clusterKey,
      moderationStatus: 'approved',
      discoverySource: 'admin_manual',
    };

    await ShortsLocalDb.addOrReplaceVideo(finalItem);
    return {
      success: true,
      candidate: finalItem,
      message: `Added ${finalItem.sourcePlatform.toUpperCase()} video (${finalItem.categoryName}). Open Shorts to play!`,
    };
  },

  async getDiagnosticsSnapshot(): Promise<ShortsDiagnosticsSnapshot> {
    const wv = isNativeWebViewAvailable();
    const [videos, diagMeta] = await Promise.all([
      ShortsLocalDb.getVideos(),
      ShortsLocalDb.getDiagMeta(),
    ]);

    const perPlatform: Record<string, number> = { instagram: 0, facebook: 0, x: 0 };
    let eligibleCount = 0;
    let pendingCount = 0;

    for (const v of videos) {
      perPlatform[v.sourcePlatform] = (perPlatform[v.sourcePlatform] || 0) + 1;
      if (v.moderationStatus === 'approved') eligibleCount++;
      else if (v.moderationStatus === 'pending_review') pendingCount++;
    }

    let backendStatus = 'Checking...';
    let sourceMode: ShortsDiagnosticsSnapshot['sourceMode'] = 'local_expo_db';
    try {
      const res = await fetchJsonWithTimeout<any>(`${API_V1_BASE}/shorts/diagnostics`);
      if (res?.status) {
        backendStatus = '200 OK — Website Backend API Active';
        sourceMode = 'backend_api';
      }
    } catch (err: any) {
      backendStatus = `${err?.message || 'HTTP 404'} (Backend /api/v1/shorts not deployed yet; Local Expo DB active for FB, IG, X)`;
    }

    const rawRv = Constants.expoConfig?.runtimeVersion;
    const runtimeVersionStr =
      typeof rawRv === 'string'
        ? rawRv
        : rawRv && typeof rawRv === 'object' && 'policy' in rawRv
        ? `${Constants.expoConfig?.version || '1.0.0'} (${String((rawRv as { policy?: string }).policy || 'appVersion')})`
        : Constants.expoConfig?.version || '1.0.0';

    return {
      sourceMode,
      backendStatus,
      webViewAvailable: wv.available,
      webViewMethod: wv.method,
      expoVideoAvailable: true,
      appVersion: Constants.expoConfig?.version || '1.0.0',
      runtimeVersion: runtimeVersionStr,
      lastDiscoveryAt: diagMeta.lastDiscoveryAt,
      discoveredPerPlatform: perPlatform,
      eligibleCount,
      pendingModerationCount: pendingCount,
      rejectedCount: (diagMeta.rejectedReasons || []).length,
      rejectedReasons: diagMeta.rejectedReasons || [],
      providers: [
        { ...InstagramDiscoveryProvider.getStatus(), lastError: (diagMeta.providerErrors?.instagram || [])[0] || null },
        { ...FacebookDiscoveryProvider.getStatus(), lastError: (diagMeta.providerErrors?.facebook || [])[0] || null },
        { ...XDiscoveryProvider.getStatus(), lastError: (diagMeta.providerErrors?.x || [])[0] || null },
      ],
      playerErrors: diagMeta.playerErrors || [],
    };
  },

  async trackViewEvent(
    shortId: string,
    payload: { eventType: 'impression' | 'play' | 'progress' | 'skip'; watchDuration?: number; completionPercentage?: number }
  ): Promise<void> {
    await ShortsLocalDb.addViewEvent(shortId, payload.eventType, payload.watchDuration ?? 0);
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
      // Telemetry never disrupts playback
    }
  },

  async toggleLike(shortId: string, currentLiked: boolean): Promise<{ isLiked: boolean; likesCount?: number }> {
    const nextLiked = !currentLiked;
    await ShortsLocalDb.setLiked(shortId, nextLiked);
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
        // Retain local state
      }
    }
    return { isLiked: nextLiked };
  },

  async toggleBookmark(short: NewsShort): Promise<{ isBookmarked: boolean; bookmarksCount?: number }> {
    const existingIds = await StorageService.getSavedShortIds();
    const nextSaved = !existingIds.includes(short.id);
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
        // Keep local bookmark
      }
    }
    return { isBookmarked: nextSaved };
  },

  async recordShare(shortId: string): Promise<void> {
    if (!/^\d+$/.test(shortId)) return;
    try {
      await fetchJsonWithTimeout(`${API_V1_BASE}/shorts/${encodeURIComponent(shortId)}/share`, { method: 'POST' });
    } catch {
      // Ignore transient share failure
    }
  },

  async reportShort(shortId: string, reason: string, details: string): Promise<{ success: boolean; message: string }> {
    await ShortsLocalDb.addReport(shortId, reason, details);
    if (!/^\d+$/.test(shortId)) {
      return { success: true, message: 'Reported and saved to local moderation log.' };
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
      return { success: Boolean(res.status), message: res.message || 'Submitted to editorial review.' };
    } catch (err: any) {
      return { success: true, message: `Saved locally (${err?.message || 'offline'}).` };
    }
  },

  async fetchComments(shortId: string): Promise<NewsComment[]> {
    if (/^\d+$/.test(shortId)) {
      try {
        const res = await fetchJsonWithTimeout<{ status: boolean; comments?: any[] }>(
          `${API_V1_BASE}/shorts/${encodeURIComponent(shortId)}/comments`
        );
        if (res.status && Array.isArray(res.comments)) {
          return res.comments.map((c) => ({
            id: String(c.id),
            userName: String(c.user_name || 'Reader'),
            text: String(c.comment_text || c.text || ''),
            timeAgo: formatRelativeTime(c.created_at),
            likesCount: 0,
          }));
        }
      } catch {
        // Fallback cleanly to local comments store
      }
    }
    return ShortsLocalDb.getComments(shortId);
  },

  async addComment(shortId: string, userName: string, text: string): Promise<NewsComment> {
    const localComment: NewsComment = {
      id: `cmt-${Date.now()}`,
      userName,
      text,
      timeAgo: 'Just now',
      likesCount: 0,
    };
    await ShortsLocalDb.addComment(shortId, localComment);

    if (/^\d+$/.test(shortId)) {
      try {
        const deviceId = await StorageService.getDeviceId();
        const res = await fetchJsonWithTimeout<{ status: boolean; comment?: any }>(
          `${API_V1_BASE}/shorts/${encodeURIComponent(shortId)}/comments`,
          {
            method: 'POST',
            body: JSON.stringify({ device_id: deviceId, user_name: userName, text }),
          }
        );
        if (res.comment) {
          return {
            id: String(res.comment.id),
            userName: String(res.comment.user_name || userName),
            text: String(res.comment.text || text),
            timeAgo: 'Just now',
            likesCount: 0,
          };
        }
      } catch {
        // Retained locally
      }
    }
    return localComment;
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
};
