import { StorageService } from './storageService';
import { NtodayApiService } from './ntodayApiService';

export interface ReactionToggleResult {
  success: boolean;
  isLiked: boolean;
  isDisliked: boolean;
  likesCount: number;
  dislikesCount: number;
}

export const LikesService = {
  /**
   * Toggle like or dislike reaction against POST /api/v1/news/{id}/react and persist local cache.
   */
  async toggleReaction(
    articleId: string,
    deviceId: string,
    reaction: 'like' | 'dislike'
  ): Promise<ReactionToggleResult | null> {
    try {
      const result = await NtodayApiService.toggleReaction(articleId, reaction, deviceId);

      // Sync liked IDs locally for offline consistency
      try {
        const storedLikes = await StorageService.getLikedArticleIds();
        const updated = result.isLiked
          ? Array.from(new Set([...storedLikes, articleId]))
          : storedLikes.filter((id) => id !== articleId);
        await StorageService.setLikedArticleIds(updated);
      } catch {
        // Ignore storage sync failure
      }

      return {
        success: true,
        isLiked: result.isLiked,
        isDisliked: result.isDisliked,
        likesCount: result.likesCount,
        dislikesCount: result.dislikesCount,
      };
    } catch (err) {
      console.warn('[LikesService] REST react sync failed:', err);
      return null;
    }
  },

  /**
   * Backward-compatible Like toggle helper (persists locally immediately + syncs with REST backend).
   */
  async toggleLike(
    articleId: string,
    deviceId: string,
    currentlyLiked: boolean
  ): Promise<{
    success: boolean;
    isLiked: boolean;
    isDisliked?: boolean;
    likesCount?: number;
    dislikesCount?: number;
  }> {
    const nextLikedState = !currentlyLiked;

    try {
      const storedLikes = await StorageService.getLikedArticleIds();
      const updated = nextLikedState
        ? Array.from(new Set([...storedLikes, articleId]))
        : storedLikes.filter((id) => id !== articleId);
      await StorageService.setLikedArticleIds(updated);
    } catch (e) {
      console.warn('[LikesService] Failed to persist like locally:', e);
    }

    const serverResult = await this.toggleReaction(articleId, deviceId, 'like');
    if (serverResult) {
      return serverResult;
    }

    return { success: true, isLiked: nextLikedState };
  },
};
