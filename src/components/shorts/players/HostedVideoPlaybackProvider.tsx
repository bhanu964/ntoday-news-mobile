import React, { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { VideoPlaybackProviderProps } from './types';

export function HostedVideoPlaybackProvider({
  short,
  isMuted,
  isPaused,
  onReady,
  onError,
  onTogglePlayPause,
  onProgressReport,
}: VideoPlaybackProviderProps) {
  const playbackUrl = short.playbackUrl || '';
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
          onError('Hosted video decoder failed to load stream.');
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

  if (!playbackUrl) {
    onError('Missing hosted playback URL.');
    return null;
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      {Platform.OS === 'web' ? (
        React.createElement('video', {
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
          onError: () => onError('Web video stream error'),
        })
      ) : (
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={false}
        />
      )}

      <Pressable style={styles.tapZone} onPress={onTogglePlayPause}>
        {isPaused ? (
          <View style={styles.pausedBadge}>
            <Ionicons name="play" size={32} color="#FFFFFF" style={{ marginLeft: 3 }} />
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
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
