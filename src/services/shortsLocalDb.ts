import AsyncStorage from '@react-native-async-storage/async-storage';
import { NewsComment } from '@/types/news';
import {
  NewsShort,
  PlayerErrorLog,
  RejectedShortLog,
  ShortDiscoveryKeyword,
  ShortPublisher,
  TnifaWeights,
} from '@/types/shorts';
import { DEFAULT_TNIFA_WEIGHTS } from './discovery/shortsClassifierTnifa';

const DB_KEYS = {
  videos: '@ntoday_expo_db_shorts_v1',
  publishers: '@ntoday_expo_db_publishers_v1',
  keywords: '@ntoday_expo_db_keywords_v1',
  weights: '@ntoday_expo_db_tnifa_v1',
  likes: '@ntoday_expo_db_likes_v1',
  bookmarks: '@ntoday_saved_shorts_v1',
  comments: '@ntoday_expo_db_comments_v1',
  reports: '@ntoday_expo_db_reports_v1',
  views: '@ntoday_expo_db_views_v1',
  diagMeta: '@ntoday_expo_db_diag_v1',
} as const;

const isServer = typeof window === 'undefined';

/**
 * Verified public Telugu & Indian news sources for Facebook, Instagram, and X.
 */
export const DEFAULT_LOCAL_PUBLISHERS: ShortPublisher[] = [
  {
    id: 'pub-tv9-ig',
    name: 'TV9 Telugu (Instagram)',
    platform: 'instagram',
    officialAccountUrl: 'https://www.instagram.com/tv9telugu',
    region: 'telangana',
    language: 'te',
    categorySlug: 'breaking',
    trustLevel: 90,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-tv9-fb',
    name: 'TV9 Telugu (Facebook)',
    platform: 'facebook',
    officialAccountUrl: 'https://www.facebook.com/tv9telugu',
    region: 'telangana',
    language: 'te',
    categorySlug: 'breaking',
    trustLevel: 90,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-tv9-x',
    name: 'TV9 Telugu (X)',
    platform: 'x',
    officialAccountUrl: 'https://x.com/Tv9Telugu',
    platformChannelId: 'Tv9Telugu',
    region: 'telangana',
    language: 'te',
    categorySlug: 'breaking',
    trustLevel: 90,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-ntv-fb',
    name: 'NTV Telugu (Facebook)',
    platform: 'facebook',
    officialAccountUrl: 'https://www.facebook.com/NtvTeluguLive/',
    region: 'telangana',
    language: 'te',
    categorySlug: 'breaking',
    trustLevel: 90,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-ntv-x',
    name: 'NTV Telugu (X)',
    platform: 'x',
    officialAccountUrl: 'https://x.com/ntvtelugulive',
    platformChannelId: 'ntvtelugulive',
    region: 'telangana',
    language: 'te',
    categorySlug: 'breaking',
    trustLevel: 90,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-v6-ig',
    name: 'V6 News Telugu (Instagram)',
    platform: 'instagram',
    officialAccountUrl: 'https://www.instagram.com/v6newstelugu/',
    region: 'telangana',
    language: 'te',
    categorySlug: 'telangana',
    trustLevel: 89,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-v6-fb',
    name: 'V6 News Telugu (Facebook)',
    platform: 'facebook',
    officialAccountUrl: 'https://www.facebook.com/V6News.tv',
    region: 'telangana',
    language: 'te',
    categorySlug: 'telangana',
    trustLevel: 89,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-v6-x',
    name: 'V6 News Telugu (X)',
    platform: 'x',
    officialAccountUrl: 'https://x.com/V6News',
    platformChannelId: 'V6News',
    region: 'telangana',
    language: 'te',
    categorySlug: 'telangana',
    trustLevel: 89,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-abn-ig',
    name: 'ABN Telugu (Instagram)',
    platform: 'instagram',
    officialAccountUrl: 'https://www.instagram.com/abnajnews/',
    region: 'andhra-pradesh',
    language: 'te',
    categorySlug: 'andhra-pradesh',
    trustLevel: 88,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-abn-x',
    name: 'ABN Telugu (X)',
    platform: 'x',
    officialAccountUrl: 'https://x.com/abntelugutv',
    platformChannelId: 'abntelugutv',
    region: 'andhra-pradesh',
    language: 'te',
    categorySlug: 'andhra-pradesh',
    trustLevel: 88,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-sakshi-ig',
    name: 'Sakshi TV (Instagram)',
    platform: 'instagram',
    officialAccountUrl: 'https://www.instagram.com/sakshinews/',
    region: 'andhra-pradesh',
    language: 'te',
    categorySlug: 'andhra-pradesh',
    trustLevel: 88,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-sakshi-x',
    name: 'Sakshi TV (X)',
    platform: 'x',
    officialAccountUrl: 'https://x.com/sakshinews',
    platformChannelId: 'sakshinews',
    region: 'andhra-pradesh',
    language: 'te',
    categorySlug: 'andhra-pradesh',
    trustLevel: 88,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-dd-ig',
    name: 'DD News (Instagram)',
    platform: 'instagram',
    officialAccountUrl: 'https://www.instagram.com/ddnewsofficial/',
    region: 'india',
    language: 'en',
    categorySlug: 'national',
    trustLevel: 95,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-dd-x',
    name: 'DD News (X)',
    platform: 'x',
    officialAccountUrl: 'https://x.com/DDNewsLive',
    platformChannelId: 'DDNewsLive',
    region: 'india',
    language: 'en',
    categorySlug: 'national',
    trustLevel: 95,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-pib-ig',
    name: 'PIB India (Instagram)',
    platform: 'instagram',
    officialAccountUrl: 'https://www.instagram.com/pibindia/',
    region: 'india',
    language: 'en',
    categorySlug: 'government',
    trustLevel: 95,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-pib-x',
    name: 'PIB India (X)',
    platform: 'x',
    officialAccountUrl: 'https://x.com/PIB_India',
    platformChannelId: 'PIB_India',
    region: 'india',
    language: 'en',
    categorySlug: 'government',
    trustLevel: 95,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-intoday-ig',
    name: 'NTODAY Instagram',
    platform: 'instagram',
    officialAccountUrl: 'https://www.instagram.com/ntoday_news',
    region: 'telangana',
    language: 'te',
    categorySlug: 'breaking',
    trustLevel: 90,
    verificationStatus: 'verified',
    isActive: true,
  },
  {
    id: 'pub-intoday-fb',
    name: 'NTODAY Facebook',
    platform: 'facebook',
    officialAccountUrl: 'https://www.facebook.com/share/156vzUPBsQ/',
    region: 'telangana',
    language: 'te',
    categorySlug: 'breaking',
    trustLevel: 90,
    verificationStatus: 'verified',
    isActive: true,
  },
];

