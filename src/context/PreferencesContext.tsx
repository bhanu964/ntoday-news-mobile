import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Appearance, Platform, useColorScheme as useSystemColorScheme } from 'react-native';
import {
  AppearanceMode,
  FeedPreferences,
  NotificationPreferences,
  ReadingFontSize,
  UserPreferences,
} from '@/types/user';
import { DEFAULT_USER_PREFERENCES, StorageService } from '@/services/storageService';

export interface AccountThemePalette {
  isDark: boolean;
  background: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  navy: string;
  success: string;
  danger: string;
  warning: string;
  inputBackground: string;
}

const DARK_PALETTE: AccountThemePalette = {
  isDark: true,
  background: '#121214',
  surface: '#18181B',
  surfaceElevated: '#202026',
  border: '#27272A',
  textPrimary: '#FFFFFF',
  textSecondary: '#D4D4D8',
  textMuted: '#8E8E98',
  accent: '#3B82F6',
  navy: '#1E3A8A',
  success: '#10B981',
  danger: '#EF4444',
  warning: '#F59E0B',
  inputBackground: '#09090B',
};

const LIGHT_PALETTE: AccountThemePalette = {
  isDark: false,
  background: '#F4F6FA',
  surface: '#FFFFFF',
  surfaceElevated: '#F1F5F9',
  border: '#E2E8F0',
  textPrimary: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  accent: '#1E3A8A',
  navy: '#1E3A8A',
  success: '#059669',
  danger: '#DC2626',
  warning: '#D97706',
  inputBackground: '#F8FAFC',
};

const FONT_SCALE_MAP: Record<ReadingFontSize, number> = {
  small: 0.9,
  medium: 1.0,
  large: 1.15,
  xlarge: 1.3,
};

interface PreferencesContextValue {
  preferences: UserPreferences;
  loaded: boolean;
  fontScale: number;
  resolvedAppearance: 'dark' | 'light';
  palette: AccountThemePalette;
  setAppearance: (mode: AppearanceMode) => Promise<void>;
  setFontSize: (size: ReadingFontSize) => Promise<void>;
  setFeedPreferences: (feed: FeedPreferences) => Promise<void>;
  setNotificationPreferences: (notifications: NotificationPreferences) => Promise<void>;
  resetPreferences: () => Promise<void>;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  preferences: DEFAULT_USER_PREFERENCES,
  loaded: false,
  fontScale: 1.0,
  resolvedAppearance: 'dark',
  palette: DARK_PALETTE,
  setAppearance: async () => {},
  setFontSize: async () => {},
  setFeedPreferences: async () => {},
  setNotificationPreferences: async () => {},
  resetPreferences: async () => {},
});

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useSystemColorScheme();
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_USER_PREFERENCES);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    StorageService.getPreferences().then((saved) => {
      setPreferences(saved);
      setLoaded(true);
    });
  }, []);

  const persist = useCallback(async (updater: (prev: UserPreferences) => UserPreferences) => {
    setPreferences((prev) => {
      const next = updater(prev);
      StorageService.savePreferences(next);
      return next;
    });
  }, []);

  const setAppearance = useCallback(
    async (appearance: AppearanceMode) => {
      await persist((prev) => ({ ...prev, appearance }));
    },
    [persist]
  );

  const setFontSize = useCallback(
    async (fontSize: ReadingFontSize) => {
      await persist((prev) => ({ ...prev, fontSize }));
    },
    [persist]
  );

  const setFeedPreferences = useCallback(
    async (feed: FeedPreferences) => {
      await persist((prev) => ({ ...prev, feed }));
    },
    [persist]
  );

  const setNotificationPreferences = useCallback(
    async (notifications: NotificationPreferences) => {
      await persist((prev) => ({ ...prev, notifications }));
    },
    [persist]
  );

  const resetPreferences = useCallback(async () => {
    setPreferences(DEFAULT_USER_PREFERENCES);
    await StorageService.savePreferences(DEFAULT_USER_PREFERENCES);
  }, []);

  const resolvedAppearance: 'dark' | 'light' =
    preferences.appearance === 'system'
      ? systemScheme === 'light'
        ? 'light'
        : 'dark'
      : preferences.appearance;

  useEffect(() => {
    if (Platform.OS === 'web') return;
    try {
      Appearance.setColorScheme?.(
        preferences.appearance === 'system' ? 'unspecified' : preferences.appearance
      );
    } catch {
      // Fallback safely on platforms/runtimes without native override support
    }
  }, [preferences.appearance]);

  const palette = resolvedAppearance === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
  const fontScale = FONT_SCALE_MAP[preferences.fontSize] ?? 1.0;

  return (
    <PreferencesContext.Provider
      value={{
        preferences,
        loaded,
        fontScale,
        resolvedAppearance,
        palette,
        setAppearance,
        setFontSize,
        setFeedPreferences,
        setNotificationPreferences,
        resetPreferences,
      }}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  return useContext(PreferencesContext);
}
