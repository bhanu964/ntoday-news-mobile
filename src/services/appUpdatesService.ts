import { AppState, AppStateStatus, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'ready'
  | 'up_to_date'
  | 'unsupported'
  | 'error';

export interface AppUpdateSnapshot {
  status: AppUpdateStatus;
  isSupported: boolean;
  appVersion: string;
  channel: string;
  updateId: string | null;
  errorMessage: string | null;
  dismissedBanner: boolean;
}

const MIN_AUTO_CHECK_INTERVAL_MS = 15 * 60 * 1000;

function computeIsSupported(): boolean {
  if (__DEV__ || Platform.OS === 'web') return false;
  try {
    return Boolean(Updates.isEnabled);
  } catch {
    return false;
  }
}

class AppUpdatesController {
  private listeners = new Set<(snapshot: AppUpdateSnapshot) => void>();
  private lastAutoCheckAt = 0;
  private isChecking = false;
  private appStateSub: { remove: () => void } | null = null;
  private startupTimer: ReturnType<typeof setTimeout> | null = null;
  private started = false;

  private snapshot: AppUpdateSnapshot = {
    status: 'idle',
    isSupported: computeIsSupported(),
    appVersion: Constants.expoConfig?.version || '1.0.0',
    channel: Updates.channel || 'preview',
    updateId: Updates.updateId || null,
    errorMessage: null,
    dismissedBanner: false,
  };

  private emit(patch: Partial<AppUpdateSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  subscribe(listener: (snapshot: AppUpdateSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): AppUpdateSnapshot {
    return this.snapshot;
  }

  startAutoChecks() {
    if (this.started) return;
    this.started = true;

    this.startupTimer = setTimeout(() => {
      void this.checkForUpdate({ silent: true });
    }, 2500);

    try {
      this.appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
        if (nextState === 'active') {
          const now = Date.now();
          if (now - this.lastAutoCheckAt >= MIN_AUTO_CHECK_INTERVAL_MS) {
            void this.checkForUpdate({ silent: true });
          }
        }
      });
    } catch {
      // Safe fallback in non-native environments
    }
  }

  stopAutoChecks() {
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
    if (this.appStateSub) {
      this.appStateSub.remove();
      this.appStateSub = null;
    }
    this.started = false;
  }

  dismissBanner() {
    this.emit({ dismissedBanner: true });
  }

  async checkForUpdate({ silent = false }: { silent?: boolean } = {}): Promise<AppUpdateSnapshot> {
    if (this.isChecking) return this.snapshot;

    const supported = computeIsSupported();
    if (!supported) {
      if (!silent) {
        this.emit({ status: 'unsupported', isSupported: false, errorMessage: null });
      }
      return this.snapshot;
    }

    if (this.snapshot.status === 'ready') {
      this.emit({ dismissedBanner: false });
      return this.snapshot;
    }

    this.isChecking = true;
    this.lastAutoCheckAt = Date.now();
    this.emit({ status: 'checking', errorMessage: null });

    try {
      const checkResult = await Updates.checkForUpdateAsync();
      if (!checkResult.isAvailable) {
        this.emit({
          status: silent ? 'idle' : 'up_to_date',
          errorMessage: null,
        });
        return this.snapshot;
      }

      this.emit({ status: 'downloading', errorMessage: null });
      const fetchResult = await Updates.fetchUpdateAsync();
      if (fetchResult.isNew || 'manifest' in fetchResult) {
        this.emit({
          status: 'ready',
          dismissedBanner: false,
          errorMessage: null,
        });
      } else {
        this.emit({
          status: silent ? 'idle' : 'up_to_date',
          errorMessage: null,
        });
      }
    } catch (err: any) {
      this.emit({
        status: silent ? 'idle' : 'error',
        errorMessage: err?.message || 'Unable to check for updates.',
      });
    } finally {
      this.isChecking = false;
    }

    return this.snapshot;
  }

  async applyUpdateNow(): Promise<void> {
    if (!computeIsSupported()) return;
    try {
      await Updates.reloadAsync();
    } catch (err: any) {
      this.emit({
        status: 'error',
        errorMessage: err?.message || 'Failed to restart app for update.',
      });
    }
  }
}

export const AppUpdatesService = new AppUpdatesController();