export const DEFAULT_LOCAL_KEYWORDS: ShortDiscoveryKeyword[] = [
  { id: 'kw1', keyword: 'Telangana breaking news Telugu', language: 'en', categoryHint: 'breaking', regionHint: 'telangana', isActive: true },
  { id: 'kw2', keyword: 'Hyderabad latest news Telugu', language: 'en', categoryHint: 'hyderabad', regionHint: 'telangana', isActive: true },
  { id: 'kw3', keyword: 'Andhra Pradesh breaking news', language: 'en', categoryHint: 'andhra-pradesh', regionHint: 'andhra-pradesh', isActive: true },
  { id: 'kw4', keyword: 'India breaking news today', language: 'en', categoryHint: 'national', regionHint: 'india', isActive: true },
  { id: 'kw5', keyword: 'తెలంగాణ వార్తలు', language: 'te', categoryHint: 'telangana', regionHint: 'telangana', isActive: true },
  { id: 'kw6', keyword: 'హైదరాబాద్ వార్తలు', language: 'te', categoryHint: 'hyderabad', regionHint: 'telangana', isActive: true },
  { id: 'kw7', keyword: 'ఆంధ్రప్రదేశ్ వార్తలు', language: 'te', categoryHint: 'andhra-pradesh', regionHint: 'andhra-pradesh', isActive: true },
  { id: 'kw8', keyword: 'ఏపీ న్యూస్', language: 'te', categoryHint: 'andhra-pradesh', regionHint: 'andhra-pradesh', isActive: true },
  { id: 'kw9', keyword: 'రాజకీయ వార్తలు', language: 'te', categoryHint: 'politics', regionHint: 'telangana', isActive: true },
  { id: 'kw10', keyword: 'క్రైమ్ న్యూస్', language: 'te', categoryHint: 'crime', regionHint: 'telangana', isActive: true },
  { id: 'kw11', keyword: 'తాజా వార్తలు', language: 'te', categoryHint: 'breaking', regionHint: 'india', isActive: true },
  { id: 'kw12', keyword: 'బ్రేకింగ్ న్యూస్', language: 'te', categoryHint: 'breaking', regionHint: 'india', isActive: true },
  { id: 'kw13', keyword: 'भारत समाचार', language: 'hi', categoryHint: 'national', regionHint: 'india', isActive: true },
  { id: 'kw14', keyword: 'ताजा खबर', language: 'hi', categoryHint: 'breaking', regionHint: 'india', isActive: true },
];

