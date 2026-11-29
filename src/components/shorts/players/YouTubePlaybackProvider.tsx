import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getWebViewComponent, MOBILE_CHROMIUM_UA } from './webViewAvailability';
import { VideoPlaybackProviderProps } from './types';

function buildYouTubeEmbedHtml(videoId: string, isMuted: boolean): string {
  const safeId = videoId.replace(/[^A-Za-z0-9_-]/g, '');
  const muted = isMuted ? 1 : 0;
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>
  html,body,#wrap{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;}
  iframe{width:100%;height:100%;border:0;}
</style>
</head>
<body>
<div id="wrap"><div id="ytplayer"></div></div>
<script src="https://www.youtube.com/iframe_api"></script>
<script>
  var player = null;
  function send(obj){
    try{ if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(obj)); }catch(e){}
  }
  function onYouTubeIframeAPIReady(){
    player = new YT.Player('ytplayer', {
      videoId: '${safeId}',
      width: '100%',
      height: '100%',
      playerVars: {
        autoplay: 1,
        mute: ${muted},
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
        controls: 0,
        loop: 1,
        playlist: '${safeId}',
        origin: 'https://ntodaynews.com'
      },
      events: {
        onReady: function(ev){
          try { if(${muted}) ev.target.mute(); else ev.target.unMute(); ev.target.playVideo(); } catch(e){}
          send({type:'ready'});
        },
        onStateChange: function(ev){ send({type:'state', state:ev.data}); },
        onError: function(ev){ send({type:'error', code:ev.data}); }
      }
    });
  }
  window.ntSetMuted = function(m){ if(player){ if(m) player.mute(); else player.unMute(); } };
  window.ntSetPaused = function(p){ if(player){ if(p) player.pauseVideo(); else player.playVideo(); } };
</script>
</body>
</html>`;
}

export function YouTubePlaybackProvider({
  short,
  isMuted,
  isPaused,
  onReady,
  onError,
  onTogglePlayPause,
}: VideoPlaybackProviderProps) {
  const webViewRef = useRef<any>(null);
  const [useDirectUriFallback, setUseDirectUriFallback] = useState(false);
  const videoId = short.providerVideoId || '';
  const NativeWebView = getWebViewComponent();

  useEffect(() => {
    setUseDirectUriFallback(false);
  }, [short.id]);

  useEffect(() => {
    if (!webViewRef.current) return;
    try {
      if (useDirectUriFallback) {
        const muteCmd = isMuted ? 'mute' : 'unMute';
        const playCmd = isPaused ? 'pauseVideo' : 'playVideo';
        webViewRef.current.injectJavaScript(
          `(function(){try{window.postMessage(JSON.stringify({event:'command',func:'${muteCmd}',args:[]}),'*');window.postMessage(JSON.stringify({event:'command',func:'${playCmd}',args:[]}),'*');}catch(e){}})(); true;`
        );
      } else {
        webViewRef.current.injectJavaScript(
          `window.ntSetMuted && window.ntSetMuted(${isMuted ? 'true' : 'false'}); window.ntSetPaused && window.ntSetPaused(${isPaused ? 'true' : 'false'}); true;`
        );
      }
    } catch {
      // Ignore bridge timing before iframe initialization
    }
  }, [isMuted, isPaused, useDirectUriFallback]);

  useEffect(() => {
    if (!videoId) {
      onError('Missing YouTube video ID');
    }
  }, [videoId, onError]);

  if (!videoId) {
    return null;
  }

  if (Platform.OS === 'web') {
    const embedSrc = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&mute=${isMuted ? 1 : 0}&playsinline=1&enablejsapi=1&controls=0&rel=0`;
    return (
      <View style={StyleSheet.absoluteFill}>
        {React.createElement('iframe', {
          src: embedSrc,
          title: short.title,
          style: { width: '100%', height: '100%', border: 'none', backgroundColor: '#000' },
          allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
          allowFullScreen: true,
          onLoad: onReady,
          onError: () => onError('YouTube iframe failed to load'),
        })}
      </View>
    );
  }

  if (!NativeWebView) {
    return null;
  }

  const safeId = encodeURIComponent(videoId);
  const directEmbedSource = {
    uri: `https://www.youtube-nocookie.com/embed/${safeId}?autoplay=1&mute=${isMuted ? 1 : 0}&playsinline=1&enablejsapi=1&rel=0&modestbranding=1&controls=1`,
    headers: { Referer: 'https://ntodaynews.com/' },
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <NativeWebView
        key={useDirectUriFallback ? `yt-uri-${videoId}` : `yt-html-${videoId}`}
        ref={webViewRef}
        style={styles.webview}
        source={
          useDirectUriFallback
            ? directEmbedSource
            : {
                html: buildYouTubeEmbedHtml(videoId, isMuted),
                baseUrl: 'https://ntodaynews.com',
              }
        }
        userAgent={MOBILE_CHROMIUM_UA}
        androidLayerType="hardware"
        mixedContentMode="compatibility"
        thirdPartyCookiesEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        domStorageEnabled
        allowsFullscreenVideo={false}
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={(req: any) => {
          if (req && req.isTopFrame === false) return true;
          const u = String(req?.url || '');
          return (
            u === 'about:blank' ||
            u.startsWith('https://ntodaynews.com') ||
            u.includes('youtube.com') ||
            u.includes('youtube-nocookie.com') ||
            u.includes('youtu.be') ||
            u.includes('ytimg.com') ||
            u.includes('googlevideo.com') ||
            u.includes('gstatic.com') ||
            u.includes('googleapis.com')
          );
        }}
        onLoadEnd={onReady}
        onError={(e: any) => onError(e?.nativeEvent?.description || 'YouTube WebView error')}
        onMessage={(event: any) => {
          try {
            const msg = JSON.parse(event?.nativeEvent?.data || '{}');
            if (msg.type === 'ready') onReady();
            if (msg.type === 'error') {
              const code = Number(msg.code);
              if (!useDirectUriFallback && (code === 153 || code === 150 || code === 101)) {
                setUseDirectUriFallback(true);
                return;
              }
              onError(`YouTube embed blocked or unavailable (code ${msg.code ?? 'unknown'})`);
            }
          } catch {
            // Ignore non-JSON iframe telemetry
          }
        }}
      />

      {!useDirectUriFallback ? (
        <Pressable style={styles.tapZone} onPress={onTogglePlayPause}>
          {isPaused ? (
            <View style={styles.pausedBadge}>
              <Ionicons name="play" size={32} color="#FFFFFF" style={{ marginLeft: 3 }} />
            </View>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  webview: {
    flex: 1,
    backgroundColor: '#000000',
  },
  tapZone: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 4,
  },
  pausedBadge: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
  },
});
