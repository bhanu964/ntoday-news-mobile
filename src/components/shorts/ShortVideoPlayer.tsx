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
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as WebBrowser from 'expo-web-browser';
import { NewsShort } from '@/types/shorts';

interface ShortVideoPlayerProps {
  short: NewsShort;
  isActive: boolean;
  isScreenActive: boolean;
  isMuted: boolean;
  isPaused: boolean;
  showCaptions: boolean;
  isTelugu: boolean;
  onTogglePlayPause: () => void;
  onProgressReport?: (watchDurationSec: number, completionPct: number) => void;
}

function getOfficialEmbedUrl(short: NewsShort, showCaptions: boolean, isMuted: boolean): string | null {
  if (short.sourcePlatform === 'youtube' && short.providerVideoId) {
    const vid = encodeURIComponent(short.providerVideoId);
    const muteFlag = isMuted ? 1 : 0;
    const ccFlag = showCaptions ? 1 : 0;
    return `https://www.youtube.com/embed/${vid}?autoplay=1&mute=${muteFlag}&playsinline=1&enablejsapi=1&rel=0&modestbranding=1&cc_load_policy=${ccFlag}`;
  }
  return short.embedUrl || null;
}

function buildYouTubePlayerHtml(videoId: string, showCaptions: boolean, isMuted: boolean): string {
  const safeId = videoId.replace(/[^A-Za-z0-9_-]/g, '');
  const cc = showCaptions ? 1 : 0;
  const muted = isMuted ? 1 : 0;
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
  html,body,#playerWrap{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;}
  iframe{width:100%;height:100%;border:0;}
</style>
</head>
<body>
<div id="playerWrap"><div id="ytplayer"></div></div>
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
        cc_load_policy: ${cc}
      },
      events: {
        onReady: function(ev) {
          if (${muted}) ev.target.mute(); else ev.target.unMute();
          ev.target.playVideo();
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
  showCaptions,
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
  const embedUrl = getOfficialEmbedUrl(short, showCaptions, isMuted);
  const NativeWebView = getNativeWebViewComponent();

  useEffect(() => {
    setHasError(false);
    setIsBuffering(isActive && isScreenActive);
    watchSecondsRef.current = 0;
  }, [short.id, retrySeed, isActive, isScreenActive]);

  // Track approximate watch duration cleanly even on third-party embeds that don't expose progress events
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

  // Sync mute & pause commands to active YouTube WebView bridge
  useEffect(() => {
    if (webViewRef.current && short.sourcePlatform === 'youtube') {
      try {
        webViewRef.current.injectJavaScript(`window.ntSetMuted && window.ntSetMuted(${isMuted ? 'true' : 'false'}); true;`);
        webViewRef.current.injectJavaScript(`window.ntSetPaused && window.ntSetPaused(${isPaused ? 'true' : 'false'}); true;`);
      } catch {
        // Ignore bridge timing error before iframe ready
      }
    }
  }, [isMuted, isPaused, short.sourcePlatform]);

  const handleOpenExternalOfficial = async () => {
    const targetUrl = short.originalUrl || embedUrl;
    if (!targetUrl) return;
    try {
      await WebBrowser.openBrowserAsync(targetUrl, {
        toolbarColor: '#121214',
        controlsColor: '#FFFFFF',
      });
    } catch {
      Linking.openURL(targetUrl).catch(() => {});
    }
  };

  return (
    <View style={styles.root}>
      {/* Poster thumbnail always underpins player for smooth swipe transitions */}
      {short.thumbnailUrl ? (
        <Image
          source={{ uri: short.thumbnailUrl }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.fallbackBackdrop]} />
      )}

      {/* Active Engine ONLY mounts for the single visible active slide (saves memory & prevents background audio) */}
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

      {shouldRunPlayer && !isHosted && embedUrl ? (
        Platform.OS === 'web' ? (
          <View style={StyleSheet.absoluteFill}>
            {React.createElement('iframe', {
              key: `iframe-${short.id}-${retrySeed}-${showCaptions ? 1 : 0}`,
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
            key={`wv-${short.id}-${retrySeed}-${showCaptions ? 1 : 0}`}
            ref={webViewRef}
            style={styles.webview}
            source={
              short.sourcePlatform === 'youtube' && short.providerVideoId
                ? {
                    html: buildYouTubePlayerHtml(short.providerVideoId, showCaptions, isMuted),
                    baseUrl: 'https://www.youtube.com',
                  }
                : { uri: embedUrl }
            }
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            javaScriptEnabled
            domStorageEnabled
            allowsFullscreenVideo={false}
            onLoadEnd={() => setIsBuffering(false)}
            onError={() => {
              setIsBuffering(false);
              setHasError(true);
            }}
            onHttpError={(e: any) => {
              if ((e?.nativeEvent?.statusCode || 200) >= 400) {
                setIsBuffering(false);
                setHasError(true);
              }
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
                // Ignore non-JSON messages from third-party iframe scripts
              }
            }}
          />
        ) : (
          /* Safe runtime fallback if native binary has not rebuilt RNCWebView yet */
          <View style={styles.nativeFallbackOverlay}>
            <TouchableOpacity style={styles.officialPlayCircle} onPress={handleOpenExternalOfficial}>
              <Ionicons name="play" size={32} color="#FFFFFF" style={{ marginLeft: 3 }} />
            </TouchableOpacity>
            <Text style={styles.officialPlayHint}>
              {isTelugu
                ? `${short.sourcePlatform.toUpperCase()} అధికారిక ప్లేయర్‌లో చూడండి`
                : `Watch Official ${short.sourcePlatform.toUpperCase()} Embed`}
            </Text>
          </View>
        )
      ) : null}

      {/* Unavailable / Restricted / Error Embed Fallback */}
      {hasError || (!isHosted && !embedUrl) ? (
        <View style={styles.errorOverlay}>
          <Ionicons name="videocam-off-outline" size={44} color="#F87171" />
          <Text style={styles.errorTitle}>
            {isTelugu ? 'ఈ వీడియో ప్రస్తుతం అందుబాటులో లేదు' : 'Video Temporarily Unavailable'}
          </Text>
          <Text style={styles.errorSubtitle}>
            {isTelugu
              ? 'ఈ వీడియో ప్రైవేట్ లేదా ఎంబెడ్ పరిమితులు ఉండవచ్చు.'
              : 'Publisher may have restricted embedding or removed this video.'}
          </Text>
          <View style={styles.errorBtns}>
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={() => {
                setHasError(false);
                setRetrySeed((s) => s + 1);
              }}>
              <Ionicons name="refresh" size={16} color="#FFFFFF" />
              <Text style={styles.retryBtnText}>{isTelugu ? 'మళ్లీ ప్రయత్నించండి' : 'Retry'}</Text>
            </TouchableOpacity>
            {short.originalUrl ? (
              <TouchableOpacity style={styles.sourceBtn} onPress={handleOpenExternalOfficial}>
                <Ionicons name="open-outline" size={16} color="#FFFFFF" />
                <Text style={styles.retryBtnText}>{isTelugu ? 'మూలం తెరవండి' : 'Open Source'}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Center tap target for Play/Pause on native hosted players & YouTube */}
      {!hasError && (isHosted || (short.sourcePlatform === 'youtube' && NativeWebView)) ? (
        <Pressable style={styles.tapZone} onPress={onTogglePlayPause}>
          {isPaused ? (
            <View style={styles.pausedBadge}>
              <Ionicons name="play" size={34} color="#FFFFFF" style={{ marginLeft: 4 }} />
            </View>
          ) : null}
        </Pressable>
      ) : null}

      {/* Closed Captions pill when active */}
      {showCaptions && !hasError && short.description ? (
        <View style={styles.captionBar} pointerEvents="none">
          <Text style={styles.captionText} numberOfLines={2}>
            {short.description}
          </Text>
        </View>
      ) : null}

      {/* Buffering Spinner */}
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
    backgroundColor: '#0B0F17',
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
    width: 68,
    height: 68,
    borderRadius: 34,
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
  nativeFallbackOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 6,
    gap: 12,
  },
  officialPlayCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(229, 9, 20, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  officialPlayHint: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
  },
  errorOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(9, 9, 11, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    zIndex: 8,
    gap: 10,
  },
  errorTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  errorSubtitle: {
    color: '#A1A1AA',
    fontSize: 12.5,
    textAlign: 'center',
  },
  errorBtns: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E50914',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
  },
  sourceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#27272A',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  captionBar: {
    position: 'absolute',
    bottom: 200,
    left: 16,
    right: 76,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    zIndex: 6,
  },
  captionText: {
    color: '#F8FAFC',
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
  },
});
