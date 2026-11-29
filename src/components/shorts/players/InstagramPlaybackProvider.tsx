import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { getWebViewComponent, MOBILE_CHROMIUM_UA } from './webViewAvailability';
import { VideoPlaybackProviderProps } from './types';

export function InstagramPlaybackProvider({
  short,
  onReady,
  onError,
}: VideoPlaybackProviderProps) {
  const embedUrl =
    short.embedUrl ||
    (short.providerVideoId ? `https://www.instagram.com/reel/${short.providerVideoId}/embed/` : '');
  const NativeWebView = getWebViewComponent();

  if (!embedUrl) {
    onError('Missing official Instagram embed URL.');
    return null;
  }

  if (Platform.OS === 'web') {
    return (
      <View style={StyleSheet.absoluteFill}>
        {React.createElement('iframe', {
          src: embedUrl,
          title: short.title,
          style: { width: '100%', height: '100%', border: 'none', backgroundColor: '#000' },
          allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
          allowFullScreen: true,
          onLoad: onReady,
          onError: () => onError('Instagram embed unavailable'),
        })}
      </View>
    );
  }

  if (!NativeWebView) return null;

  const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body{margin:0;padding:0;width:100%;height:100%;background:#000;display:flex;align-items:center;justify-content:center;overflow:hidden;}iframe{width:100%;height:100%;border:0;}</style></head><body><iframe src="${embedUrl.replace(/"/g, '&quot;')}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen scrolling="no"></iframe></body></html>`;

  return (
    <NativeWebView
      style={styles.webview}
      source={{ html, baseUrl: 'https://ntodaynews.com' }}
      userAgent={MOBILE_CHROMIUM_UA}
      androidLayerType="hardware"
      mixedContentMode="compatibility"
      thirdPartyCookiesEnabled
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      javaScriptEnabled
      domStorageEnabled
      setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={(req: any) => {
        if (req && req.isTopFrame === false) return true;
        const u = String(req?.url || '');
        return (
          u === 'about:blank' ||
          u.startsWith('https://ntodaynews.com') ||
          u.includes('instagram.com') ||
          u.includes('cdninstagram.com') ||
          u.includes('fbcdn.net')
        );
      }}
      onLoadEnd={onReady}
      onHttpError={(e: any) => {
        if ((e?.nativeEvent?.statusCode || 200) >= 400) {
          onError(`Instagram embed returned HTTP ${e.nativeEvent.statusCode}`);
        }
      }}
      onError={(e: any) => onError(e?.nativeEvent?.description || 'Instagram WebView error')}
    />
  );
}

const styles = StyleSheet.create({
  webview: {
    flex: 1,
    backgroundColor: '#000000',
  },
});
