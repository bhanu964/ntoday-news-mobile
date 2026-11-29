import { NewsComment } from '@/types/news';
import { NtodayApiService } from './ntodayApiService';

export const CommentsService = {
  /**
   * Fetch approved comments for an article directly from GET /api/v1/news/{id}/comments.
   */
  async fetchComments(articleId: string): Promise<NewsComment[]> {
    try {
      return await NtodayApiService.fetchComments(articleId);
    } catch {
      return [];
    }
  },

  /**
   * Submit a new reader comment directly via POST /api/v1/news/{id}/comments.
   */
  async addComment(
    articleId: string,
    userName: string,
    text: string
  ): Promise<NewsComment> {
    const cleanText = text.trim();
    const cleanUser = userName.trim() || 'Reader';

    try {
      const res = await NtodayApiService.addComment(articleId, cleanUser, cleanText);
      return res.comment;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg.toLowerCase().includes('rate limit')) {
        throw err;
      }
      // Graceful offline fallback if device cannot reach server
      return {
        id: `comment-${Date.now()}`,
        userName: cleanUser,
        text: cleanText,
        timeAgo: 'Just now',
        likesCount: 0,
      };
    }
  },
};
