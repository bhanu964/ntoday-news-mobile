import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
  Platform,
  AppState,
  Share,
  Image,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NewsComment } from '@/types/news';
import { NewsShort, NewsShortCategory, ShortFeedMixMode } from '@/types/shorts';
import { DEFAULT_NEWS_SHORT_CATEGORIES, ShortsService } from '@/services/shortsService';
import { CommentsModal } from '@/components/CommentsModal';
import { ShortVideoPlayer } from './ShortVideoPlayer';
import { ReportShortModal } from './ReportShortModal';

interface NewsShortsViewProps {
  isTelugu: boolean;
  isActiveScreen?: boolean;
  onBack?: () => void;
}

export function NewsShortsView({
  isTelugu,
  isActiveScreen = true,
  onBack,
}: NewsShortsViewProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const [categories, setCategories] = useState<NewsShortCategory[]>(DEFAULT_NEWS_SHORT_CATEGORIES);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [mixMode, setMixMode] = useState<ShortFeedMixMode>('balanced');

  const [shorts, setShorts] = useState<NewsShort[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedSource, setFeedSource] = useState<string>('tnifa_api');

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [showCaptions, setShowCaptions] = useState<boolean>(true);
  const [expandedDescId, setExpandedDescId] = useState<string | null>(null);
  const [isAppForeground, setIsAppForeground] = useState<boolean>(AppState.currentState === 'active');

  const [commentTarget, setCommentTarget] = useState<NewsShort | null>(null);
  const [commentsList, setCommentsList] = useState<NewsComment[]>([]);
  const [reportTarget, setReportTarget] = useState<NewsShort | null>(null);

  const flatListRef = useRef<FlatList<NewsShort>>(null);
  const activeProgressRef = useRef<{ id: string; watch: number; pct: number }>({ id: '', watch: 0, pct: 0 });
  const containerWidth = Platform.OS === 'web' ? Math.min(windowWidth, 480) : windowWidth;
  const [measuredHeight, setMeasuredHeight] = useState<number>(0);
  const pageHeight = measuredHeight > 0 ? measuredHeight : Math.max(540, windowHeight);

  // Load permitted news categories once
  useEffect(() => {
    ShortsService.fetchCategories().then(setCategories).catch(() => {});
  }, []);

  // Pause active video immediately when app moves to background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setIsAppForeground(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  const loadFeed = useCallback(
    async (targetPage = 1, append = false) => {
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
          mix: mixMode,
        });
        setHasMore(res.hasMore);
        setFeedSource(res.source);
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
          setErrorMsg(err?.message || 'Network unavailable');
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [selectedCategory, mixMode]
  );

  useEffect(() => {
    loadFeed(1, false);
  }, [loadFeed]);

  // Prefetch next short's thumbnail cleanly and flush previous short's watch telemetry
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
        message: `${short.title}\n\nSource: ${short.attribution}\n${short.originalUrl}`,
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
      {/* 1. MIDDLE FULL-SCREEN VERTICAL SHORTS FEED */}
      {loading && shorts.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#E50914" />
          <Text style={styles.stateText}>
            {isTelugu ? 'న్యూస్ షార్ట్స్ లోడ్ అవుతున్నాయి...' : 'Loading News Shorts...'}
          </Text>
        </View>
      ) : errorMsg && shorts.length === 0 ? (
        <View style={styles.centerBox}>
          <Ionicons name="cloud-offline-outline" size={50} color="#E50914" />
          <Text style={styles.stateTitle}>
            {isTelugu ? 'షార్ట్స్ లోడ్ కాలేదు' : 'Could Not Load News Shorts'}
          </Text>
          <Text style={styles.stateText}>{errorMsg}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => loadFeed(1, false)}>
            <Text style={styles.retryBtnText}>{isTelugu ? 'మళ్లీ ప్రయత్నించండి' : 'Retry'}</Text>
          </TouchableOpacity>
        </View>
      ) : shorts.length === 0 ? (
        <View style={styles.centerBox}>
          <Ionicons name="videocam-outline" size={50} color="#71717A" />
          <Text style={styles.stateTitle}>
            {isTelugu ? 'ఈ విభాగంలో షార్ట్స్ లేవు' : 'No News Shorts Available'}
          </Text>
          <Text style={styles.stateText}>
            {isTelugu
              ? 'వేరే వార్తా విభాగాన్ని ఎంచుకోండి లేదా రీలోడ్ చేయండి.'
              : 'Try another news category or refresh to check new updates.'}
          </Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => {
              setSelectedCategory('all');
              setMixMode('balanced');
              loadFeed(1, false);
            }}>
            <Text style={styles.retryBtnText}>{isTelugu ? 'అన్ని వార్తలు చూడండి' : 'Show All News'}</Text>
          </TouchableOpacity>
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
          removeClippedSubviews={Platform.OS !== 'web'}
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
            const catLabel = isTelugu ? item.categoryNameTe : item.categoryName;
            const descExpanded = expandedDescId === item.id;

            return (
              <View style={[styles.slide, { height: pageHeight, width: containerWidth }]}>
                <ShortVideoPlayer
                  short={item}
                  isActive={isCurrent}
                  isScreenActive={isPlayerWindowVisible}
                  isMuted={isMuted}
                  isPaused={isPaused}
                  showCaptions={showCaptions}
                  isTelugu={isTelugu}
                  onTogglePlayPause={() => setIsPaused((p) => !p)}
                  onProgressReport={handleProgressReport}
                />

                {/* Bottom Gradient Scrim for legible overlays */}
                <LinearGradient
                  colors={['transparent', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0.88)']}
                  style={styles.bottomGradient}
                  pointerEvents="none"
                />

                {/* RIGHT-SIDE ACTIONS: Like, Comment, Share, Bookmark, Mute, Report */}
                <View style={[styles.rightActions, { bottom: Math.max(insets.bottom + 24, 34) }]}>
                  <TouchableOpacity style={styles.actionBtn} onPress={() => handleLike(item)}>
                    <Ionicons
                      name={item.isLiked ? 'heart' : 'heart-outline'}
                      size={27}
                      color={item.isLiked ? '#E50914' : '#FFFFFF'}
                    />
                    <Text style={styles.actionLabel}>{item.likesCount}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => {
                      setCommentsList([]);
                      setCommentTarget(item);
                    }}>
                    <Ionicons name="chatbubble-ellipses-outline" size={25} color="#FFFFFF" />
                    <Text style={styles.actionLabel}>{item.commentsCount}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.actionBtn} onPress={() => handleBookmark(item)}>
                    <Ionicons
                      name={item.isBookmarked ? 'bookmark' : 'bookmark-outline'}
                      size={25}
                      color={item.isBookmarked ? '#FACC15' : '#FFFFFF'}
                    />
                    <Text style={styles.actionLabel}>
                      {isTelugu ? 'సేవ్' : item.bookmarksCount || 'Save'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.actionBtn} onPress={() => handleShare(item)}>
                    <Ionicons name="share-social-outline" size={25} color="#FFFFFF" />
                    <Text style={styles.actionLabel}>{isTelugu ? 'షేర్' : 'Share'}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.actionBtn} onPress={() => setIsMuted((m) => !m)}>
                    <Ionicons name={isMuted ? 'volume-mute' : 'volume-high'} size={23} color="#FFFFFF" />
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.actionBtn} onPress={() => setReportTarget(item)}>
                    <Ionicons name="flag-outline" size={21} color="#E4E4E7" />
                  </TouchableOpacity>
                </View>

                {/* BOTTOM-LEFT OVERLAY: Category/Location, Publisher, Headline, Description, Attribution & Date */}
                <View style={[styles.bottomOverlay, { bottom: Math.max(insets.bottom + 20, 28) }]}>
                  <View style={styles.badgesRow}>
                    {item.isBreaking ? (
                      <View style={styles.breakingTag}>
                        <Text style={styles.breakingTagText}>BREAKING</Text>
                      </View>
                    ) : null}
                    <View style={styles.catTag}>
                      <Text style={styles.catTagText}>{catLabel}</Text>
                    </View>
                    <View style={styles.locTag}>
                      <Ionicons name="location-outline" size={11} color="#E2E8F0" />
                      <Text style={styles.locTagText}>{item.eventLocation}</Text>
                    </View>
                    {item.isSample ? (
                      <View style={styles.sampleTag}>
                        <Text style={styles.sampleTagText}>SAMPLE</Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.publisherRow}>
                    <Ionicons name="shield-checkmark" size={14} color="#38BDF8" />
                    <Text style={styles.publisherName} numberOfLines={1}>
                      {item.publisherName}
                    </Text>
                    <Text style={styles.dotSep}>•</Text>
                    <Text style={styles.platformBadge}>{item.sourcePlatform.toUpperCase()}</Text>
                  </View>

                  <Text style={styles.headline} numberOfLines={2}>
                    {item.title}
                  </Text>

                  {item.description ? (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => setExpandedDescId(descExpanded ? null : item.id)}>
                      <Text style={styles.description} numberOfLines={descExpanded ? 5 : 2}>
                        {item.description}
                      </Text>
                    </TouchableOpacity>
                  ) : null}

                  <Text style={styles.attributionLine} numberOfLines={1}>
                    {isTelugu ? 'మూలం: ' : 'Attribution: '}
                    {item.attribution} • {item.timeAgo}
                  </Text>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* 2. TOP OVERLAY HEADER: Back + News Shorts Title + Mode/Captions + Category Selector */}
      <LinearGradient
        colors={['rgba(0,0,0,0.85)', 'rgba(0,0,0,0.45)', 'transparent']}
        style={[styles.topOverlay, { paddingTop: Math.max(insets.top + 6, 12) }]}>
        <View style={styles.topRow}>
          <View style={styles.topLeft}>
            {onBack ? (
              <TouchableOpacity style={styles.backBtn} onPress={onBack} accessibilityLabel="Back to Feed">
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            ) : null}
            <View style={styles.titleWrap}>
              <View style={styles.liveRedDot} />
              <Text style={styles.headerTitle}>
                {isTelugu ? 'న్యూస్ షార్ట్స్' : 'News Shorts'}
              </Text>
            </View>
          </View>

          <View style={styles.topRightControls}>
            <TouchableOpacity
              style={[styles.mixPill, mixMode === 'trending' && styles.mixPillActive]}
              onPress={() => setMixMode((m) => (m === 'balanced' ? 'trending' : 'balanced'))}>
              <Ionicons name="flame-outline" size={13} color="#FFFFFF" />
              <Text style={styles.mixPillText}>
                {mixMode === 'trending' ? (isTelugu ? 'ట్రెండింగ్' : 'Trending') : 'TNIFA'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.ccPill, showCaptions && styles.ccPillActive]}
              onPress={() => setShowCaptions((c) => !c)}>
              <Text style={styles.mixPillText}>CC</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryChipsRow}>
          {categories.map((cat) => {
            const active = selectedCategory === cat.slug;
            const label = isTelugu ? cat.name_te || cat.name : cat.name;
            return (
              <TouchableOpacity
                key={cat.id}
                style={[styles.catChip, active && styles.catChipActive]}
                onPress={() => setSelectedCategory(cat.slug)}>
                <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {feedSource === 'sample' ? (
          <View style={styles.sampleNoticeBar}>
            <Text style={styles.sampleNoticeText}>
              {isTelugu
                ? 'ఆఫ్‌లైన్ శాంపిల్ డెమో • లైవ్ సర్వర్ అందుబాటులో ఉన్నప్పుడు నిజమైన వార్తలు కనిపిస్తాయి'
                : 'Sample Demo Content (Offline Mode)'}
            </Text>
          </View>
        ) : null}
      </LinearGradient>

      {/* Comments Modal for News Shorts */}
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

      {/* Report Content Modal */}
      <ReportShortModal
        visible={Boolean(reportTarget)}
        shortId={reportTarget?.id || null}
        shortTitle={reportTarget?.title || ''}
        isTelugu={isTelugu}
        onClose={() => setReportTarget(null)}
        onSubmitted={(msg) => Alert.alert(isTelugu ? 'ధన్యవాదాలు' : 'Submitted', msg)}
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
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    paddingBottom: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveRedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E50914',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  topRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mixPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  mixPillActive: {
    backgroundColor: '#E50914',
  },
  mixPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  ccPill: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  ccPillActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.85)',
  },
  categoryChipsRow: {
    paddingHorizontal: 14,
    gap: 8,
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  catChipActive: {
    backgroundColor: '#E50914',
    borderColor: '#E50914',
  },
  catChipText: {
    color: '#E4E4E7',
    fontSize: 12,
    fontWeight: '700',
  },
  catChipTextActive: {
    color: '#FFFFFF',
  },
  sampleNoticeBar: {
    marginTop: 6,
    marginHorizontal: 14,
    backgroundColor: 'rgba(245, 158, 11, 0.24)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  sampleNoticeText: {
    color: '#FDE68A',
    fontSize: 10.5,
    fontWeight: '700',
  },
  bottomGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 290,
    zIndex: 8,
  },
  rightActions: {
    position: 'absolute',
    right: 12,
    zIndex: 20,
    alignItems: 'center',
    gap: 16,
  },
  actionBtn: {
    alignItems: 'center',
    gap: 3,
  },
  actionLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  bottomOverlay: {
    position: 'absolute',
    left: 14,
    right: 72,
    zIndex: 20,
    gap: 5,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  breakingTag: {
    backgroundColor: '#E50914',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  breakingTagText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
  },
  catTag: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  catTagText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  locTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  locTagText: {
    color: '#E2E8F0',
    fontSize: 10.5,
    fontWeight: '600',
  },
  sampleTag: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  sampleTagText: {
    color: '#000000',
    fontSize: 9.5,
    fontWeight: '900',
  },
  publisherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  publisherName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    maxWidth: 190,
  },
  dotSep: {
    color: '#A1A1AA',
    fontSize: 12,
  },
  platformBadge: {
    color: '#93C5FD',
    fontSize: 10,
    fontWeight: '800',
  },
  headline: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
    lineHeight: 21,
  },
  description: {
    color: '#E4E4E7',
    fontSize: 12.5,
    lineHeight: 17,
  },
  attributionLine: {
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '600',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 10,
  },
  stateTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  stateText: {
    color: '#A1A1AA',
    fontSize: 13,
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: '#E50914',
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 20,
    marginTop: 6,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  footerLoader: {
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
