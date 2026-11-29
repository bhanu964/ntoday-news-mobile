import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Image,
  Share,
  Linking,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NewsArticle, NewsComment } from '@/types/news';
import { APP_CONFIG } from '@/config/appConfig';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { MediaViewer } from './MediaViewer';
import { CommentsModal } from './CommentsModal';
import { FullArticleModal } from './FullArticleModal';
import { CardAudioPlayerBar } from './CardAudioPlayerBar';
import { TranslationService } from '@/services/translationService';
import { LikesService } from '@/services/likesService';
import { StorageService } from '@/services/storageService';
import { NtodayApiService } from '@/services/ntodayApiService';
import {
  TtsPlaybackSnapshot,
  TtsService,
  getNextPlaybackRate,
} from '@/services/ttsService';
import { useLanguage } from '@/context/LanguageContext';

export interface TemplateMetrics {
  photoRatio: number;
  photoHeight: number;
  headlineFontSize: number;
  headlineLineHeight: number;
  headlineBlockHeight: number;
  bodyFontSize: number;
  bodyLineHeight: number;
  bodyBlockHeight: number;
  photoTop: number;
  photoBottom: number;
  headlineStart: number;
  headlineEnd: number;
  bodyStart: number;
  bodyEnd: number;
  metaRowTop: number;
  metaRowBottom: number;
  actionBarTop: number;
  actionBarBottom: number;
  safetyGap: number;
}

/**
 * Semi-rectangular 3:2 hero container ratio (width / height) for feed cards.
 * Avoids 1:1 square side-cropping of 16:9 photos while keeping bold mobile vertical presence.
 */
export const FEED_MEDIA_ASPECT_RATIO = 3 / 2;

/**
 * FIXED TEMPLATE ENGINE:
 * Calculates all layout blocks once per device screen from measured PAGE_HEIGHT and cardWidth.
 * Every card on that device receives the EXACT same pixel positions.
 */
export function computeCardTemplate(pageHeight: number, pageWidth?: number): TemplateMetrics {
  const isShortScreen = pageHeight < 660;
  const isVeryShortScreen = pageHeight < 580;
  const headlineFontSize = isShortScreen ? 17.5 : 18.5;
  const headlineLineHeight = isShortScreen ? 24 : 25.5;
  const bodyFontSize = isShortScreen ? 14 : 15;
  const bodyLineHeight = isShortScreen ? 21.5 : 23;

  const topPadding = 8;       // 8px under photo
  const headlineGap = 4;      // 4px between headline and body

  const effectiveCardWidth = pageWidth && pageWidth > 0 ? pageWidth : Math.round(pageHeight * 0.5);
  const idealSemiRectHeight = Math.round(effectiveCardWidth / FEED_MEDIA_ASPECT_RATIO);
  const maxPhotoHeight = Math.round(pageHeight * (isVeryShortScreen ? 0.41 : 0.43));
  const photoHeight = Math.max(150, Math.min(idealSemiRectHeight, maxPhotoHeight));
  const photoRatio = pageHeight > 0 ? Number((photoHeight / pageHeight).toFixed(4)) : 0.34;
  const headlineBlockHeight = 2 * headlineLineHeight;
  const bodyBlockHeight = 8 * bodyLineHeight;

  const photoTop = 0;
  const photoBottom = photoHeight;
  const headlineStart = photoHeight + topPadding;
  const headlineEnd = headlineStart + headlineBlockHeight;
  const bodyStart = headlineEnd + headlineGap;
  const bodyEnd = bodyStart + bodyBlockHeight;
  const metaRowTop = pageHeight - 88;
  const metaRowBottom = pageHeight - 56;
  const actionBarTop = pageHeight - 56;
  const actionBarBottom = pageHeight;
  const safetyGap = metaRowTop - bodyEnd;

  return {
    photoRatio,
    photoHeight,
    headlineFontSize,
    headlineLineHeight,
    headlineBlockHeight,
    bodyFontSize,
    bodyLineHeight,
    bodyBlockHeight,
    photoTop,
    photoBottom,
    headlineStart,
    headlineEnd,
    bodyStart,
    bodyEnd,
    metaRowTop,
    metaRowBottom,
    actionBarTop,
    actionBarBottom,
    safetyGap,
  };
}

