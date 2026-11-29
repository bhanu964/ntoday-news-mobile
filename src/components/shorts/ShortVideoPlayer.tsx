import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ShortsLocalDb } from '@/services/shortsLocalDb';
import { NewsShort, ShortVideoPlatform } from '@/types/shorts';
import { FacebookPlaybackProvider } from './players/FacebookPlaybackProvider';
import { HostedVideoPlaybackProvider } from './players/HostedVideoPlaybackProvider';
import { InstagramPlaybackProvider } from './players/InstagramPlaybackProvider';
import { VideoPlaybackProviderProps } from './players/types';
import {
  isNativeWebViewAvailable,
  openExternalPlatformUrl,
} from './players/webViewAvailability';
import { XPlaybackProvider } from './players/XPlaybackProvider';
import { YouTubePlaybackProvider } from './players/YouTubePlaybackProvider';

interface PlayerErrorBoundaryProps {
  children: React.ReactNode;
  onCatch: (error: Error) => void;
}

class PlayerErrorBoundary extends React.Component<
  PlayerErrorBoundaryProps,
  { hasCaught: boolean }
> {
  constructor(props: PlayerErrorBoundaryProps) {
    super(props);
    this.state = { hasCaught: false };
  }

  static getDerivedStateFromError() {
    return { hasCaught: true };
  }

  componentDidCatch(error: Error) {
    this.props.onCatch(error);
  }

  render() {
    if (this.state.hasCaught) return null;
    return this.props.children;
  }
}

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

function getPlatformDisplayName(platform: ShortVideoPlatform, isTelugu: boolean): string {
  switch (platform) {
    case 'youtube':
      return 'YouTube';
    case 'instagram':
      return 'Instagram';
    case 'facebook':
      return 'Facebook';
    case 'x':
      return 'X';
    default:
      return isTelugu ? 'వీడియో' : 'Video';
  }
}

