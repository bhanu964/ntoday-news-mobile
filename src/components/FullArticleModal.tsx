import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  Image,
  Platform,
  Share,
  Linking,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NewsArticle } from '@/types/news';
import { APP_CONFIG } from '@/config/appConfig';
import { useLanguage } from '@/context/LanguageContext';
import { usePreferences } from '@/context/PreferencesContext';
import { TranslationService } from '@/services/translationService';
import { TtsPlaybackSnapshot, TtsService } from '@/services/ttsService';
import { ArticleAudioPlayer } from './ArticleAudioPlayer';

interface FullArticleModalProps {
  visible: boolean;
  article: NewsArticle | null;
  isTelugu?: boolean;
  onClose: () => void;
  onBookmarkChange?: (id: string, isBookmarked: boolean) => void;
  isBookmarked?: boolean;
}

export function FullArticleModal({
  visible,
  article,
  isTelugu: propIsTelugu,
  onClose,
  onBookmarkChange,
  isBookmarked = false,
}: FullArticleModalProps) {
  const insets = useSafeAreaInsets();
  const { isTelugu: ctxIsTelugu, t } = useLanguage();
  const { fontScale, palette, resolvedAppearance } = usePreferences();
  const isLight = resolvedAppearance === 'light';
  const isTelugu = propIsTelugu !== undefined ? propIsTelugu : ctxIsTelugu;
  const [translatedPatch, setTranslatedPatch] = useState<Partial<NewsArticle> | null>(null);
  const [ttsSnapshot, setTtsSnapshot] = useState<TtsPlaybackSnapshot>(() => TtsService.getSnapshot());
  const wasVisibleRef = useRef<boolean>(visible);
  const prevArticleIdRef = useRef<string | undefined>(article?.id);

  useEffect(() => {
    const unsubscribe = TtsService.subscribe(setTtsSnapshot);
    return () => {
      unsubscribe();
      const activeId = TtsService.getSnapshot().articleId;
      if (activeId && activeId === prevArticleIdRef.current) {
        void TtsService.stop();
      }
    };
  }, []);

  useEffect(() => {
    setTranslatedPatch(null);
    const prevVisible = wasVisibleRef.current;
    const prevId = prevArticleIdRef.current;
    wasVisibleRef.current = visible;
    prevArticleIdRef.current = article?.id;

    // Stop active speech when this modal closes or switches to a different article
    if ((prevVisible && !visible) || (visible && prevId && article?.id && prevId !== article.id)) {
      void TtsService.stop();
    }
  }, [article?.id, visible]);

  useEffect(() => {
    if (!visible || !article || isTelugu) return;
    if (article.title_en && article.content_en) return;
    let cancelled = false;
    TranslationService.translateArticle(article).then((enriched) => {
      if (!cancelled) {
        setTranslatedPatch({
          title_en: enriched.title_en,
          content_en: enriched.content_en,
          category_en: enriched.category_en,
          authorDesk_en: enriched.authorDesk_en,
          authorName_en: enriched.authorName_en,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [visible, article?.id, isTelugu]);

  if (!article) return null;

  const effectiveArticle: NewsArticle = translatedPatch
    ? { ...article, ...translatedPatch }
    : article;

  const displayTitle = !isTelugu && effectiveArticle.title_en
    ? effectiveArticle.title_en
    : effectiveArticle.title;
  const fullContent = !isTelugu && effectiveArticle.content_en
    ? effectiveArticle.content_en
    : effectiveArticle.content || effectiveArticle.summary || '';
  const displayCategory = !isTelugu
    ? (effectiveArticle.category_en || effectiveArticle.category || 'News')
    : (effectiveArticle.category || 'వార్తలు');
  const paragraphs = fullContent
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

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
      `*${displayTitle}*\n\n${paragraphs[0] || ''}\n\n${prompt}\n${shareUrl}`
    );
    Linking.openURL(`whatsapp://send?text=${text}`).catch(() => {
      handleShare();
    });
  };

  const isThisArticleSession = ttsSnapshot.articleId === article.id;
  const isPlayingThisArticle = isThisArticleSession && ttsSnapshot.status === 'playing';
  const isPausedThisArticle = isThisArticleSession && ttsSnapshot.status === 'paused';
  const isPreparingThisArticle = isThisArticleSession && ttsSnapshot.status === 'preparing';

  const startArticleSpeech = () => {
    void TtsService.playArticle({
      articleId: article.id,
      title: displayTitle,
      body: fullContent,
      sourceLanguageHint: isTelugu ? 'te' : 'en',
    });
  };

  const handleListenPress = () => {
    if (isPlayingThisArticle) {
      void TtsService.pause();
      return;
    }
    if (isPausedThisArticle) {
      void TtsService.resume();
      return;
    }
    startArticleSpeech();
  };

  const handleAudioStop = () => {
    void TtsService.stop();
  };

  const handleCloseModal = () => {
    void TtsService.stop();
    onClose();
  };

  const listenLabel = isPlayingThisArticle
    ? t.ttsPause
    : isPausedThisArticle
    ? t.ttsResume
    : t.ttsListen;

  const listenIcon: keyof typeof Ionicons.glyphMap = isPlayingThisArticle
    ? 'pause'
    : isPausedThisArticle
    ? 'play'
    : 'volume-high-outline';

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
  const isGenericChannelName = !rawAuthor || rawAuthor.toLowerCase().includes('ntoday');
  const reporterName = isGenericChannelName ? (rawDesk || (isTelugu ? 'డెస్క్' : 'Desk')) : rawAuthor;
  const reporterDesk = isGenericChannelName ? '' : rawDesk;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={handleCloseModal}
      statusBarTranslucent>
      <View
        style={[
          styles.modalRoot,
          { paddingTop: Math.max(insets.top, 16), backgroundColor: palette.background },
        ]}>
        <StatusBar style={isLight ? 'dark' : 'light'} />

        {/* 1. TOP NAV HEADER */}
        <View
          style={[
            styles.topHeader,
            { backgroundColor: palette.surface, borderBottomColor: palette.border },
          ]}>
          <TouchableOpacity
            style={[styles.closeBtn, { backgroundColor: palette.surfaceElevated }]}
            onPress={handleCloseModal}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={isTelugu ? 'వార్తను మూసివేయండి' : 'Close article'}>
            <Ionicons name="close" size={24} color={palette.textPrimary} />
          </TouchableOpacity>

          <View style={styles.headerBrandBox}>
            <Image
              source={require('../../assets/images/ntoday-official-logo.png')}
              style={styles.headerLogo}
              resizeMode="contain"
            />
            <Text style={[styles.headerBrandText, { color: palette.textPrimary }]} numberOfLines={1}>
              NTODAY NEWS
            </Text>
          </View>

          <View style={styles.headerRightActions}>
            {/* 1. Existing Share button */}
            <TouchableOpacity
              style={[styles.headerActionBtn, { backgroundColor: palette.surfaceElevated }]}
              onPress={handleShare}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={isTelugu ? 'షేర్ చేయండి' : 'Share article'}>
              <Ionicons name="share-social-outline" size={19} color={palette.textPrimary} />
            </TouchableOpacity>

            {/* 2. Existing WhatsApp Share button */}
            <TouchableOpacity
              style={[styles.headerActionBtn, { backgroundColor: palette.surfaceElevated }]}
              onPress={handleWhatsAppShare}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="WhatsApp">
              <Ionicons name="logo-whatsapp" size={19} color="#25D366" />
            </TouchableOpacity>

            {/* 3. New Speaker / Listen button */}
            <TouchableOpacity
              style={[
                styles.headerListenBtn,
                !isPlayingThisArticle &&
                  !isPreparingThisArticle &&
                  !isPausedThisArticle && {
                    backgroundColor: palette.surfaceElevated,
                    borderColor: palette.border,
                  },
                (isPlayingThisArticle || isPreparingThisArticle) && styles.headerListenBtnActive,
                isPausedThisArticle && styles.headerListenBtnPaused,
              ]}
              onPress={handleListenPress}
              activeOpacity={0.75}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={listenLabel}>
              <Ionicons
                name={listenIcon}
                size={16}
                color={
                  isPlayingThisArticle || isPreparingThisArticle || isPausedThisArticle
                    ? '#FFFFFF'
                    : palette.textPrimary
                }
              />
              <Text
                style={[
                  styles.headerListenText,
                  !isPlayingThisArticle &&
                    !isPreparingThisArticle &&
                    !isPausedThisArticle && { color: palette.textPrimary },
                ]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.1}>
                {listenLabel}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. SCROLLABLE ARTICLE BODY */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 60 },
          ]}
          showsVerticalScrollIndicator={true}
          bounces={true}>
          {/* Hero News Photo */}
          <View style={styles.heroImageWrapper}>
            <Image
              source={{ uri: article.imageUrl }}
              style={styles.heroImage}
              resizeMode="cover"
            />
            {/* Category tag on image */}
            <View style={styles.categoryBadge}>
              <Text style={styles.categoryBadgeText}>{displayCategory}</Text>
            </View>
          </View>

          {/* Article Title */}
          <Text
            style={[
              styles.articleTitle,
              {
                color: palette.textPrimary,
                fontSize: Math.round(20 * fontScale),
                lineHeight: Math.round(28 * fontScale),
              },
            ]}>
            {displayTitle}
          </Text>

          {/* Reporter & Metadata Bar */}
          <View
            style={[
              styles.reporterMetaBar,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <View style={styles.reporterInfoLeft}>
              <Image
                source={require('../../assets/images/ntoday-reporter-mic.png')}
                style={styles.reporterMicIcon}
                resizeMode="contain"
              />
              <View>
                <Text style={[styles.reporterNameText, { color: palette.textPrimary }]}>
                  {reporterName}
                </Text>
                <Text style={[styles.reporterDeskText, { color: palette.textMuted }]}>
                  {reporterDesk}
                </Text>
              </View>
            </View>

            <View style={styles.pubTimeBox}>
              <Ionicons name="time-outline" size={13} color={palette.textMuted} />
              <Text style={[styles.pubTimeText, { color: palette.textMuted }]}>
                {article.timeAgo || 'Just now'}
              </Text>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: palette.border }]} />

          {/* Full Telugu Article Paragraphs */}
          <View style={styles.articleBodyContainer}>
            {paragraphs.map((p, idx) => (
              <Text
                key={idx}
                style={[
                  styles.paragraphText,
                  {
                    color: palette.textSecondary,
                    fontSize: Math.round(16 * fontScale),
                    lineHeight: Math.round(26 * fontScale),
                  },
                ]}>
                {p}
              </Text>
            ))}
          </View>

          {/* Bottom Share Box */}
          <View
            style={[
              styles.bottomShareCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <Text style={[styles.bottomShareTitle, { color: palette.textPrimary }]}>
              {isTelugu ? 'ఈ వార్తను మీ మిత్రులతో పంచుకోండి' : 'Share this news story with your friends'}
            </Text>
            <View style={styles.bottomShareBtnRow}>
              <TouchableOpacity
                style={[
                  styles.nativeSharePill,
                  { backgroundColor: palette.surfaceElevated },
                ]}
                onPress={handleShare}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={isTelugu ? 'షేర్ చేయండి' : 'Share'}>
                <Ionicons name="share-outline" size={18} color={palette.textPrimary} />
                <Text style={[styles.nativeSharePillText, { color: palette.textPrimary }]}>
                  {isTelugu ? 'షేర్ చేయండి' : 'Share'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.whatsAppSharePill}
                onPress={handleWhatsAppShare}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="WhatsApp">
                <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />
                <Text style={styles.whatsAppPillText}>WhatsApp</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.listenSharePill,
                  (isPlayingThisArticle || isPreparingThisArticle) && styles.listenSharePillActive,
                ]}
                onPress={handleListenPress}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={listenLabel}>
                <Ionicons name={listenIcon} size={18} color="#FFFFFF" />
                <Text style={styles.listenSharePillText}>{listenLabel}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Dismiss button at bottom */}
          <TouchableOpacity
            style={[
              styles.dismissBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
            onPress={handleCloseModal}
            activeOpacity={0.8}>
            <Ionicons name="arrow-back" size={16} color={palette.textPrimary} />
            <Text style={[styles.dismissBtnText, { color: palette.textPrimary }]}>
              {isTelugu ? 'ఫీడ్‌కి తిరిగి వెళ్లండి' : 'Back to Feed'}
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Compact Non-Overlay Mini Audio Player docked below ScrollView */}
        {isThisArticleSession ? (
          <ArticleAudioPlayer
            snapshot={ttsSnapshot}
            bottomInset={insets.bottom}
            onPlayPause={handleListenPress}
            onStop={handleAudioStop}
            onRetry={startArticleSpeech}
          />
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    backgroundColor: '#09090B',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#0E0E12',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#27272A',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1E1E24',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBrandBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    marginHorizontal: 6,
  },
  headerLogo: {
    width: 18,
    height: 16,
  },
  headerBrandText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  headerActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1E1E24',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerListenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 17,
    backgroundColor: '#1E1E24',
    borderWidth: 1,
    borderColor: '#3F3F46',
  },
  headerListenBtnActive: {
    backgroundColor: '#E50914',
    borderColor: '#E50914',
  },
  headerListenBtnPaused: {
    backgroundColor: '#0A1E46',
    borderColor: '#3B82F6',
  },
  headerListenText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  heroImageWrapper: {
    width: '100%',
    height: 220,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#18181B',
    marginBottom: 14,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  categoryBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: '#E50914',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
  },
  categoryBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  articleTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 28,
    marginBottom: 12,
  },
  reporterMetaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#141418',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 0.8,
    borderColor: '#27272A',
    marginBottom: 14,
  },
  reporterInfoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reporterMicIcon: {
    width: 20,
    height: 20,
  },
  reporterNameText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  reporterDeskText: {
    color: '#A1A1AA',
    fontSize: 10.5,
    fontWeight: '500',
  },
  pubTimeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pubTimeText: {
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '500',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#27272A',
    marginBottom: 16,
  },
  articleBodyContainer: {
    gap: 14,
    marginBottom: 24,
  },
  paragraphText: {
    color: '#E4E4E7',
    fontSize: 16,
    lineHeight: 26,
    fontWeight: '400',
  },
  bottomShareCard: {
    backgroundColor: '#141418',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 0.8,
    borderColor: '#27272A',
    marginBottom: 16,
    gap: 12,
  },
  bottomShareTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  bottomShareBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    width: '100%',
    justifyContent: 'center',
  },
  whatsAppSharePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#25D366',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
  },
  whatsAppPillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  nativeSharePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#27272A',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
  },
  nativeSharePillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  listenSharePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0A1E46',
    borderWidth: 1,
    borderColor: '#3B82F6',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
  },
  listenSharePillActive: {
    backgroundColor: '#E50914',
    borderColor: '#E50914',
  },
  listenSharePillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  dismissBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1F1F24',
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 0.8,
    borderColor: '#3F3F46',
  },
  dismissBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
