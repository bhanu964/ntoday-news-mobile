import React from 'react';
import { Linking, Platform, TurboModuleRegistry, UIManager } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

export const MOBILE_CHROMIUM_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

export function isNativeWebViewAvailable(): { available: boolean; method: string } {
  if (Platform.OS === 'web') {
    return { available: true, method: 'HTML5 iframe (Web)' };
  }
  try {
    const turbo = TurboModuleRegistry.get('RNCWebViewModule');
    if (turbo) {
      return { available: true, method: 'TurboModuleRegistry(RNCWebViewModule)' };
    }
    if (typeof (UIManager as any).hasViewManagerConfig === 'function' && (UIManager as any).hasViewManagerConfig('RNCWebView')) {
      return { available: true, method: 'UIManager.hasViewManagerConfig(RNCWebView)' };
    }
    if (UIManager.getViewManagerConfig?.('RNCWebView')) {
      return { available: true, method: 'UIManager.getViewManagerConfig(RNCWebView)' };
    }
    return { available: false, method: 'Missing in APK binary (rebuild needed)' };
  } catch (err: any) {
    return { available: false, method: err?.message || 'Check error' };
  }
}

export function getWebViewComponent(): React.ComponentType<any> | null {
  if (Platform.OS === 'web') return null;
  const check = isNativeWebViewAvailable();
  if (!check.available) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-webview');
    return mod?.WebView || mod?.default || null;
  } catch {
    return null;
  }
}

export async function openExternalPlatformUrl(url?: string | null): Promise<void> {
  if (!url) return;
  try {
    await WebBrowser.openBrowserAsync(url, {
      toolbarColor: '#121214',
      controlsColor: '#FFFFFF',
    });
  } catch {
    Linking.openURL(url).catch(() => {});
  }
}
