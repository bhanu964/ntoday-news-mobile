import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
  Platform,
  AppState,
  Share,
  Image,
  Alert,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NewsComment } from '@/types/news';
import { NewsShort } from '@/types/shorts';
import { SHORTS_NEWS_CATEGORIES } from '@/services/discovery/shortsClassifierTnifa';
import { ShortsService } from '@/services/shortsService';
import { CommentsModal } from '@/components/CommentsModal';
import { ShortVideoPlayer } from './ShortVideoPlayer';
import { openExternalPlatformUrl } from './players/webViewAvailability';
import { ReportShortModal } from './ReportShortModal';
import { ShortsDiagnosticsModal } from './ShortsDiagnosticsModal';

interface NewsShortsViewProps {
  isTelugu: boolean;
  isActiveScreen?: boolean;
  containerHeight?: number;
  onBack?: () => void;
}

export function NewsShortsView({
  isTelugu,
  isActiveScreen = true,
  containerHeight: propContainerHeight,
  onBack,
}: NewsShortsViewProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const [shorts, setShorts] = useState<NewsShort[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState<number>(0);
  // Start muted so mobile Chromium/WKWebView permits immediate automatic playback; user taps volume icon for sound
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isAppForeground, setIsAppForeground] = useState<boolean>(AppState.currentState === 'active');

  const [commentTarget, setCommentTarget] = useState<NewsShort | null>(null);
  const [commentsList, setCommentsList] = useState<NewsComment[]>([]);
  const [reportTarget, setReportTarget] = useState<NewsShort | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showFilters, setShowFilters] = useState<boolean>(false);
  const [showDiagnostics, setShowDiagnostics] = useState<boolean>(false);
  const [diagInitialTab, setDiagInitialTab] = useState<'status' | 'curate' | 'sources'>('status');

  const flatListRef = useRef<FlatList<NewsShort>>(null);
  const activeProgressRef = useRef<{ id: string; watch: number; pct: number }>({ id: '', watch: 0, pct: 0 });
  const containerWidth = Platform.OS === 'web' ? Math.min(windowWidth, 480) : windowWidth;
  const [measuredHeight, setMeasuredHeight] = useState<number>(0);
  const pageHeight =
    measuredHeight > 0
      ? measuredHeight
      : propContainerHeight && propContainerHeight > 0
      ? propContainerHeight
      : Math.max(540, windowHeight);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setIsAppForeground(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  const loadFeed = useCallback(
    async (targetPage = 1, append = false, forceDiscovery = false) => {
      if (targetPage === 1 && !append) {
        setLoading(true);
        setErrorMsg(null);
      } else {
        setLoadingMore(true);
      }

      try {
        const res = await ShortsService.fetchShortsFeed({
          page: targetPage,
          limit: 10,
          category: selectedCategory,
          forceDiscovery,
        });
        setHasMore(res.hasMore);
        setPage(targetPage);
        setShorts((prev) => {
          if (!append) return res.shorts;
          const existingIds = new Set(prev.map((s) => s.id));
          return [...prev, ...res.shorts.filter((s) => !existingIds.has(s.id))];
        });
        if (!append) {
          setActiveIndex(0);
          setIsPaused(false);
          flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
        }
      } catch (err: any) {
        if (!append) {
          setErrorMsg(err?.message || 'Unable to load Shorts');
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [selectedCategory]
  );

  useEffect(() => {
    loadFeed(1, false);
  }, [loadFeed]);

  useEffect(() => {
    const current = shorts[activeIndex];
    const next = shorts[activeIndex + 1];
    if (next?.thumbnailUrl) {
      Image.prefetch(next.thumbnailUrl).catch(() => {});
    }
    if (current) {
      ShortsService.trackViewEvent(current.id, { eventType: 'impression' });
      ShortsService.trackViewEvent(current.id, { eventType: 'play', watchDuration: 1, completionPercentage: 5 });
      activeProgressRef.current = { id: current.id, watch: 0, pct: 0 };
    }
    return () => {
      const snap = activeProgressRef.current;
      if (snap.id && snap.watch > 0) {
        const eventType = snap.watch < 2 ? 'skip' : 'progress';
        ShortsService.trackViewEvent(snap.id, {
          eventType,
          watchDuration: snap.watch,
          completionPercentage: snap.pct,
        });
      }
    };
  }, [activeIndex, shorts]);

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
      const idx = viewableItems[0]?.index;
      if (typeof idx === 'number') {
        setActiveIndex(idx);
        setIsPaused(false);
      }
    }
  ).current;

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 65 }).current;

  const handleLike = async (short: NewsShort) => {
    const prevLiked = short.isLiked;
    setShorts((prev) =>
      prev.map((s) =>
        s.id === short.id
          ? { ...s, isLiked: !prevLiked, likesCount: Math.max(0, s.likesCount + (prevLiked ? -1 : 1)) }
          : s
      )
    );
    const synced = await ShortsService.toggleLike(short.id, prevLiked);
    if (typeof synced.likesCount === 'number') {
      setShorts((prev) =>
        prev.map((s) =>
          s.id === short.id ? { ...s, isLiked: synced.isLiked, likesCount: synced.likesCount! } : s
        )
      );
    }
  };

  const handleBookmark = async (short: NewsShort) => {
    const prevSaved = short.isBookmarked;
    setShorts((prev) =>
      prev.map((s) =>
        s.id === short.id
          ? {
              ...s,
              isBookmarked: !prevSaved,
              bookmarksCount: Math.max(0, s.bookmarksCount + (prevSaved ? -1 : 1)),
            }
          : s
      )
    );
    const synced = await ShortsService.toggleBookmark(short);
    if (typeof synced.bookmarksCount === 'number') {
      setShorts((prev) =>
        prev.map((s) =>
          s.id === short.id
            ? { ...s, isBookmarked: synced.isBookmarked, bookmarksCount: synced.bookmarksCount! }
            : s
        )
      );
    }
  };

  const handleShare = async (short: NewsShort) => {
    ShortsService.recordShare(short.id);
    setShorts((prev) => prev.map((s) => (s.id === short.id ? { ...s, sharesCount: s.sharesCount + 1 } : s)));
    try {
      await Share.share({
        message: short.originalUrl ? `${short.title}\n${short.originalUrl}` : short.title,
      });
    } catch {
      // Ignore cancelled share sheet
    }
  };

  const handleProgressReport = useCallback((watch: number, pct: number) => {
    activeProgressRef.current = {
      ...activeProgressRef.current,
      watch: Math.max(activeProgressRef.current.watch, watch),
      pct: Math.max(activeProgressRef.current.pct, pct),
    };
  }, []);

  const isPlayerWindowVisible = isActiveScreen && isAppForeground && !commentTarget && !reportTarget;

  return (
    <View
      style={[styles.container, { width: containerWidth, alignSelf: 'center' }]}
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        if (h > 0 && Math.abs(h - measuredHeight) > 2) {
          setMeasuredHeight(h);
        }
      }}>
      {loading && shorts.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#E50914" />
          <Text style={styles.stateTitle}>
            {isTelugu ? 'న్యూస్ షార్ట్స్ లోడ్ అవుతున్నాయి...' : 'Loading News Shorts...'}
          </Text>
        </View>
      ) : errorMsg && shorts.length === 0 ? (
        <View style={styles.centerBox}>
          <Ionicons name="cloud-offline-outline" size={48} color="#E50914" />
          <Text style={styles.stateTitle}>
            {isTelugu ? 'షార్ట్స్ లోడ్ కాలేదు' : 'Could Not Load Shorts'}
          </Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => loadFeed(1, false)}>
            <Text style={styles.retryBtnText}>{isTelugu ? 'మళ్లీ ప్రయత్నించండి' : 'Retry'}</Text>
          </TouchableOpacity>
        </View>
      ) : shorts.length === 0 ? (
        <View style={styles.centerBox}>
          <Ionicons name="videocam-outline" size={48} color="#71717A" />
          <Text style={styles.stateTitle}>
            {isTelugu
              ? 'Facebook, Instagram లేదా X షార్ట్స్ లేవు'
              : 'No Facebook, Instagram, or X Shorts Available'}
          </Text>
          <Text style={styles.stateSub}>
            {isTelugu
              ? 'పబ్లిక్ Facebook, Instagram లేదా X వీడియో లింక్ జోడించండి — లేదా సర్వర్ API కీలతో రీఫ్రెష్ చేయండి.'
              : 'Add a public Facebook Reel/Video, Instagram Reel, or X video link — or sync once Meta/X keys are configured on the server.'}
          </Text>
          <View style={styles.emptyActionsRow}>
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={() => {
                setDiagInitialTab('curate');
                setShowDiagnostics(true);
              }}>
              <Text style={styles.retryBtnText}>
                {isTelugu ? 'URL జోడించండి' : 'Add Facebook / IG / X URL'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => loadFeed(1, false, true)}>
              <Text style={styles.secondaryBtnText}>
                {isTelugu ? 'రీఫ్రెష్' : 'Refresh'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={shorts}
          keyExtractor={(item) => item.id}
          pagingEnabled
          snapToInterval={pageHeight}
          snapToAlignment="start"
          decelerationRate="fast"
          disableIntervalMomentum
          showsVerticalScrollIndicator={false}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          removeClippedSubviews={false}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          onEndReached={() => {
            if (hasMore && !loadingMore) {
              loadFeed(page + 1, true);
            }
          }}
          onEndReachedThreshold={0.4}
          getItemLayout={(_, idx) => ({
            length: pageHeight,
            offset: pageHeight * idx,
            index: idx,
          })}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color="#E50914" />
              </View>
            ) : undefined
          }
          renderItem={({ item, index }) => {
            const isCurrent = index === activeIndex;
            return (
              <View style={[styles.slide, { height: pageHeight, width: containerWidth }]}>
                <ShortVideoPlayer
                  short={item}
                  isActive={isCurrent}
                  isScreenActive={isPlayerWindowVisible}
                  isMuted={isMuted}
                  isPaused={isPaused}
                  isTelugu={isTelugu}
                  onTogglePlayPause={() => setIsPaused((p) => !p)}
                  onProgressReport={handleProgressReport}
                />

                <LinearGradient
                  colors={['transparent', 'rgba(0,0,0,0.4)', 'rgba(0,0,0,0.82)']}
                  style={styles.bottomGradient}
                  pointerEvents="none"
                />

                {/* Minimal Right Actions */}
                <View style={[styles.rightActions, { bottom: Math.max(insets.bottom + 24, 34) }]}>
                  <TouchableOpacity style={styles.actionBtn} onPress={() => setIsMuted((m) => !m)}>
                    <Ionicons
                      name={isMuted ? 'volume-mute' : 'volume-high'}
                      size={24}
                      color="#FFFFFF"
                    />
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.actionBtn} onPress={() => handleLike(item)}>
                    <Ionicons
                      name={item.isLiked ? 'heart' : 'heart-outline'}
                      size={26}
                      color={item.isLiked ? '#E50914' : '#FFFFFF'}
                    />
                    {item.likesCount > 0 ? (
                      <Text style={styles.actionLabel}>{item.likesCount}</Text>
                    ) : null}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => {
                      setCommentsList([]);
                      setCommentTarget(item);
                    }}>
                    <Ionicons name="chatbubble-outline" size={24} color="#FFFFFF" />
                    {item.commentsCount > 0 ? (
                      <Text style={styles.actionLabel}>{item.commentsCount}</Text>
                    ) : null}
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.actionBtn} onPress={() => handleBookmark(item)}>
                    <Ionicons
                      name={item.isBookmarked ? 'bookmark' : 'bookmark-outline'}
                      size={24}
                      color={item.isBookmarked ? '#FACC15' : '#FFFFFF'}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.actionBtn} onPress={() => handleShare(item)}>
                    <Ionicons name="share-social-outline" size={24} color="#FFFFFF" />
                  </TouchableOpacity>

                  {item.originalUrl ? (
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => openExternalPlatformUrl(item.originalUrl)}
                      accessibilityLabel="Open original post">
                      <Ionicons name="open-outline" size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                  ) : null}

                  <TouchableOpacity style={styles.actionBtn} onPress={() => setReportTarget(item)}>
                    <Ionicons name="flag-outline" size={20} color="#D4D4D8" />
                  </TouchableOpacity>
                </View>

                {/* Clean Bottom Metadata (Real Publisher & Headline Only) */}
                <View style={[styles.bottomOverlay, { bottom: Math.max(insets.bottom + 22, 30) }]}>
                  {item.publisherName ? (
                    <Text style={styles.publisherText} numberOfLines={1}>
                      {item.publisherName}
                      {item.sourcePlatform ? ` • ${item.sourcePlatform.toUpperCase()}` : ''}
                      {item.timeAgo ? ` • ${item.timeAgo}` : ''}
                    </Text>
                  ) : null}
                  <Text style={styles.headline} numberOfLines={2}>
                    {item.title}
                  </Text>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Simple Top Bar: Back Button + Title + Discreet Filter/Diagnostics */}
      <LinearGradient
        colors={['rgba(0,0,0,0.75)', 'transparent']}
        style={[styles.topBar, { paddingTop: Math.max(insets.top + 8, 14) }]}
        pointerEvents="box-none">
        <View style={styles.topRow}>
          <View style={styles.topLeftGroup}>
            {onBack ? (
              <TouchableOpacity style={styles.backBtn} onPress={onBack} accessibilityLabel="Back">
                <Ionicons name="arrow-back" size={21} color="#FFFFFF" />
              </TouchableOpacity>
            ) : null}
            <Text style={styles.headerTitle}>
              {isTelugu ? 'షార్ట్స్' : 'Shorts'}
            </Text>
          </View>

          <View style={styles.topRightGroup}>
            <TouchableOpacity
              style={[styles.topIconBtn, showFilters && styles.topIconBtnActive]}
              onPress={() => setShowFilters((v) => !v)}
              accessibilityLabel="Filter news categories">
              <Ionicons name="options-outline" size={18} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.topIconBtn}
              onPress={() => {
                setDiagInitialTab('status');
                setShowDiagnostics(true);
              }}
              accessibilityLabel="Shorts diagnostics and add URL">
              <Ionicons name="pulse-outline" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        {showFilters ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterChipsRow}>
            {SHORTS_NEWS_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.slug;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setSelectedCategory(cat.slug)}>
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {isTelugu ? cat.name_te : cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}
      </LinearGradient>

      <CommentsModal
        visible={Boolean(commentTarget)}
        storyTitle={commentTarget?.title || ''}
        comments={commentsList}
        isTelugu={isTelugu}
        onClose={() => setCommentTarget(null)}
        onCommentsLoaded={(loaded) => setCommentsList(loaded)}
        onFetchComments={
          commentTarget ? () => ShortsService.fetchComments(commentTarget.id) : undefined
        }
        onSubmitComment={
          commentTarget
            ? (name, txt) => ShortsService.addComment(commentTarget.id, name, txt)
            : undefined
        }
        onAddComment={(newC) => {
          setCommentsList((prev) => [newC, ...prev]);
          if (commentTarget) {
            setShorts((prev) =>
              prev.map((s) =>
                s.id === commentTarget.id ? { ...s, commentsCount: s.commentsCount + 1 } : s
              )
            );
          }
        }}
      />

      <ReportShortModal
        visible={Boolean(reportTarget)}
        shortId={reportTarget?.id || null}
        shortTitle={reportTarget?.title || ''}
        isTelugu={isTelugu}
        onClose={() => setReportTarget(null)}
        onSubmitted={(msg) => Alert.alert(isTelugu ? 'ధన్యవాదాలు' : 'Submitted', msg)}
      />

      <ShortsDiagnosticsModal
        visible={showDiagnostics}
        isTelugu={isTelugu}
        initialTab={diagInitialTab}
        onClose={() => setShowDiagnostics(false)}
        onFeedUpdated={() => loadFeed(1, false, false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
    position: 'relative',
  },
  slide: {
    position: 'relative',
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    paddingHorizontal: 14,
    paddingBottom: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  topLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  topRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topIconBtnActive: {
    backgroundColor: '#E50914',
  },
  filterChipsRow: {
    paddingTop: 10,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(24,24,27,0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  filterChipActive: {
    backgroundColor: '#E50914',
    borderColor: '#E50914',
  },
  filterChipText: {
    color: '#E4E4E7',
    fontSize: 12,
    fontWeight: '700',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  bottomGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 220,
    zIndex: 8,
  },
  rightActions: {
    position: 'absolute',
    right: 12,
    zIndex: 20,
    alignItems: 'center',
    gap: 18,
  },
  actionBtn: {
    alignItems: 'center',
    gap: 3,
  },
  actionLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  bottomOverlay: {
    position: 'absolute',
    left: 14,
    right: 68,
    zIndex: 20,
    gap: 4,
  },
  publisherText: {
    color: '#E4E4E7',
    fontSize: 12.5,
    fontWeight: '700',
  },
  headline: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
    lineHeight: 21,
  },
  description: {
    color: '#D4D4D8',
    fontSize: 12.5,
    lineHeight: 17,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
  },
  stateTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  stateSub: {
    color: '#A1A1AA',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 320,
  },
  emptyActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 6,
  },
  retryBtn: {
    backgroundColor: '#E50914',
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 20,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 20,
  },
  secondaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  footerLoader: {
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
