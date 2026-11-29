import React from 'react';
import { Linking, Platform, TurboModuleRegistry, UIManager } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

export const MOBILE_CHROMIUM_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

let cachedWebViewComponent: React.ComponentType<any> | null = null;
let cachedAvailability: { available: boolean; method: string } | null = null;

export function isNativeWebViewAvailable(): { available: boolean; method: string } {
  if (Platform.OS === 'web') {
    return { available: true, method: 'HTML5 iframe (Web)' };
  }
  if (cachedAvailability) {
    return cachedAvailability;
  }

  try {
    // Attempt direct require first: in RN 0.88 New Arch this validates NativeRNCWebViewModule safely inside try/catch.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-webview');
    const Comp = mod?.WebView || mod?.default || null;
    if (Comp) {
      cachedWebViewComponent = Comp;
      const hasTurbo = Boolean(TurboModuleRegistry.get('RNCWebViewModule'));
      cachedAvailability = {
        available: true,
        method: hasTurbo ? 'react-native-webview (TurboModule)' : 'react-native-webview (Loaded)',
      };
      return cachedAvailability;
    }
  } catch (err: any) {
    const errMsg = String(err?.message || '');
    // Fallback check below in case error was non-binary
    try {
      const hasTurbo = Boolean(TurboModuleRegistry.get('RNCWebViewModule'));
      const hasView =
        (typeof (UIManager as any).hasViewManagerConfig === 'function' &&
          (UIManager as any).hasViewManagerConfig('RNCWebView')) ||
        Boolean(UIManager.getViewManagerConfig?.('RNCWebView'));
      if (hasTurbo || hasView) {
        cachedAvailability = {
          available: true,
          method: hasTurbo ? 'TurboModuleRegistry(RNCWebViewModule)' : 'UIManager(RNCWebView)',
        };
        return cachedAvailability;
      }
    } catch {
      // Ignore fallback probe error
    }
    return {
      available: false,
      method: errMsg
        ? `Install new APK binary (${errMsg.slice(0, 70)})`
        : 'Install new APK binary with native WebView',
    };
  }

  return { available: false, method: 'Install new APK binary with native WebView' };
}

export function getWebViewComponent(): React.ComponentType<any> | null {
  if (Platform.OS === 'web') return null;
  if (cachedWebViewComponent) return cachedWebViewComponent;
  const check = isNativeWebViewAvailable();
  if (!check.available) return null;
  if (cachedWebViewComponent) return cachedWebViewComponent;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-webview');
    cachedWebViewComponent = mod?.WebView || mod?.default || null;
    return cachedWebViewComponent;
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