function hasValidProviderSource(short: NewsShort, isHosted: boolean): string | null {
  if (isHosted) {
    return short.playbackUrl ? null : 'Hosted video stream URL is missing.';
  }
  switch (short.sourcePlatform) {
    case 'youtube':
      return short.providerVideoId ? null : 'YouTube video ID is missing.';
    case 'instagram':
      return short.embedUrl || short.providerVideoId
        ? null
        : 'Instagram embed URL or shortcode is missing.';
    case 'facebook':
      return short.embedUrl || short.originalUrl
        ? null
        : 'Facebook video URL is missing.';
    case 'x':
      return short.embedUrl || short.providerVideoId
        ? null
        : 'X status ID is missing.';
    default:
      return 'Unsupported video playback source.';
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
  const [errorMessage, setErrorMessage] = useState('');
  const [retrySeed, setRetrySeed] = useState(0);
  const [isMountSettled, setIsMountSettled] = useState(false);

  const shouldRunPlayer = isActive && isScreenActive;

  // Delay native WebView mount until transition & layout settle cleanly on Android
  useEffect(() => {
    if (!shouldRunPlayer) {
      setIsMountSettled(false);
      return;
    }
    const timer = setTimeout(() => {
      setIsMountSettled(true);
    }, 180);
    return () => clearTimeout(timer);
  }, [shouldRunPlayer, short.id, retrySeed]);

  const isHosted =
    short.playbackType === 'hosted_video' ||
    short.sourcePlatform === 'cloudflare_stream' ||
    short.sourcePlatform === 'uploaded' ||
    (short.contentType === 'hosted' && Boolean(short.playbackUrl));

  const webViewCheck = useMemo(() => isNativeWebViewAvailable(), []);
  const sourceValidationError = useMemo(
    () => hasValidProviderSource(short, isHosted),
    [short, isHosted]
  );

  const needsNativeWebView = !isHosted && Platform.OS !== 'web';
  const webViewUnavailable = needsNativeWebView && !webViewCheck.available;

  // Reset transient state when changing active slide
  useEffect(() => {
    setHasError(false);
    setErrorMessage('');
    setIsBuffering(true);
  }, [short.id, retrySeed]);

  // Log missing native WebView capability once when an active embed slide encounters it
  useEffect(() => {
    if (!shouldRunPlayer) return;
    if (sourceValidationError) {
      setHasError(true);
      setErrorMessage(sourceValidationError);
      setIsBuffering(false);
      ShortsLocalDb.logPlayerError({
        shortId: short.id,
        platform: short.sourcePlatform,
        message: sourceValidationError,
      }).catch(() => {});
      return;
    }
    if (webViewUnavailable) {
      const msg = `Inline WebView unavailable (${webViewCheck.method})`;
      ShortsLocalDb.logPlayerError({
        shortId: short.id,
        platform: short.sourcePlatform,
        message: msg,
      }).catch(() => {});
    }
  }, [
    shouldRunPlayer,
    sourceValidationError,
    webViewUnavailable,
    webViewCheck.method,
    short.id,
    short.sourcePlatform,
    short.title,
  ]);

  // Ensure spinner clears cleanly on slow third-party embeds once loaded
  useEffect(() => {
    if (!shouldRunPlayer || !isBuffering || hasError || webViewUnavailable) return;
    const timer = setTimeout(() => {
      setIsBuffering(false);
    }, 9000);
    return () => clearTimeout(timer);
  }, [shouldRunPlayer, isBuffering, hasError, webViewUnavailable]);

  const handleReady = useCallback(() => {
    setIsBuffering(false);
    setHasError(false);
    setErrorMessage('');
  }, []);

  const handleError = useCallback(
    (message: string) => {
      setIsBuffering(false);
      setHasError(true);
      setErrorMessage(message);
      ShortsLocalDb.logPlayerError({
        shortId: short.id,
        platform: short.sourcePlatform,
        message,
      }).catch(() => {});
    },
    [short.id, short.sourcePlatform, short.title]
  );

  const handleRetry = useCallback(() => {
    setHasError(false);
    setErrorMessage('');
    setIsBuffering(true);
    setRetrySeed((s) => s + 1);
  }, []);

  const providerProps: VideoPlaybackProviderProps = {
    short,
    isActive: shouldRunPlayer,
    isMuted,
    isPaused,
    isTelugu,
    onReady: handleReady,
    onError: handleError,
    onTogglePlayPause,
    onProgressReport,
  };

  const renderProvider = () => {
    if (!shouldRunPlayer || !isMountSettled || hasError || webViewUnavailable || sourceValidationError) {
      return null;
    }
    if (isHosted) {
      return <HostedVideoPlaybackProvider key={`hosted-${short.id}-${retrySeed}`} {...providerProps} />;
    }
    switch (short.sourcePlatform) {
      case 'youtube':
        return <YouTubePlaybackProvider key={`yt-${short.id}-${retrySeed}`} {...providerProps} />;
      case 'instagram':
        return <InstagramPlaybackProvider key={`ig-${short.id}-${retrySeed}`} {...providerProps} />;
      case 'facebook':
        return <FacebookPlaybackProvider key={`fb-${short.id}-${retrySeed}`} {...providerProps} />;
      case 'x':
        return <XPlaybackProvider key={`x-${short.id}-${retrySeed}`} {...providerProps} />;
      default:
        return null;
    }
  };

  const platformName = getPlatformDisplayName(short.sourcePlatform, isTelugu);

  return (
    <View style={styles.root}>
      {/* Poster thumbnail shown while buffering or on inactive slides */}
      {short.thumbnailUrl ? (
        <Image
          source={{ uri: short.thumbnailUrl }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.fallbackBackdrop]} />
      )}

      {/* Active modular playback provider wrapped in runtime error boundary */}
      <PlayerErrorBoundary
        key={`eb-${short.id}-${retrySeed}`}
        onCatch={(err) => handleError(err?.message || 'Player initialization failed')}>
        {renderProvider()}
      </PlayerErrorBoundary>

      {/* Native binary missing RNCWebView module */}
      {shouldRunPlayer && webViewUnavailable && !hasError ? (
        <View style={styles.errorOverlay}>
          <Ionicons name="videocam-outline" size={38} color="#E50914" />
          <Text style={styles.errorTitle}>
            {isTelugu
              ? 'ఇది పాత APK వెర్షన్ — కొత్త Preview APK ఇన్‌స్టాల్ చేయండి'
              : 'Older APK Installed — Install Latest Preview APK'}
          </Text>
          <Text style={styles.errorSubtitle}>
            {isTelugu
              ? `పాత యాప్ బైనరీలో WebView లేదు (${webViewCheck.method}). OTA అప్‌డేట్‌తో నేటివ్ WebView రాదు — దయచేసి కొత్త APK ఇన్‌స్టాల్ చేయండి.`
              : `This installed APK lacks native WebView (${webViewCheck.method}). OTA updates cannot add native WebView — install the latest APK build.`}
          </Text>
          {short.originalUrl ? (
            <TouchableOpacity
              style={styles.externalBtn}
              onPress={() => openExternalPlatformUrl(short.originalUrl)}>
              <Ionicons name="open-outline" size={16} color="#FFFFFF" />
              <Text style={styles.btnText}>
                {isTelugu ? `${platformName} లో చూడండి` : `Watch on ${platformName}`}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {/* Playback error overlay with direct retry & platform fallback */}
      {shouldRunPlayer && hasError ? (
        <View style={styles.errorOverlay}>
          <Ionicons name="alert-circle-outline" size={36} color="#E50914" />
          <Text style={styles.errorTitle}>
            {isTelugu
              ? `${platformName} వీడియో లోడ్ కాలేదు`
              : `${platformName} video unavailable inline`}
          </Text>
          {errorMessage ? (
            <Text style={styles.errorSubtitle} numberOfLines={3}>
              {errorMessage}
            </Text>
          ) : null}
          <View style={styles.errorActions}>
            <TouchableOpacity style={styles.retryBtn} onPress={handleRetry}>
              <Ionicons name="refresh" size={16} color="#FFFFFF" />
              <Text style={styles.btnText}>
                {isTelugu ? 'మళ్లీ ప్రయత్నించండి' : 'Retry'}
              </Text>
            </TouchableOpacity>
            {short.originalUrl ? (
              <TouchableOpacity
                style={styles.externalBtn}
                onPress={() => openExternalPlatformUrl(short.originalUrl)}>
                <Ionicons name="open-outline" size={16} color="#FFFFFF" />
                <Text style={styles.btnText}>
                  {isTelugu ? `${platformName} తెరవండి` : `Open on ${platformName}`}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Buffering indicator */}
      {shouldRunPlayer && isBuffering && !hasError && !webViewUnavailable ? (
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
    lineHeight: 18,
  },
  errorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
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
  externalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
});
