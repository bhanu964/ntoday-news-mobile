import { APP_CONFIG } from '@/config/appConfig';
import { AccountFeedbackCategory, FeedbackHistoryItem } from '@/types/user';
import { StorageService } from './storageService';
import { getSupabase, isSupabaseReady } from './supabaseClient';
import { Platform } from 'react-native';

export interface SubmitFeedbackInput {
  category: AccountFeedbackCategory;
  message: string;
  screenshotUri?: string;
  userId?: string;
  mobile?: string;
}

export interface SubmitFeedbackResult {
  success: boolean;
  backendConfigured: boolean;
  item?: FeedbackHistoryItem;
  error?: string;
}

export const FeedbackService = {
  async getHistory(): Promise<FeedbackHistoryItem[]> {
    return StorageService.getFeedbackHistory();
  },

  /**
   * Submits user feedback to the backend API (no fake success simulation).
   */
  async submitFeedback(input: SubmitFeedbackInput): Promise<SubmitFeedbackResult> {
    const trimmed = input.message.trim();
    if (!trimmed) {
      return {
        success: false,
        backendConfigured: true,
        error: 'Feedback message cannot be empty.',
      };
    }

    const now = new Date().toISOString();
    const recordId = `fb-${Date.now()}`;

    // 1. Optional Supabase fallback if configured with a `feedback` table
    if (isSupabaseReady()) {
      const supabase = getSupabase();
      if (supabase) {
        try {
          const { error } = await (supabase as any).from('feedback').insert({
            category: input.category,
            message: trimmed,
            user_id: input.userId || null,
            mobile: input.mobile || null,
            screenshot_uri: input.screenshotUri || null,
            platform: Platform.OS,
            created_at: now,
          });
          if (!error) {
            const item: FeedbackHistoryItem = {
              id: recordId,
              category: input.category,
              message: trimmed,
              screenshotUri: input.screenshotUri,
              status: 'submitted',
              submittedAt: now,
            };
            await StorageService.addFeedbackHistory(item);
            return { success: true, backendConfigured: true, item };
          }
        } catch {
          // Fall through to primary REST endpoint
        }
      }
    }

    // 2. Primary CodeIgniter backend endpoint on ntodaynews.com
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const timer = setTimeout(() => {
      try {
        controller?.abort();
      } catch {
        // Ignore abort cleanup
      }
    }, 10000);

    try {
      const response = await fetch(`${APP_CONFIG.apiBaseUrl}/feedback`, {
        method: 'POST',
        ...(controller ? { signal: controller.signal } : {}),
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          category: input.category,
          message: trimmed,
          userId: input.userId || null,
          mobile: input.mobile || null,
          screenshotUri: input.screenshotUri || null,
          platform: Platform.OS,
          submittedAt: now,
        }),
      });

      clearTimeout(timer);

      if (!response.ok) {
        const isMissingEndpoint = response.status === 404 || response.status === 405;
        return {
          success: false,
          backendConfigured: !isMissingEndpoint,
          error: isMissingEndpoint
            ? `Backend feedback endpoint (${APP_CONFIG.apiBaseUrl}/feedback) is not live yet (HTTP ${response.status}).`
            : `Server rejected feedback (HTTP ${response.status}). Please try again.`,
        };
      }

      const item: FeedbackHistoryItem = {
        id: recordId,
        category: input.category,
        message: trimmed,
        screenshotUri: input.screenshotUri,
        status: 'submitted',
        submittedAt: now,
      };
      await StorageService.addFeedbackHistory(item);

      return { success: true, backendConfigured: true, item };
    } catch (err: any) {
      clearTimeout(timer);
      const msg = err?.message || 'Network request failed';
      return {
        success: false,
        backendConfigured: true,
        error: msg,
      };
    }
  },
};
