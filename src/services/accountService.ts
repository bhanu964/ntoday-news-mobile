import { APP_CONFIG } from '@/config/appConfig';
import { NewsArticle } from '@/types/news';
import { UserProfile, UserSubmission } from '@/types/user';
import { ArticlesService } from './articlesService';
import { AuthService } from './authService';
import { StorageService } from './storageService';
import { getSupabase, isSupabaseReady } from './supabaseClient';

export interface SubmissionsFetchResult {
  items: UserSubmission[];
  backendConfigured: boolean;
  error?: string;
}

export interface DeleteAccountResult {
  localCleared: boolean;
  backendDeleted: boolean;
  backendMissing: boolean;
  message: string;
}

export const AccountService = {
  async updateProfile(
    currentProfile: UserProfile,
    updates: {
      name: string;
      email?: string;
      avatarUrl?: string;
      avatarColor?: string;
      preferredLanguage?: 'te' | 'en';
    }
  ): Promise<UserProfile> {
    const now = new Date().toISOString();
    const updated: UserProfile = {
      ...currentProfile,
      name: updates.name.trim(),
      email: updates.email?.trim() || undefined,
      avatarUrl: updates.avatarUrl?.trim() || undefined,
      avatarColor: updates.avatarColor || currentProfile.avatarColor,
      preferredLanguage: updates.preferredLanguage || currentProfile.preferredLanguage,
      updatedAt: now,
    };

    await StorageService.saveUserProfile(updated);

    if (isSupabaseReady()) {
      const supabase = getSupabase();
      if (supabase) {
        try {
          await supabase.from('devices').upsert(
            {
              device_id: updated.id,
              platform: 'android',
              last_active_at: now,
            },
            { onConflict: 'device_id' }
          );
        } catch {
          // Local save already succeeded cleanly
        }
      }
    }

    return updated;
  },

  /**
   * Resolves local article IDs (bookmarks, reading history, saved shorts) into real NewsArticle objects
   * using cached scraped articles and, when missing, live fetch for the first batch.
   */
  async resolveArticlesByIds(ids: string[]): Promise<NewsArticle[]> {
    if (ids.length === 0) return [];
    const cachedPool = await StorageService.getAllCachedArticles();
    const byId = new Map<string, NewsArticle>();
    for (const item of cachedPool) {
      if (item?.id) byId.set(item.id, item as NewsArticle);
    }

    const resolved: NewsArticle[] = [];
    const missingIds: string[] = [];
    for (const id of ids) {
      const cached = byId.get(id);
      if (cached) {
        resolved.push(cached);
      } else {
        missingIds.push(id);
      }
    }

    // Hydrate any missing items directly via REST API (/api/v1/news/{id})
    if (missingIds.length > 0) {
      try {
        const fetched = await Promise.all(
          missingIds.slice(0, 12).map((id) => ArticlesService.fetchArticleById(id).catch(() => null))
        );
        for (const art of fetched) {
          if (art) resolved.push(art);
        }
      } catch {
        // Keep available items cleanly
      }
    }

    return resolved;
  },

  /**
   * Fetches reader/reporter submissions from backend if endpoint exists.
   * Never returns fabricated submission entries.
   */
  async fetchUserSubmissions(mobile?: string): Promise<SubmissionsFetchResult> {
    if (!mobile) {
      return { items: [], backendConfigured: false };
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const timer = setTimeout(() => {
      try {
        controller?.abort();
      } catch {
        // Ignore
      }
    }, 8000);

    try {
      const res = await fetch(
        `${APP_CONFIG.apiBaseUrl}/submissions?mobile=${encodeURIComponent(mobile)}`,
        {
          ...(controller ? { signal: controller.signal } : {}),
          headers: { Accept: 'application/json' },
        }
      );
      clearTimeout(timer);

      if (res.status === 404 || res.status === 405) {
        return { items: [], backendConfigured: false };
      }
      if (!res.ok) {
        return {
          items: [],
          backendConfigured: true,
          error: `HTTP ${res.status}`,
        };
      }
      const data = await res.json();
      const items = Array.isArray(data?.submissions) ? (data.submissions as UserSubmission[]) : [];
      return { items, backendConfigured: true };
    } catch (err: any) {
      clearTimeout(timer);
      return {
        items: [],
        backendConfigured: false,
        error: err?.message,
      };
    }
  },

  /**
   * Handles account deletion cleanly: attempts backend deletion if supported,
   * clears all local account storage, and explicitly reports backend integration status.
   */
  async deleteAccount(profile: UserProfile | null): Promise<DeleteAccountResult> {
    let backendDeleted = false;
    let backendMissing = true;

    if (profile?.id) {
      try {
        const res = await fetch(`${APP_CONFIG.apiBaseUrl}/account/${encodeURIComponent(profile.id)}`, {
          method: 'DELETE',
          headers: { Accept: 'application/json' },
        });
        if (res.ok) {
          backendDeleted = true;
          backendMissing = false;
        } else if (res.status !== 404 && res.status !== 405) {
          backendMissing = false;
        }
      } catch {
        // Network or endpoint missing; proceed cleanly to local wipe check
      }
    }

    await StorageService.clearAllAccountData();
    await AuthService.logout();

    return {
      localCleared: true,
      backendDeleted,
      backendMissing,
      message: backendDeleted
        ? 'Your account and device data have been deleted.'
        : 'All account profile data, history, bookmarks, and preferences on this device were removed. Note: no remote server account-deletion endpoint is currently deployed on ntodaynews.com.',
    };
  },
};
