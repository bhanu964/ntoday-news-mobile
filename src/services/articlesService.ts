import { APP_CONFIG } from '@/config/appConfig';
import { NewsArticle, TopStory, NewsCategory } from '@/types/news';
import { NtodayApiService } from './ntodayApiService';
import { StorageService } from './storageService';

export interface FetchArticlesParams {
  channelId?: string;
  categoryId?: string;
  page?: number;
  limit?: number;
  isBreaking?: boolean;
  searchQuery?: string;
  forceRefresh?: boolean;
}

export interface FetchArticlesResult {
  articles: NewsArticle[];
  hasMore: boolean;
  total: number;
  isFallback: boolean;
  error?: string;
}

export const ArticlesService = {
  /**
   * Fetch paginated published articles directly from the REST JSON API (/api/v1/news).
   */
  async fetchArticles(params: FetchArticlesParams = {}): Promise<FetchArticlesResult> {
    const page = params.page ?? 1;
    const limit = params.limit ?? APP_CONFIG.articlesPerPage;

    try {
      const apiResult = await NtodayApiService.fetchNews({
        page,
        limit,
        categoryId: params.categoryId,
        type: params.isBreaking ? 'breaking' : undefined,
        searchQuery: params.searchQuery,
        forceRefresh: params.forceRefresh,
      });

      return {
        articles: apiResult.articles,
        hasMore: apiResult.hasMore,
        total: apiResult.total,
        isFallback: apiResult.isFallback,
      };
    } catch (err: any) {
      console.warn('[ArticlesService] REST API fetch failed:', err);
      return {
        articles: [],
        hasMore: false,
        total: 0,
        isFallback: true,
        error: err?.message || 'Failed to load live news',
      };
    }
  },

  /**
   * Fetch an individual article by numeric ID or slug directly from /api/v1/news/{idOrSlug}.
   */
  async fetchArticleById(id: string): Promise<NewsArticle | null> {
    const live = await NtodayApiService.fetchArticleById(id);
    if (live) return live;

    try {
      const cached = await StorageService.getAllCachedArticles();
      return cached.find((a) => a.id === id) || null;
    } catch {
      return null;
    }
  },

  /**
   * Fetch Top Stories directly from /api/v1/news for Explore screen.
   */
  async fetchTopStories(): Promise<TopStory[]> {
    try {
      const liveResult = await NtodayApiService.fetchNews({ limit: 8 });
      if (liveResult.articles.length > 0) {
        return liveResult.articles.slice(0, 6).map((a, idx) => ({
          rank: idx + 1,
          id: a.id,
          title: a.title,
          excerpt: a.summary || `${a.content.slice(0, 90)}...`,
          imageUrl: a.imageUrl,
          timeAgo: a.timeAgo,
          category: a.category,
          views: `${a.viewsCount ?? (a.likesCount + 1)}`,
        }));
      }
    } catch {
      // Return empty cleanly when offline with no cache
    }

    return [];
  },

  /**
   * Fetch active categories directly from /api/v1/categories.
   */
  async fetchCategories(forceRefresh = false): Promise<NewsCategory[]> {
    return NtodayApiService.fetchCategories(forceRefresh);
  },
};
