import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  RefreshControl,
  Modal,
  Platform,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  NtodayApiService,
  ApiYouTubeVideo,
  ApiDbVideo,
} from '@/services/ntodayApiService';
import { useLanguage } from '@/context/LanguageContext';

interface VideosViewProps {
  isTelugu?: boolean;
}

export function VideosView({ isTelugu: propIsTelugu }: VideosViewProps) {
  const { isTelugu: ctxIsTelugu, t } = useLanguage();
  const isTelugu = propIsTelugu !== undefined ? propIsTelugu : ctxIsTelugu;
  const insets = useSafeAreaInsets();

  const [liveTvId, setLiveTvId] = useState<string>('nUoyl9Z0MeQ');
  const [youtubeVideos, setYoutubeVideos] = useState<ApiYouTubeVideo[]>([]);
  const [articleVideos, setArticleVideos] = useState<ApiDbVideo[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [webPlayerVideoId, setWebPlayerVideoId] = useState<string | null>(null);

  const loadVideos = useCallback(async () => {
    try {
      const data = await NtodayApiService.fetchVideos();
      setLiveTvId(data.liveTvId);
      setYoutubeVideos(data.youtubeVideos);
      setArticleVideos(data.articleVideos);
    } catch {
      // Preserve existing loaded list on transient error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadVideos();
  }, [loadVideos]);

  const handleOpenVideo = async (videoId: string | null, url: string) => {
    if (Platform.OS === 'web' && videoId) {
      setWebPlayerVideoId(videoId);
      return;
    }
    try {
      await WebBrowser.openBrowserAsync(url, {
        toolbarColor: '#121214',
        controlsColor: '#FFFFFF',
      });
    } catch {
      Linking.openURL(url).catch(() => {});
    }
  };

  if (loading && !refreshing) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator size="large" color="#E50914" />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 16, 20),
            paddingBottom: Math.max(insets.bottom + 84, 96),
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadVideos();
            }}
            tintColor="#E50914"
          />
        }
        showsVerticalScrollIndicator={false}>
        {/* 1. Live TV Highlight Card */}
        <TouchableOpacity
          style={styles.liveCard}
          activeOpacity={0.85}
          onPress={() =>
            handleOpenVideo(liveTvId, `https://www.youtube.com/watch?v=${liveTvId}`)
          }>
          <Image
            source={{ uri: `https://i.ytimg.com/vi/${liveTvId}/hqdefault.jpg` }}
            style={styles.liveThumb}
            resizeMode="cover"
          />
          <LinearGradient
            colors={['rgba(0,0,0,0.15)', 'rgba(0,0,0,0.88)']}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.liveBadge}>
            <View style={styles.liveDot} />
            <Text style={styles.liveBadgeText}>
              {isTelugu ? 'లైవ్ టీవీ 24/7 HD' : 'LIVE TV 24/7 HD'}
            </Text>
          </View>
          <View style={styles.playOverlay}>
            <Ionicons name="play" size={30} color="#FFFFFF" style={{ marginLeft: 3 }} />
          </View>
          <View style={styles.liveFooter}>
            <Text style={styles.liveTitle}>
              {isTelugu ? 'NTODAY NEWS లైవ్ స్ట్రీమ్' : 'Watch NTODAY NEWS Live Stream'}
            </Text>
          </View>
        </TouchableOpacity>

        {/* 2. Article Videos (if CMS populates video_url) */}
        {articleVideos.length > 0 && (
          <>
            <Text style={styles.sectionHeading}>
              {isTelugu ? 'వార్తా వీడియోలు' : 'Story Videos'}
            </Text>
            {articleVideos.map((vid) => (
              <TouchableOpacity
                key={`db-${vid.id}`}
                style={styles.videoRowCard}
                activeOpacity={0.8}
                onPress={() =>
                  handleOpenVideo(
                    null,
                    vid.video_url || `https://ntodaynews.com/${vid.slug}`
                  )
                }>
                <View style={styles.thumbBox}>
                  <Image
                    source={{ uri: vid.thumbnail_url }}
                    style={styles.thumbImg}
                    resizeMode="cover"
                  />
                  <View style={styles.miniPlay}>
                    <Ionicons name="play" size={16} color="#FFFFFF" style={{ marginLeft: 2 }} />
                  </View>
                </View>
                <View style={styles.videoMeta}>
                  <Text style={styles.videoTitle} numberOfLines={2}>
                    {vid.title}
                  </Text>
                  <Text style={styles.videoSubtext}>
                    {`${vid.view_count ?? 0} ${isTelugu ? 'వీక్షణలు' : 'views'}`}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </>
        )}

        {/* 3. YouTube Channel Videos */}
        <Text style={styles.sectionHeading}>
          {isTelugu ? 'తాజా వీడియో వార్తలు' : 'Latest Video Bulletins'}
        </Text>

        {youtubeVideos.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="videocam-off-outline" size={40} color="#52525B" />
            <Text style={styles.emptyText}>{t.noNewsTitle}</Text>
          </View>
        ) : (
          youtubeVideos.map((video) => (
            <TouchableOpacity
              key={video.video_id}
              style={styles.videoRowCard}
              activeOpacity={0.8}
              onPress={() => handleOpenVideo(video.video_id, video.link)}>
              <View style={styles.thumbBox}>
                <Image
                  source={{ uri: video.thumbnail }}
                  style={styles.thumbImg}
                  resizeMode="cover"
                />
                <View style={styles.miniPlay}>
                  <Ionicons name="play" size={16} color="#FFFFFF" style={{ marginLeft: 2 }} />
                </View>
              </View>
              <View style={styles.videoMeta}>
                <Text style={styles.videoTitle} numberOfLines={3}>
                  {video.title}
                </Text>
                <View style={styles.ytTagRow}>
                  <Ionicons name="logo-youtube" size={13} color="#E50914" />
                  <Text style={styles.videoSubtext}>NTODAY NEWS</Text>
                </View>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* Inline Web Embed Modal */}
      {Platform.OS === 'web' && webPlayerVideoId && (
        <Modal
          visible={true}
          transparent
          animationType="fade"
          onRequestClose={() => setWebPlayerVideoId(null)}>
          <View style={styles.webModalBackdrop}>
            <View style={styles.webModalBox}>
              <TouchableOpacity
                style={styles.webModalClose}
                onPress={() => setWebPlayerVideoId(null)}>
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>
              {/* @ts-ignore Web iframe embed */}
              <iframe
                width="100%"
                height="280"
                src={`https://www.youtube.com/embed/${webPlayerVideoId}?autoplay=1`}
                title="NTODAY Video"
                allow="autoplay; encrypted-media"
                allowFullScreen
                style={{ border: 'none', borderRadius: 12 }}
              />
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#121214',
  },
  centerState: {
    flex: 1,
    backgroundColor: '#121214',
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: '#121214',
  },
  scrollContent: {
    paddingHorizontal: 16,
  },
  liveCard: {
    width: '100%',
    height: 205,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#1c1c20',
    borderWidth: 1,
    borderColor: '#27272a',
    marginBottom: 22,
    position: 'relative',
    justifyContent: 'flex-end',
  },
  liveThumb: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  liveBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(229, 9, 20, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  liveBadgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  playOverlay: {
    position: 'absolute',
    alignSelf: 'center',
    top: '36%',
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(229, 9, 20, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveFooter: {
    padding: 14,
  },
  liveTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  sectionHeading: {
    color: '#FFFFFF',
    fontSize: 16.5,
    fontWeight: '800',
    marginBottom: 12,
  },
  videoRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#18181b',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: '#27272a',
  },
  thumbBox: {
    width: 126,
    height: 76,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#27272a',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  miniPlay: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoMeta: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 6,
  },
  videoTitle: {
    color: '#F4F4F5',
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 19,
  },
  ytTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  videoSubtext: {
    color: '#A1A1AA',
    fontSize: 11.5,
    fontWeight: '600',
  },
  emptyBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    color: '#A1A1AA',
    fontSize: 14,
  },
  webModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  webModalBox: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#18181b',
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  webModalClose: {
    alignSelf: 'flex-end',
    padding: 4,
  },
});
