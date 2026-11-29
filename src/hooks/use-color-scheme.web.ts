import { useEffect, useState } from 'react';
import { usePreferences } from '@/context/PreferencesContext';

/**
 * Web hydration-safe wrapper that respects in-app Appearance preference.
 */
export function useColorScheme(): 'light' | 'dark' {
  const [hasHydrated, setHasHydrated] = useState(false);
  const { resolvedAppearance } = usePreferences();

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  return hasHydrated ? resolvedAppearance : 'light';
}