interface NewsCardProps {
  article: NewsArticle;
  currentIndex: number;
  totalCards: number;
  cardHeight?: number;
  cardWidth?: number;
  isTelugu?: boolean;
  isActive?: boolean;
  onBookmarkChange?: (id: string, isBookmarked: boolean) => void;
  onAddComment?: (articleId: string, comment: NewsComment) => void;
  onToggleLike?: (
    articleId: string,
    currentLikes: number
  ) => Promise<{
    newCount: number;
    isLiked: boolean;
    isDisliked?: boolean;
    dislikesCount?: number;
  } | void>;
  onCardPress?: () => void;
  onOpenShorts?: () => void;
}

export function NewsCard({
  article,
  currentIndex,
  totalCards,
  cardHeight,
  cardWidth,
  isTelugu: _propIsTelugu,
  isActive = true,
  onBookmarkChange,
  onAddComment,
  onToggleLike,
  onCardPress,
  onOpenShorts,
}: NewsCardProps) {
  const { isTelugu, t } = useLanguage();
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? Colors.dark : Colors.light;
  const insets = useSafeAreaInsets();

  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const effectiveWidth = cardWidth || (Platform.OS === 'web' ? Math.min(windowWidth, 480) : windowWidth);
  const effectiveHeight = cardHeight || (windowHeight > 0 ? windowHeight - 56 : 700);
  const actionBarLift = Math.min(26, Math.max(insets.bottom + 6, 16));
  const actionBarHeight = 58;
  const bottomReservedHeight = actionBarHeight + actionBarLift + 4;

  // Compute fixed template metrics once from effectiveHeight and effectiveWidth
  const template = computeCardTemplate(effectiveHeight, effectiveWidth);
  const {
    photoHeight,
    headlineFontSize,
    headlineLineHeight,
    bodyFontSize,
    bodyLineHeight,
  } = template;

  // Dynamic exact body line count so text fills available vertical space without ever overlapping the Read More pill
  const reservedChromeHeight = bottomReservedHeight + photoHeight + 46 + 40 + (2 * headlineLineHeight + 6);
  const availableBodyHeight = Math.max(80, effectiveHeight - reservedChromeHeight);
  const maxBodyLines = Math.max(4, Math.floor(availableBodyHeight / bodyLineHeight));

  const [likes, setLikes] = useState(article.likesCount || 0);
  const [hasLiked, setHasLiked] = useState(article.isLiked ?? false);
  const [hasDisliked, setHasDisliked] = useState(article.isDisliked ?? false);
  const [dislikes, setDislikes] = useState(article.dislikesCount || 0);
  const [viewsCount, setViewsCount] = useState(article.viewsCount || 0);
  const [isBookmarked, setIsBookmarked] = useState(article.isBookmarked ?? false);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [showFullArticleModal, setShowFullArticleModal] = useState(false);
  const [ttsSnapshot, setTtsSnapshot] = useState<TtsPlaybackSnapshot>(() => TtsService.getSnapshot());
  const prevIsActiveRef = useRef(isActive);
  const [comments, setComments] = useState<NewsComment[]>(article.comments || []);
  const [commentsCount, setCommentsCount] = useState<number>(
    Math.max(article.commentsCount || 0, (article.comments || []).length)
  );
  const [translatedPatch, setTranslatedPatch] = useState<Partial<NewsArticle> | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);

  // Sync state when article prop changes
  useEffect(() => {
    setLikes(article.likesCount || 0);
    setDislikes(article.dislikesCount || 0);
    setViewsCount(article.viewsCount || 0);
    setHasLiked(article.isLiked ?? false);
    setHasDisliked(article.isDisliked ?? false);
    setIsBookmarked(article.isBookmarked ?? false);
    setCommentsCount(Math.max(article.commentsCount || 0, (article.comments || []).length));
    setTranslatedPatch(null);
    if (article.comments) {
      setComments(article.comments);
    }
  }, [article.id, article.likesCount, article.dislikesCount, article.viewsCount, article.isLiked, article.isDisliked, article.isBookmarked, article.commentsCount, article.comments]);

  // Dynamic on-demand translation to English when English mode is active
  useEffect(() => {
    if (isTelugu) return;
    if (article.title_en && article.content_en) return;

    let cancelled = false;
    setIsTranslating(true);
    TranslationService.translateArticle(article)
      .then((enriched) => {
        if (!cancelled) {
          setTranslatedPatch({
            title_en: enriched.title_en,
            content_en: enriched.content_en,
            summary_en: enriched.summary_en,
            category_en: enriched.category_en,
            authorDesk_en: enriched.authorDesk_en,
            authorName_en: enriched.authorName_en,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsTranslating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isTelugu, article.id, article.title_en, article.content_en]);

  const effectiveArticle: NewsArticle = translatedPatch
    ? { ...article, ...translatedPatch }
    : article;

  // Dynamic bilingual text
  const displayTitle = !isTelugu && effectiveArticle.title_en
    ? effectiveArticle.title_en
    : effectiveArticle.title;
  const rawBody = !isTelugu
    ? (effectiveArticle.content_en || effectiveArticle.summary_en || effectiveArticle.content || effectiveArticle.summary || '')
    : (effectiveArticle.content || effectiveArticle.summary || '');
  const displayBody = rawBody
    .replace(/\r\n/g, '\n')
    .replace(/\n\s*\n+/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();

  // Check if article is from an external source to display in meta row
  const sourceName = article.sourceName || article.sourceCredit || '';
  const isExternalSource = Boolean(
    sourceName &&
    !sourceName.toLowerCase().includes('ntoday') &&
    sourceName.trim().length > 0
  );

  // Subscribe only while this card is active or owns the current TTS session
  useEffect(() => {
    if (!isActive && TtsService.getSnapshot().articleId !== article.id) {
      return;
    }
    const unsubscribe = TtsService.subscribe((snap) => {
      setTtsSnapshot((prev) => {
        const relevant = snap.articleId === article.id || prev.articleId === article.id;
        return relevant ? snap : prev;
      });
    });
    return unsubscribe;
  }, [isActive, article.id]);

  // Stop audio playback when user swipes away from the active card
  useEffect(() => {
    const wasActive = prevIsActiveRef.current;
    prevIsActiveRef.current = isActive;
    if (wasActive && !isActive && TtsService.getSnapshot().articleId === article.id) {
      void TtsService.stop();
    }
  }, [isActive, article.id]);

  const handleLike = () => {
    if (onToggleLike) {
      onToggleLike(article.id, likes).then((res) => {
        if (res) {
          setLikes(res.newCount);
          setHasLiked(res.isLiked);
          if (typeof res.isDisliked === 'boolean') setHasDisliked(res.isDisliked);
          if (typeof res.dislikesCount === 'number') setDislikes(res.dislikesCount);
        }
      });
      if (hasDisliked) {
        setHasDisliked(false);
        setDislikes((d) => Math.max(0, d - 1));
      }
      return;
    }

    const nextLiked = !hasLiked;
    setHasLiked(nextLiked);
    setLikes(nextLiked ? likes + 1 : Math.max(0, likes - 1));
    if (nextLiked && hasDisliked) {
      setHasDisliked(false);
      setDislikes((d) => Math.max(0, d - 1));
    }
    StorageService.getDeviceId().then((devId) => {
      LikesService.toggleReaction(article.id, devId, 'like').then((res) => {
        if (res) {
          setLikes(res.likesCount);
          setDislikes(res.dislikesCount);
          setHasLiked(res.isLiked);
          setHasDisliked(res.isDisliked);
        }
      });
    });
  };

  const handleDislike = () => {
    const nextDisliked = !hasDisliked;
    setHasDisliked(nextDisliked);
    setDislikes((d) => (nextDisliked ? d + 1 : Math.max(0, d - 1)));
    if (nextDisliked && hasLiked) {
      setLikes((l) => Math.max(0, l - 1));
      setHasLiked(false);
    }

    StorageService.getDeviceId().then((devId) => {
      LikesService.toggleReaction(article.id, devId, 'dislike').then((res) => {
        if (res) {
          setLikes(res.likesCount);
          setDislikes(res.dislikesCount);
          setHasLiked(res.isLiked);
          setHasDisliked(res.isDisliked);
        }
      });
    });
  };

  const getShareUrl = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/news/${article.id}`;
    }
    return `${APP_CONFIG.webBaseUrl}/news/${article.id}`;
  };

  const handleShare = async () => {
    try {
      const shareUrl = getShareUrl();
      const prompt = isTelugu ? 'పూర్తి వివరాలు NTODAY NEWS లో చదవండి:' : 'Read full story on NTODAY NEWS:';
      await Share.share({
        message: `${displayTitle}\n\n${prompt}\n${shareUrl}`,
        url: shareUrl,
        title: displayTitle,
      });
    } catch {
      // ignore
    }
  };

  const handleWhatsAppShare = () => {
    const shareUrl = getShareUrl();
    const prompt = isTelugu ? '👉 పూర్తి వార్త కోసం NTODAY NEWS చూడండి:' : '👉 Read full story on NTODAY NEWS:';
    const text = encodeURIComponent(
      `*${displayTitle}*\n\n${displayBody.substring(0, 160)}...\n\n${prompt}\n${shareUrl}`
    );
    Linking.openURL(`whatsapp://send?text=${text}`).catch(() => {
      handleShare();
    });
  };

  const isCardAudioVisible =
    ttsSnapshot.articleId === article.id &&
    ttsSnapshot.status !== 'idle' &&
    ttsSnapshot.status !== 'stopped';

  const handleListenPress = () => {
    const currentSnap = TtsService.getSnapshot();
    if (
      currentSnap.articleId === article.id &&
      currentSnap.status !== 'idle' &&
      currentSnap.status !== 'stopped' &&
      currentSnap.status !== 'error'
    ) {
      if (currentSnap.status === 'playing') {
        void TtsService.pause();
      } else if (currentSnap.status === 'paused') {
        void TtsService.resume();
      }
      return;
    }

    void TtsService.playArticle({
      articleId: article.id,
      title: displayTitle,
      body: rawBody,
      sourceLanguageHint: isTelugu ? 'te' : 'en',
    });
  };

  const handleAudioPlayPause = () => {
    if (ttsSnapshot.status === 'playing') {
      void TtsService.pause();
    } else if (ttsSnapshot.status === 'paused') {
      void TtsService.resume();
    } else {
      handleListenPress();
    }
  };

  const handleCyclePlaybackRate = () => {
    void TtsService.setRate(getNextPlaybackRate(ttsSnapshot.rate));
  };

  const handleSkipBackward = () => {
    void TtsService.skipBackward();
  };

  const handleSkipForward = () => {
    void TtsService.skipForward();
  };

  const handleCloseAudioPlayer = () => {
    void TtsService.stop();
  };

  const handleAddNewComment = (newComment: NewsComment) => {
    const updated = [newComment, ...comments.filter((c) => c.id !== newComment.id)];
    setComments(updated);
    setCommentsCount((prev) => Math.max(prev + 1, updated.length));
    onAddComment?.(article.id, newComment);
  };

  const handleServerCommentsLoaded = (serverComments: NewsComment[]) => {
    setComments(serverComments);
    setCommentsCount((prev) => Math.max(prev, serverComments.length));
  };

  // Format publication time: "8:01 AM" for today, "7d ago" for older
  const formatMetaTime = (publishedAt?: string, fallbackTimeAgo?: string): string => {
    if (!publishedAt) return fallbackTimeAgo || '8:01 AM';
    try {
      const pubDate = new Date(publishedAt);
      const now = new Date();
      const isToday =
        pubDate.getDate() === now.getDate() &&
        pubDate.getMonth() === now.getMonth() &&
        pubDate.getFullYear() === now.getFullYear();

      if (isToday) {
        return pubDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
      }
      return fallbackTimeAgo || '7d ago';
    } catch {
      return fallbackTimeAgo || '8:01 AM';
    }
  };

  const formatCount = (count: number): string => {
    if (count >= 1000) {
      return (count / 1000).toFixed(1) + ' k';
    }
    return String(count);
  };

  // In the bottom-left photo badge, display actual reporter name from live website
  const rawAuthor = (
    (!isTelugu ? effectiveArticle.authorName_en : effectiveArticle.authorName) ||
    effectiveArticle.authorName ||
    ''
  ).trim();
  const rawDesk = (
    (!isTelugu ? effectiveArticle.authorDesk_en : effectiveArticle.authorDesk) ||
    effectiveArticle.authorDesk ||
    ''
  ).trim();
  const rawCatLabel = (
    (!isTelugu ? effectiveArticle.category_en : effectiveArticle.category) ||
    effectiveArticle.category ||
    t.newsTab
  ).trim();
  const isGenericChannelName = !rawAuthor || rawAuthor.toLowerCase().includes('ntoday');
  const reporterPersonName = isGenericChannelName ? '' : rawAuthor;
  const deskOrLocation = rawDesk && !rawDesk.toLowerCase().includes('ntoday')
    ? rawDesk
    : rawCatLabel;

  const bottomBadgeLabel = reporterPersonName
    ? (deskOrLocation && !reporterPersonName.toLowerCase().includes(deskOrLocation.toLowerCase())
        ? `${reporterPersonName} • ${deskOrLocation}`
        : reporterPersonName)
    : deskOrLocation;

  return (
    <View
      style={[
        styles.cardContainer,
        {
          height: effectiveHeight,
          width: effectiveWidth,
          backgroundColor: theme.cardBackground,
        },
      ]}>
      {/* Interactive Card Body: Tap anywhere on photo, text, or meta to toggle header */}
      <Pressable
        onPress={onCardPress}
        style={[styles.cardInteractiveBody, { height: effectiveHeight - bottomReservedHeight }]}>
        {/* 1. UPPER SECTION: SEMI-RECTANGULAR 3:2 PHOTO/VIDEO (Full width, resizeMode cover) */}
        <View
          style={[
            styles.mediaContainer,
            {
              width: effectiveWidth,
              height: photoHeight,
            },
          ]}>
          <MediaViewer
            article={article}
            height={photoHeight}
            isActive={isActive}
          />
          {/* 1. Enlarged Transparent Channel Brand Logo at TOP-LEFT of photo */}
          <View style={styles.photoTopBrandBadge} pointerEvents="none">
            <Image
              source={require('../../assets/images/ntoday-official-logo.png')}
              style={styles.photoTopBrandLogo}
              resizeMode="contain"
            />
          </View>

          {/* 2. Reporter / Location Badge at BOTTOM-LEFT of photo (No redundant "NToday News") */}
          {bottomBadgeLabel ? (
            <View style={styles.photoReporterBottomBadge}>
              <Image
                source={require('../../assets/images/ntoday-reporter-mic.png')}
                style={styles.reporterMicSmallIcon}
                resizeMode="contain"
              />
              <Text style={styles.photoReporterSmallName} numberOfLines={1}>
                {bottomBadgeLabel}
              </Text>
            </View>
          ) : null}
        </View>

        {/* 2. TEXT AREA: HEADLINE (MAX 2 LINES) + EXPANDED BODY PREVIEW + BOTTOM READ MORE PILL */}
        <View style={styles.contentContainer}>
          <View style={styles.textWrapper}>
            {/* Headline */}
            <Text
              style={[
                styles.headlineText,
                {
                  color: theme.text,
                  fontSize: headlineFontSize,
                  lineHeight: headlineLineHeight,
                },
              ]}
              numberOfLines={2}>
              {displayTitle}
            </Text>

            {/* Body Preview Text - dynamically fills the available vertical space without colliding with pill */}
            <Text
              style={[
                styles.bodyText,
                {
                  color: theme.textSecondary,
                  fontSize: bodyFontSize,
                  lineHeight: bodyLineHeight,
                },
              ]}
              numberOfLines={maxBodyLines}>
              {displayBody}
            </Text>
          </View>

          {/* Highly Visible Read More Button - anchored neatly below clipped textWrapper */}
          <View style={styles.readMoreRow}>
            <TouchableOpacity
              style={[
                styles.readMorePill,
                colorScheme === 'light' && {
                  backgroundColor: '#F1F5F9',
                  borderColor: '#CBD5E1',
                },
              ]}
              onPress={() => {
                setShowFullArticleModal(true);
                NtodayApiService.fetchArticleById(article.id)
                  .then((fresh) => {
                    if (fresh && typeof fresh.viewsCount === 'number') {
                      setViewsCount(fresh.viewsCount);
                    }
                  })
                  .catch(() => {});
              }}
              activeOpacity={0.75}
              hitSlop={{ top: 8, bottom: 8, left: 10, right: 10 }}>
              <Text
                style={[
                  styles.readMorePillText,
                  colorScheme === 'light' && { color: '#0F172A' },
                ]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.15}>
                {t.readMore}
              </Text>
              <Ionicons name="arrow-forward-circle" size={16} color="#E50914" />
            </TouchableOpacity>
            {isTranslating && !isTelugu && (
              <Text style={styles.translatingLabel}>{t.translating}</Text>
            )}
          </View>
        </View>

        {/* 3. META ROW: Fixed height 32, pinned just above action bar at bottom: 0 of interactive body */}
        <View style={styles.metaRow}>
          <View style={styles.metaLeft}>
            <Ionicons name="time-outline" size={13} color={theme.textMuted} />
            <Text style={[styles.metaTimeText, { color: theme.textMuted }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
              {formatMetaTime(article.publishedAt, article.timeAgo)}
              {viewsCount > 0
                ? ` · ${formatCount(viewsCount)} ${isTelugu ? 'వీక్షణలు' : 'views'}`
                : ''}
              {isExternalSource ? ` · ${sourceName}` : ''}
            </Text>
          </View>
          <Text style={[styles.metaPagesText, { color: theme.textMuted }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
            {currentIndex} of {totalCards} {t.pagesLabel}
          </Text>
        </View>
      </Pressable>

      {/* 5. FLOATING ROUNDED SYMMETRICAL ACTION BAR: Like, Dislike, Comment | WhatsApp (Center) | Speaker, Share */}
      <View
        style={[
          styles.actionToolbar,
          {
            bottom: actionBarLift,
            height: actionBarHeight,
            backgroundColor: colorScheme === 'dark' ? '#1C1C22' : theme.surface,
            borderColor: colorScheme === 'dark' ? 'rgba(255, 255, 255, 0.1)' : theme.border,
          },
        ]}>
        {/* Left Equal Half (flex: 1): Like, Dislike, Comment */}
        <View style={styles.leftActionGroup}>
          {/* 1. Like (increased icon prominence) */}
          <TouchableOpacity
            style={styles.actionItemRow}
            onPress={handleLike}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={isTelugu ? 'లైక్' : 'Like'}>
            <Ionicons
              name={hasLiked ? 'thumbs-up' : 'thumbs-up-outline'}
              size={24}
              color={hasLiked ? theme.brandRedBright : theme.iconColor}
            />
            {likes > 0 ? (
              <Text style={[styles.actionCountText, { color: hasLiked ? theme.brandRedBright : theme.iconColor }]} maxFontSizeMultiplier={1.1}>
                {formatCount(likes)}
              </Text>
            ) : null}
          </TouchableOpacity>

          {/* 2. Dislike (increased icon prominence) */}
          <TouchableOpacity
            style={styles.actionItemRow}
            onPress={handleDislike}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={isTelugu ? 'డిస్‌లైక్' : 'Dislike'}>
            <Ionicons
              name={hasDisliked ? 'thumbs-down' : 'thumbs-down-outline'}
              size={24}
              color={hasDisliked ? theme.brandRedBright : theme.iconColor}
            />
            {dislikes > 0 ? (
              <Text style={[styles.actionCountText, { color: hasDisliked ? theme.brandRedBright : theme.iconColor }]} maxFontSizeMultiplier={1.1}>
                {formatCount(dislikes)}
              </Text>
            ) : null}
          </TouchableOpacity>

          {/* 3. Comment */}
          <TouchableOpacity
            style={styles.actionItemRow}
            onPress={() => setShowCommentsModal(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={isTelugu ? 'కామెంట్లు' : 'Comments'}>
            <Ionicons name="chatbubble-outline" size={21} color={theme.iconColor} />
            {commentsCount > 0 ? (
              <Text style={[styles.actionCountText, { color: theme.iconColor }]} maxFontSizeMultiplier={1.1}>
                {formatCount(commentsCount)}
              </Text>
            ) : null}
          </TouchableOpacity>
        </View>

        {/* 4. Exact Center: Prominent Emphasized WhatsApp Share CTA */}
        <View style={styles.centerWhatsAppContainer}>
          <TouchableOpacity
            style={styles.whatsAppCircleBtn}
            onPress={handleWhatsAppShare}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={isTelugu ? 'వాట్సాప్‌లో షేర్ చేయండి' : 'Share via WhatsApp'}>
            <Ionicons name="logo-whatsapp" size={26} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Right Equal Half (flex: 1): Shorts Video (immediately after WhatsApp), Speaker, Share */}
        <View style={styles.rightActionGroup}>
          {/* 5. News Shorts Video Icon (immediately right of WhatsApp) */}
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={onOpenShorts}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={isTelugu ? 'న్యూస్ షార్ట్స్' : 'Open News Shorts'}>
            <View style={[styles.shortsVideoIcon, { borderColor: theme.iconColor }]}>
              <Ionicons name="pause" size={11} color={theme.iconColor} />
            </View>
          </TouchableOpacity>

          {/* 6. Speaker / Listen Audio (Red Volume Symbol) */}
          <TouchableOpacity
            style={[styles.iconBtn, isCardAudioVisible && styles.speakerBtnActive]}
            onPress={handleListenPress}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={isTelugu ? 'వార్తను వినండి' : 'Listen to article audio'}>
            <Ionicons name="volume-high" size={23} color="#E50914" />
          </TouchableOpacity>

          {/* 7. Blue Share Arrow */}
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={handleShare}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={isTelugu ? 'షేర్ చేయండి' : 'Share article'}>
            <Ionicons name="arrow-redo" size={22} color={theme.shareBlue} />
          </TouchableOpacity>
        </View>
      </View>

      {/* DEDICATED DARK AUDIO PLAYER BAR (Triggered by Speaker icon) */}
      {isCardAudioVisible && (
        <CardAudioPlayerBar
          snapshot={ttsSnapshot}
          isTelugu={isTelugu}
          bottomOffset={actionBarLift}
          onTogglePlayPause={handleAudioPlayPause}
          onCycleRate={handleCyclePlaybackRate}
          onSkipBackward={handleSkipBackward}
          onSkipForward={handleSkipForward}
          onClose={handleCloseAudioPlayer}
          onRetry={handleListenPress}
        />
      )}

      {/* 6. COMMENTS BOTTOM SHEET */}
      <CommentsModal
        visible={showCommentsModal}
        articleId={article.id}
        storyTitle={displayTitle}
        comments={comments}
        isTelugu={isTelugu}
        onClose={() => setShowCommentsModal(false)}
        onAddComment={handleAddNewComment}
        onCommentsLoaded={handleServerCommentsLoaded}
      />

      {/* 7. FULL ARTICLE SCROLLABLE MODAL */}
      <FullArticleModal
        visible={showFullArticleModal}
        article={effectiveArticle}
        isTelugu={isTelugu}
        onClose={() => setShowFullArticleModal(false)}
        onBookmarkChange={(id, nextBookmarked) => {
          setIsBookmarked(nextBookmarked);
          onBookmarkChange?.(id, nextBookmarked);
        }}
        isBookmarked={isBookmarked}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    overflow: 'hidden',
    position: 'relative',
  },
  cardInteractiveBody: {
    width: '100%',
    position: 'relative',
  },
  // Full-width edge-to-edge media container with exact fixed height
  mediaContainer: {
    width: '100%',
    padding: 0,
    margin: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  // Enlarged transparent Channel Brand Logo at TOP-LEFT of photo (no background container or text)
  photoTopBrandBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'transparent',
    zIndex: 10,
  },
  photoTopBrandLogo: {
    width: 60,
    height: 36,
  },
  // Small Reporter badge attached to bottom-left of photo (like Way2News)
  photoReporterBottomBadge: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(10, 10, 12, 0.84)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderTopRightRadius: 5,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopLeftRadius: 0,
    zIndex: 10,
    maxWidth: '85%',
    borderWidth: 0.8,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  reporterMicSmallIcon: {
    width: 16,
    height: 16,
    marginRight: 4,
  },
  photoReporterSmallName: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  photoReporterSmallDesk: {
    color: '#A1A1AA',
    fontSize: 10,
    fontWeight: '500',
  },
  // Text area starts about 8px below photo, filling available vertical space down to metaRow
  contentContainer: {
    flex: 1,
    paddingLeft: 14,
    paddingRight: 14,
    paddingTop: 8,
    paddingBottom: 38,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  textWrapper: {
    flexShrink: 1,
    overflow: 'hidden',
  },
  readMoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 2,
    zIndex: 2,
  },
  translatingLabel: {
    color: '#A1A1AA',
    fontSize: 11,
    fontStyle: 'italic',
  },
  headlineText: {
    fontWeight: '800',
    marginBottom: 4,
    letterSpacing: 0.1,
  },
  bodyText: {
    fontWeight: '400',
    letterSpacing: 0.1,
  },
  readMorePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#1E1E24',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
    marginTop: 6,
    marginBottom: 2,
    borderWidth: 0.8,
    borderColor: '#3F3F46',
  },
  readMorePillText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
    includeFontPadding: false,
  },
  // Meta Row just above action bar (pinned at bottom: 0 of interactive body, height: 32)
  metaRow: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 14,
    paddingRight: 14,
    zIndex: 5,
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  metaTimeText: {
    fontSize: 12,
    fontWeight: '500',
    includeFontPadding: false,
  },
  metaPagesText: {
    fontSize: 12,
    fontWeight: '500',
    includeFontPadding: false,
  },
  // Floating Rounded Action Bar (lifted cleanly above bottom edge with horizontal breathing room)
  actionToolbar: {
    position: 'absolute',
    bottom: 16,
    left: 12,
    right: 12,
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    elevation: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
    zIndex: 10,
  },
  leftActionGroup: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  rightActionGroup: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  actionItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minWidth: 34,
    height: 44,
    paddingHorizontal: 2,
  },
  actionCountText: {
    fontSize: 12,
    fontWeight: '600',
    includeFontPadding: false,
  },
  iconBtn: {
    minWidth: 38,
    height: 44,
    paddingHorizontal: 4,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speakerBtnActive: {
    backgroundColor: 'rgba(229, 9, 20, 0.14)',
  },
  shortsVideoIcon: {
    width: 24,
    height: 19,
    borderRadius: 5,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Centered & Emphasized Primary WhatsApp CTA Button
  centerWhatsAppContainer: {
    width: 56,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  whatsAppCircleBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#25D366',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    elevation: 4,
    shadowColor: '#25D366',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
  },
});
