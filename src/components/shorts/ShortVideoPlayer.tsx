import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Pressable,
  UIManager,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { NewsShort } from '@/types/shorts';

interface ShortVideoPlayerProps {
  short: NewsShort;
  isActive: boolean;
  isScreenActive: boolean;
  isMuted: boolean;
  isPaused: boolean;
  isTelugu: boolean;
  onTogglePlayPause: () => void;
  onProgressReport?: (watchDurationSec: number, completionPct: number) => void;
}

const MOBILE_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

function getOfficialEmbedUrl(short: NewsShort, isMuted: boolean): string | null {
  const muteFlag = isMuted ? 1 : 0;
  if (short.sourcePlatform === 'youtube' && short.providerVideoId) {
    const vid = encodeURIComponent(short.providerVideoId);
    return `https://www.youtube.com/embed/${vid}?autoplay=1&mute=${muteFlag}&playsinline=1&enablejsapi=1&controls=0&rel=0&modestbranding=1&origin=https://ntodaynews.com`;
  }
  return short.embedUrl || null;
}

function buildEmbedWrapperHtml(short: NewsShort, isMuted: boolean): string {
  if (short.sourcePlatform === 'youtube' && short.providerVideoId) {
    const safeId = short.providerVideoId.replace(/[^A-Za-z0-9_-]/g, '');
    const muted = isMuted ? 1 : 0;
    return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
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
  function postToApp(obj) {
    try {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(obj));
      }
    } catch (e) {}
  }
  function onYouTubeIframeAPIReady() {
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
        onReady: function(ev) {
          try {
            if (${muted}) ev.target.mute(); else ev.target.unMute();
            ev.target.playVideo();
          } catch (e) {}
          postToApp({ type: 'ready' });
        },
        onStateChange: function(ev) {
          postToApp({ type: 'state', data: ev.data });
        },
        onError: function(ev) {
          postToApp({ type: 'error', code: ev.data });
        }
      }
    });
  }
  window.ntSetMuted = function(m) {
    if (!player) return;
    if (m) player.mute(); else player.unMute();
  };
  window.ntSetPaused = function(p) {
    if (!player) return;
    if (p) player.pauseVideo(); else player.playVideo();
  };
</script>
</body>
</html>`;
  }

  // Official embed iframe wrapper for Instagram / Facebook / X
  const safeUrl = (short.embedUrl || short.originalUrl || '').replace(/"/g, '&quot;');
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
  html,body{margin:0;padding:0;width:100%;height:100%;background:#000;display:flex;align-items:center;justify-content:center;overflow:hidden;}
  iframe{width:100%;height:100%;border:0;}
</style>
</head>
<body>
<iframe src="${safeUrl}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen scrolling="no"></iframe>
</body>
</html>`;
}

function HostedVideoEngine({
  playbackUrl,
  isMuted,
  isPaused,
  onReady,
  onError,
  onProgressReport,
}: {
  playbackUrl: string;
  isMuted: boolean;
  isPaused: boolean;
  onReady: () => void;
  onError: () => void;
  onProgressReport?: (watchDurationSec: number, completionPct: number) => void;
}) {
  const player = useVideoPlayer(playbackUrl, (p) => {
    p.loop = true;
    p.muted = isMuted;
    if (!isPaused) {
      p.play();
    }
  });

  useEffect(() => {
    if (!player) return;
    player.muted = isMuted;
  }, [player, isMuted]);

  useEffect(() => {
    if (!player) return;
    if (isPaused) {
      player.pause();
    } else {
      player.play();
    }
  }, [player, isPaused]);

  useEffect(() => {
    if (!player) return;
    const readyTimer = setTimeout(onReady, 250);
    const interval = setInterval(() => {
      try {
        if ((player as any).status === 'error') {
          onError();
          return;
        }
        const cur = Number(player.currentTime || 0);
        const dur = Number(player.duration || 0);
        if (cur > 0) {
          onReady();
          const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
          onProgressReport?.(cur, pct);
        }
      } catch {
        // Ignore transient status reads
      }
    }, 1000);
    return () => {
      clearTimeout(readyTimer);
      clearInterval(interval);
    };
  }, [player, onReady, onError, onProgressReport]);

  if (Platform.OS === 'web') {
    return React.createElement('video', {
      src: playbackUrl,
      style: {
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        backgroundColor: '#000',
      },
      autoPlay: !isPaused,
      loop: true,
      muted: isMuted,
      playsInline: true,
      onCanPlay: onReady,
      onError: onError,
    });
  }

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
    />
  );
}

