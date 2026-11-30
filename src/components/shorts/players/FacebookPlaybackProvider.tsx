import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { getWebViewComponent, MOBILE_CHROMIUM_UA } from './webViewAvailability';
import { VideoPlaybackProviderProps } from './types';

export function FacebookPlaybackProvider({
  short,
  isMuted,
  isPaused,
  onReady,
  onError,
}: VideoPlaybackProviderProps) {
  const embedUrl =
    short.embedUrl ||
    `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(short.originalUrl)}&show_text=0&autoplay=1&muted=${isMuted ? 1 : 0}&width=480`;
  const NativeWebView = getWebViewComponent();
  const webViewRef = React.useRef<any>(null);

  React.useEffect(() => {
    if (!isPaused || Platform.OS === 'web' || !webViewRef.current?.injectJavaScript) return;
    webViewRef.current.injectJavaScript(
      `try{document.querySelectorAll('video').forEach(function(v){v.pause();});}catch(e){}true;`
    );
  }, [isPaused]);

  if (!embedUrl) {
    onError('Missing official Facebook video embed URL.');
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
          onError: () => onError('Facebook video embed unavailable'),
        })}
      </View>
    );
  }

  if (!NativeWebView) return null;

  const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body{margin:0;padding:0;width:100%;height:100%;background:#000;display:flex;align-items:center;justify-content:center;overflow:hidden;}iframe{width:100%;height:100%;border:0;}</style></head><body><iframe src="${embedUrl.replace(/"/g, '&quot;')}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen scrolling="no"></iframe></body></html>`;

  return (
    <View style={StyleSheet.absoluteFill} collapsable={false}>
      <NativeWebView
        ref={webViewRef}
        style={styles.webview}
        containerStyle={styles.webviewContainer}
        source={{ html, baseUrl: 'https://ntodaynews.com' }}
        userAgent={MOBILE_CHROMIUM_UA}
        originWhitelist={['*']}
        mixedContentMode="compatibility"
        thirdPartyCookiesEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        domStorageEnabled
        javaScriptCanOpenWindowsAutomatically={false}
        setSupportMultipleWindows={false}
        onRenderProcessGone={() => onError('Facebook WebView render process stopped')}
        onLoadEnd={onReady}
        onHttpError={(e: any) => {
          if ((e?.nativeEvent?.statusCode || 200) >= 400) {
            onError(`Facebook embed returned HTTP ${e.nativeEvent.statusCode}`);
          }
        }}
        onError={(e: any) => onError(e?.nativeEvent?.description || 'Facebook WebView error')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  webviewContainer: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