export interface LocalDiagRecord {
  lastDiscoveryAt: string | null;
  rejectedReasons: RejectedShortLog[];
  providerErrors: Record<string, string[]>;
  playerErrors: PlayerErrorLog[];
}

const DEFAULT_DIAG_META: LocalDiagRecord = {
  lastDiscoveryAt: null,
  rejectedReasons: [],
  providerErrors: {},
  playerErrors: [],
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  if (isServer) return fallback;
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  if (isServer) return;
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage error cleanly
  }
}

export const ShortsLocalDb = {
  async getVideos(): Promise<NewsShort[]> {
    const raw = await readJson<NewsShort[]>(DB_KEYS.videos, []);
    const filtered = raw.filter(
      (v) =>
        (v?.sourcePlatform as string) !== 'youtube' &&
        (v?.playbackType as string) !== 'youtube_embed',
    );
    if (filtered.length !== raw.length) {
      await writeJson(DB_KEYS.videos, filtered);
    }
    return filtered;
  },

  async upsertVideos(items: NewsShort[]): Promise<void> {
    const cleanItems = items.filter(
      (v) =>
        (v?.sourcePlatform as string) !== 'youtube' &&
        (v?.playbackType as string) !== 'youtube_embed',
    );
    const existing = await ShortsLocalDb.getVideos();
    const map = new Map<string, NewsShort>(existing.map((v) => [v.id, v]));
    for (const item of cleanItems) {
      const prev = map.get(item.id);
      map.set(item.id, prev ? { ...item, isLiked: prev.isLiked, isBookmarked: prev.isBookmarked, likesCount: Math.max(item.likesCount, prev.likesCount) } : item);
    }
    const merged = Array.from(map.values()).slice(0, 120);
    await writeJson(DB_KEYS.videos, merged);
  },

  async addOrReplaceVideo(video: NewsShort): Promise<void> {
    if ((video.sourcePlatform as string) === 'youtube' || (video.playbackType as string) === 'youtube_embed') {
      return;
    }
    const existing = await ShortsLocalDb.getVideos();
    const filtered = existing.filter((v) => v.id !== video.id && v.originalUrl !== video.originalUrl);
    await writeJson(DB_KEYS.videos, [video, ...filtered].slice(0, 120));
  },

  async getPublishers(): Promise<ShortPublisher[]> {
    const saved = await readJson<ShortPublisher[]>(DB_KEYS.publishers, []);
    const filtered = saved.filter((p) => (p?.platform as string) !== 'youtube');
    if (filtered.length > 0) {
      const existingIds = new Set(filtered.map((p) => p.id));
      const missingDefaults = DEFAULT_LOCAL_PUBLISHERS.filter((d) => !existingIds.has(d.id));
      const merged = missingDefaults.length > 0 ? [...filtered, ...missingDefaults] : filtered;
      if (merged.length !== saved.length || missingDefaults.length > 0) {
        await writeJson(DB_KEYS.publishers, merged);
      }
      return merged;
    }
    await writeJson(DB_KEYS.publishers, DEFAULT_LOCAL_PUBLISHERS);
    return DEFAULT_LOCAL_PUBLISHERS;
  },

  async addPublisher(pub: Omit<ShortPublisher, 'id'>): Promise<ShortPublisher[]> {
    const current = await ShortsLocalDb.getPublishers();
    const created: ShortPublisher = { ...pub, id: `pub-${Date.now()}` };
    const updated = [created, ...current];
    await writeJson(DB_KEYS.publishers, updated);
    return updated;
  },

  async togglePublisher(id: string): Promise<ShortPublisher[]> {
    const current = await ShortsLocalDb.getPublishers();
    const updated = current.map((p) => (p.id === id ? { ...p, isActive: !p.isActive } : p));
    await writeJson(DB_KEYS.publishers, updated);
    return updated;
  },

  async getKeywords(): Promise<ShortDiscoveryKeyword[]> {
    const saved = await readJson<ShortDiscoveryKeyword[]>(DB_KEYS.keywords, []);
    if (saved.length > 0) return saved;
    await writeJson(DB_KEYS.keywords, DEFAULT_LOCAL_KEYWORDS);
    return DEFAULT_LOCAL_KEYWORDS;
  },

  async addKeyword(kw: Omit<ShortDiscoveryKeyword, 'id'>): Promise<ShortDiscoveryKeyword[]> {
    const current = await ShortsLocalDb.getKeywords();
    const created: ShortDiscoveryKeyword = { ...kw, id: `kw-${Date.now()}` };
    const updated = [created, ...current];
    await writeJson(DB_KEYS.keywords, updated);
    return updated;
  },

  async getTnifaWeights(): Promise<TnifaWeights> {
    return readJson<TnifaWeights>(DB_KEYS.weights, DEFAULT_TNIFA_WEIGHTS);
  },

  async getLikedIds(): Promise<string[]> {
    return readJson<string[]>(DB_KEYS.likes, []);
  },

  async setLiked(id: string, liked: boolean): Promise<void> {
    const list = await ShortsLocalDb.getLikedIds();
    const next = liked ? Array.from(new Set([id, ...list])) : list.filter((x) => x !== id);
    await writeJson(DB_KEYS.likes, next);
  },

  async getComments(shortId: string): Promise<NewsComment[]> {
    const map = await readJson<Record<string, NewsComment[]>>(DB_KEYS.comments, {});
    return map[shortId] || [];
  },

  async addComment(shortId: string, comment: NewsComment): Promise<void> {
    const map = await readJson<Record<string, NewsComment[]>>(DB_KEYS.comments, {});
    map[shortId] = [comment, ...(map[shortId] || [])].slice(0, 50);
    await writeJson(DB_KEYS.comments, map);
  },

  async addViewEvent(shortId: string, eventType: string, watchDuration: number): Promise<void> {
    const map = await readJson<Record<string, { views: number; totalWatch: number }>>(DB_KEYS.views, {});
    const prev = map[shortId] || { views: 0, totalWatch: 0 };
    map[shortId] = {
      views: prev.views + (eventType === 'play' ? 1 : 0),
      totalWatch: prev.totalWatch + watchDuration,
    };
    await writeJson(DB_KEYS.views, map);
  },

  async getSeenVideoIds(): Promise<string[]> {
    const map = await readJson<Record<string, { views: number; totalWatch: number }>>(DB_KEYS.views, {});
    return Object.keys(map);
  },

  async addReport(shortId: string, reason: string, details: string): Promise<void> {
    const list = await readJson<any[]>(DB_KEYS.reports, []);
    list.unshift({ shortId, reason, details, createdAt: new Date().toISOString() });
    await writeJson(DB_KEYS.reports, list.slice(0, 100));
  },

  async getDiagMeta(): Promise<LocalDiagRecord> {
    return readJson<LocalDiagRecord>(DB_KEYS.diagMeta, DEFAULT_DIAG_META);
  },

  async updateDiagMeta(patch: Partial<LocalDiagRecord>): Promise<void> {
    const prev = await ShortsLocalDb.getDiagMeta();
    await writeJson(DB_KEYS.diagMeta, { ...prev, ...patch });
  },

  async logPlayerError(err: Omit<PlayerErrorLog, 'timestamp'>): Promise<void> {
    const prev = await ShortsLocalDb.getDiagMeta();
    const updated = [{ ...err, timestamp: new Date().toISOString() }, ...(prev.playerErrors || [])].slice(0, 25);
    await writeJson(DB_KEYS.diagMeta, { ...prev, playerErrors: updated });
  },
};
