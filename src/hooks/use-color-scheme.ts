import { usePreferences } from '@/context/PreferencesContext';

/**
 * Resolves the user's chosen Appearance preference ('light' | 'dark' | 'system')
 * rather than bypassing in-app settings with raw OS color scheme.
 */
export function useColorScheme(): 'light' | 'dark' {
  const { resolvedAppearance } = usePreferences();
  return resolvedAppearance;
}