function getNativeWebViewComponent(): React.ComponentType<any> | null {
  if (Platform.OS === 'web') return null;
  try {
    const hasNative = Boolean(UIManager.getViewManagerConfig?.('RNCWebView'));
    if (!hasNative) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-webview');
    return mod?.WebView || mod?.default || null;
  } catch {
    return null;
  }
}

export function ShortVideoPlayer({
  short,
  isActive,
  isScreenActive,
  isMuted,
  isPaused,
  isTelugu,
  onTogglePlayPause,
  onProgressReport,
}: ShortVideoPlayerProps) {
  const [isBuffering, setIsBuffering] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [retrySeed, setRetrySeed] = useState(0);
  const webViewRef = useRef<any>(null);
  const watchSecondsRef = useRef(0);

  const shouldRunPlayer = isActive && isScreenActive && !hasError;
  const isHosted = short.contentType === 'hosted' && Boolean(short.playbackUrl);
  const embedUrl = getOfficialEmbedUrl(short, isMuted);
  const NativeWebView = getNativeWebViewComponent();

  useEffect(() => {
    setHasError(false);
    setIsBuffering(isActive && isScreenActive);
    watchSecondsRef.current = 0;
  }, [short.id, retrySeed, isActive, isScreenActive]);

  useEffect(() => {
    if (!shouldRunPlayer || isPaused) return;
    const tick = setInterval(() => {
      watchSecondsRef.current += 2;
      const dur = short.durationSeconds > 0 ? short.durationSeconds : 45;
      const pct = Math.min(100, (watchSecondsRef.current / dur) * 100);
      onProgressReport?.(watchSecondsRef.current, pct);
    }, 2000);
    return () => clearInterval(tick);
  }, [shouldRunPlayer, isPaused, short.durationSeconds, onProgressReport]);

  useEffect(() => {
    if (webViewRef.current && short.sourcePlatform === 'youtube') {
      try {
        webViewRef.current.injectJavaScript(`window.ntSetMuted && window.ntSetMuted(${isMuted ? 'true' : 'false'}); true;`);
        webViewRef.current.injectJavaScript(`window.ntSetPaused && window.ntSetPaused(${isPaused ? 'true' : 'false'}); true;`);
      } catch {
        // Ignore bridge timing before iframe ready
      }
    }
  }, [isMuted, isPaused, short.sourcePlatform]);

  return (
    <View style={styles.root}>
      {/* Poster underpins player */}
      {short.thumbnailUrl ? (
        <Image
          source={{ uri: short.thumbnailUrl }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.fallbackBackdrop]} />
      )}

      {/* Hosted MP4/HLS Video via expo-video */}
      {shouldRunPlayer && isHosted && short.playbackUrl ? (
        <HostedVideoEngine
          key={`hosted-${short.id}-${retrySeed}`}
          playbackUrl={short.playbackUrl}
          isMuted={isMuted}
          isPaused={isPaused}
          onReady={() => setIsBuffering(false)}
          onError={() => {
            setIsBuffering(false);
            setHasError(true);
          }}
          onProgressReport={onProgressReport}
        />
      ) : null}

      {/* Inline Official Embed Player (YouTube / Instagram / Facebook / X) */}
      {shouldRunPlayer && !isHosted && embedUrl ? (
        Platform.OS === 'web' ? (
          <View style={StyleSheet.absoluteFill}>
            {React.createElement('iframe', {
              key: `iframe-${short.id}-${retrySeed}`,
              src: embedUrl,
              title: short.title,
              style: { width: '100%', height: '100%', border: 'none', backgroundColor: '#000' },
              allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
              allowFullScreen: true,
              onLoad: () => setIsBuffering(false),
              onError: () => {
                setIsBuffering(false);
                setHasError(true);
              },
            })}
          </View>
        ) : NativeWebView ? (
          <NativeWebView
            key={`wv-${short.id}-${retrySeed}`}
            ref={webViewRef}
            style={styles.webview}
            source={{
              html: buildEmbedWrapperHtml(short, isMuted),
              baseUrl: 'https://ntodaynews.com',
            }}
            userAgent={MOBILE_USER_AGENT}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            javaScriptEnabled
            domStorageEnabled
            allowsFullscreenVideo={false}
            setSupportMultipleWindows={false}
            onShouldStartLoadWithRequest={(req: any) => {
              // Keep navigation locked inside official embed domains; never redirect out to external apps
              const u = String(req?.url || '');
              return (
                u === 'about:blank' ||
                u.startsWith('https://ntodaynews.com') ||
                u.includes('youtube.com') ||
                u.includes('ytimg.com') ||
                u.includes('googlevideo.com') ||
                u.includes('instagram.com') ||
                u.includes('cdninstagram.com') ||
                u.includes('facebook.com') ||
                u.includes('fbcdn.net') ||
                u.includes('twitter.com') ||
                u.includes('x.com') ||
                u.includes('twimg.com')
              );
            }}
            onLoadEnd={() => setIsBuffering(false)}
            onError={() => {
              setIsBuffering(false);
              setHasError(true);
            }}
            onMessage={(event: any) => {
              try {
                const msg = JSON.parse(event?.nativeEvent?.data || '{}');
                if (msg.type === 'ready') setIsBuffering(false);
                if (msg.type === 'error') {
                  setIsBuffering(false);
                  setHasError(true);
                }
              } catch {
                // Ignore non-JSON iframe messages
              }
            }}
          />
        ) : (
          <View style={styles.errorOverlay}>
            <Ionicons name="videocam-outline" size={44} color="#E50914" />
            <Text style={styles.errorTitle}>
              {isTelugu ? 'యాప్ బిల్డ్ అప్‌డేట్ అవసరం' : 'New App Build Required for Inline Player'}
            </Text>
            <Text style={styles.errorSubtitle}>
              {isTelugu
                ? 'ఇన్-యాప్ వీడియో ప్లేయర్ కోసం తాజా APK ఇన్‌స్టాల్ చేయండి.'
                : 'Install the updated preview APK build with native WebView player enabled.'}
            </Text>
          </View>
        )
      ) : null}

      {/* Unavailable / Error Fallback with Retry */}
      {hasError || (!isHosted && !embedUrl) ? (
        <View style={styles.errorOverlay}>
          <Ionicons name="videocam-off-outline" size={42} color="#F87171" />
          <Text style={styles.errorTitle}>
            {isTelugu ? 'వీడియో ప్లే కాలేదు' : 'Video Unavailable'}
          </Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => {
              setHasError(false);
              setRetrySeed((s) => s + 1);
            }}>
            <Ionicons name="refresh" size={16} color="#FFFFFF" />
            <Text style={styles.retryBtnText}>{isTelugu ? 'మళ్లీ ప్రయత్నించండి' : 'Retry'}</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Center tap to toggle Play/Pause */}
      {!hasError && (isHosted || NativeWebView) ? (
        <Pressable style={styles.tapZone} onPress={onTogglePlayPause}>
          {isPaused ? (
            <View style={styles.pausedBadge}>
              <Ionicons name="play" size={32} color="#FFFFFF" style={{ marginLeft: 3 }} />
            </View>
          ) : null}
        </Pressable>
      ) : null}

      {/* Buffering Indicator */}
      {shouldRunPlayer && isBuffering && !hasError && (isHosted || NativeWebView || Platform.OS === 'web') ? (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="large" color="#E50914" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
    position: 'relative',
  },
  fallbackBackdrop: {
    backgroundColor: '#09090b',
  },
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
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  errorOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(9, 9, 11, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    zIndex: 8,
    gap: 10,
  },
  errorTitle: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  errorSubtitle: {
    color: '#A1A1AA',
    fontSize: 12.5,
    textAlign: 'center',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E50914',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    marginTop: 4,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
});
