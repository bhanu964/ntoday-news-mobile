import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AccountThemePalette } from '@/context/PreferencesContext';
import { NewsArticle } from '@/types/news';
import { NewsShort } from '@/types/shorts';
import {
  SubmissionStatus,
  UserCommentHistoryItem,
  UserProfile,
  UserSubmission,
} from '@/types/user';
import { APP_CONFIG } from '@/config/appConfig';
import { AccountService } from '@/services/accountService';
import { ShortsService } from '@/services/shortsService';
import { StorageService } from '@/services/storageService';
import {
  AccountBanner,
  AccountEmptyState,
  AccountSubHeader,
} from './AccountShared';

const STATUS_META: Record<
  SubmissionStatus,
  { color: string; en: string; te: string }
> = {
  pending: { color: '#F59E0B', en: 'Pending', te: 'పెండింగ్‌లో ఉంది' },
  under_review: { color: '#3B82F6', en: 'Under Review', te: 'పరిశీలనలో ఉంది' },
  approved: { color: '#10B981', en: 'Approved', te: 'ఆమోదించబడింది' },
  published: { color: '#10B981', en: 'Published', te: 'ప్రచురించబడింది' },
  rejected: { color: '#EF4444', en: 'Rejected', te: 'తిరస్కరించబడింది' },
};

/* ============================================================================
 * 1. MY SUBMISSIONS SCREEN
 * ========================================================================== */
export function MySubmissionsScreen({
  profile,
  palette,
  isTelugu,
  onBack,
}: {
  profile: UserProfile | null;
  palette: AccountThemePalette;
  isTelugu: boolean;
  onBack: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<UserSubmission[]>([]);
  const [backendConfigured, setBackendConfigured] = useState(false);
  const [selected, setSelected] = useState<UserSubmission | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | SubmissionStatus>('all');

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    const res = await AccountService.fetchUserSubmissions(profile?.mobile);
    setItems(res.items);
    setBackendConfigured(res.backendConfigured);
    setLoading(false);
  }, [profile?.mobile]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  const filtered =
    statusFilter === 'all' ? items : items.filter((i) => i.status === statusFilter);

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <AccountSubHeader
        title={isTelugu ? 'నా వార్తా కథనాలు' : 'My Submissions'}
        onBack={onBack}
        palette={palette}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {!backendConfigured ? (
          <AccountBanner
            type="info"
            palette={palette}
            message={
              isTelugu
                ? 'రిపోర్టర్ కథనాల స్టేటస్ API ఇంకా సర్వర్‌లో జోడించబడలేదు. మీరు వెబ్ పోర్టల్‌లో మీ కథనాలను చూడవచ్చు.'
                : 'Backend mobile submissions endpoint (/api/submissions) is not deployed yet on ntodaynews.com. You can manage submissions on the web reporter portal.'
            }
          />
        ) : null}

        {/* Status Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}>
          {(
            ['all', 'pending', 'under_review', 'approved', 'published', 'rejected'] as const
          ).map((st) => {
            const active = statusFilter === st;
            const label =
              st === 'all'
                ? isTelugu
                  ? 'అన్నీ'
                  : 'All'
                : isTelugu
                ? STATUS_META[st].te
                : STATUS_META[st].en;
            return (
              <TouchableOpacity
                key={st}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.accent : palette.surface,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
                onPress={() => setStatusFilter(st)}>
                <Text
                  style={{
                    color: active ? '#FFFFFF' : palette.textSecondary,
                    fontSize: 12,
                    fontWeight: '700',
                  }}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {loading ? (
          <ActivityIndicator size="large" color={palette.accent} style={{ marginTop: 40 }} />
        ) : filtered.length === 0 ? (
          <AccountEmptyState
            icon="newspaper-outline"
            title={
              isTelugu ? 'సమర్పించిన కథనాలు లేవు' : 'No Submissions Found'
            }
            subtitle={
              isTelugu
                ? 'మీరు సమర్పించిన వార్తలు, ఫోటోలు, వీడియోలు మరియు వాటి ఆమోద స్థితి ఇక్కడ కనిపిస్తాయి.'
                : 'News tips, photos, videos, and reports you submit will appear here once synced with your account.'
            }
            palette={palette}
            actionLabel={isTelugu ? 'రిపోర్టర్ పోర్టల్ తెరవండి' : 'Open Reporter Portal'}
            onAction={() => Linking.openURL(APP_CONFIG.officialLinks.reporterPortal)}
          />
        ) : (
          filtered.map((item) => {
            const meta = STATUS_META[item.status] || STATUS_META.pending;
            return (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.submissionCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
                onPress={() => setSelected(item)}>
                <View style={styles.submissionTop}>
                  <Text style={[styles.submissionTitle, { color: palette.textPrimary }]} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <View style={[styles.statusBadge, { backgroundColor: `${meta.color}22` }]}>
                    <Text style={[styles.statusBadgeText, { color: meta.color }]}>
                      {isTelugu ? meta.te : meta.en}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.submissionDate, { color: palette.textMuted }]}>
                  {new Date(item.submittedAt).toLocaleDateString()}
                </Text>
                {item.status === 'rejected' && item.rejectionReason ? (
                  <Text style={[styles.rejectionPreview, { color: palette.danger }]} numberOfLines={2}>
                    {isTelugu ? 'కారణం: ' : 'Reason: '}
                    {item.rejectionReason}
                  </Text>
                ) : null}
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* Detail Modal */}
      <Modal
        visible={Boolean(selected)}
        animationType="slide"
        transparent
        onRequestClose={() => setSelected(null)}>
        <View style={styles.detailBackdrop}>
          <View
            style={[
              styles.detailCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <View style={styles.detailHeader}>
              <Text style={[styles.detailHeaderTitle, { color: palette.textPrimary }]}>
                {isTelugu ? 'సమర్పణ వివరాలు' : 'Submission Details'}
              </Text>
              <TouchableOpacity onPress={() => setSelected(null)}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </TouchableOpacity>
            </View>
            {selected ? (
              <View style={{ gap: 10 }}>
                <Text style={[styles.submissionTitle, { color: palette.textPrimary }]}>
                  {selected.title}
                </Text>
                {selected.summary ? (
                  <Text style={{ color: palette.textSecondary, fontSize: 13.5, lineHeight: 20 }}>
                    {selected.summary}
                  </Text>
                ) : null}
                {selected.status === 'rejected' && selected.rejectionReason ? (
                  <AccountBanner
                    type="error"
                    palette={palette}
                    message={`${isTelugu ? 'తిరస్కరణ కారణం: ' : 'Rejection Reason: '}${selected.rejectionReason}`}
                  />
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

/* ============================================================================
 * 2. READING HISTORY SCREEN
 * ========================================================================== */
export function ReadingHistoryScreen({
  palette,
  isTelugu,
  onBack,
  onOpenArticle,
  onHistoryChanged,
}: {
  palette: AccountThemePalette;
  isTelugu: boolean;
  onBack: () => void;
  onOpenArticle: (article: NewsArticle) => void;
  onHistoryChanged: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [metaMap, setMetaMap] = useState<Record<string, string>>({});
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    const [ids, meta] = await Promise.all([
      StorageService.getReadArticleIds(),
      StorageService.getReadHistoryMeta(),
    ]);
    const resolved = await AccountService.resolveArticlesByIds(ids);
    setArticles(resolved);
    setMetaMap(meta);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleClear = () => {
    Alert.alert(
      isTelugu ? 'చరిత్రను క్లియర్ చేయండి' : 'Clear Reading History',
      isTelugu
        ? 'మీరు చదివిన వార్తల జాబితాను పూర్తిగా తొలగించాలా?'
        : 'Clear all recently read stories from this device?',
      [
        { text: isTelugu ? 'రద్దు' : 'Cancel', style: 'cancel' },
        {
          text: isTelugu ? 'క్లియర్' : 'Clear',
          style: 'destructive',
          onPress: async () => {
            await StorageService.clearReadHistory();
            setArticles([]);
            setMetaMap({});
            onHistoryChanged();
            setFeedbackMsg(
              isTelugu ? 'చదివిన వార్తల చరిత్ర క్లియర్ చేయబడింది.' : 'Reading history cleared.'
            );
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <AccountSubHeader
        title={isTelugu ? 'చదివిన వార్తలు' : 'Reading History'}
        onBack={onBack}
        palette={palette}
        rightElement={
          articles.length > 0 ? (
            <TouchableOpacity onPress={handleClear}>
              <Text style={{ color: palette.accent, fontSize: 13, fontWeight: '700' }}>
                {isTelugu ? 'క్లియర్' : 'Clear'}
              </Text>
            </TouchableOpacity>
          ) : null
        }
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {feedbackMsg ? <AccountBanner type="success" message={feedbackMsg} palette={palette} /> : null}
        {loading ? (
          <ActivityIndicator size="large" color={palette.accent} style={{ marginTop: 40 }} />
        ) : articles.length === 0 ? (
          <AccountEmptyState
            icon="time-outline"
            title={isTelugu ? 'ఇంకా ఏ వార్త చదవలేదు' : 'No Reading History Yet'}
            subtitle={
              isTelugu
                ? 'మీరు చదివిన వార్తలు ఇక్కడ తేదీతో కనిపిస్తాయి.'
                : 'Stories you read in the feed will show up here so you can reopen them anytime.'
            }
            palette={palette}
          />
        ) : (
          articles.map((art) => {
            const readIso = metaMap[art.id] || art.publishedAt;
            const dateLabel = readIso ? new Date(readIso).toLocaleDateString() : art.timeAgo;
            const title = !isTelugu && art.title_en ? art.title_en : art.title;
            return (
              <TouchableOpacity
                key={art.id}
                style={[
                  styles.articleRowCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
                onPress={() => onOpenArticle(art)}
                activeOpacity={0.75}>
                <Image source={{ uri: art.imageUrl }} style={styles.thumbImg} resizeMode="cover" />
                <View style={styles.articleRowMeta}>
                  <Text style={[styles.articleRowTitle, { color: palette.textPrimary }]} numberOfLines={2}>
                    {title}
                  </Text>
                  <Text style={[styles.articleRowDate, { color: palette.textMuted }]}>
                    {art.category} • {dateLabel}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

/* ============================================================================
 * 3. BOOKMARKS SCREEN
 * ========================================================================== */
export function BookmarksScreen({
  palette,
  isTelugu,
  onBack,
  onOpenArticle,
  onBookmarksChanged,
}: {
  palette: AccountThemePalette;
  isTelugu: boolean;
  onBack: () => void;
  onOpenArticle: (article: NewsArticle) => void;
  onBookmarksChanged: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const ids = await StorageService.getBookmarks();
    const resolved = await AccountService.resolveArticlesByIds(ids);
    setArticles(resolved);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRemove = async (id: string) => {
    await StorageService.removeBookmark(id);
    setArticles((prev) => prev.filter((a) => a.id !== id));
    onBookmarksChanged();
    setNotice(isTelugu ? 'సేవ్ చేసిన వాటి నుండి తొలగించబడింది.' : 'Removed from saved.');
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <AccountSubHeader
        title={isTelugu ? 'సేవ్ చేసినవి' : 'Saved'}
        onBack={onBack}
        palette={palette}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {notice ? <AccountBanner type="info" message={notice} palette={palette} /> : null}
        {loading ? (
          <ActivityIndicator size="large" color={palette.accent} style={{ marginTop: 40 }} />
        ) : articles.length === 0 ? (
          <AccountEmptyState
            icon="bookmark-outline"
            title={isTelugu ? 'సేవ్ చేసినవి ఏవీ లేవు' : 'Nothing Saved Yet'}
            subtitle={
              isTelugu
                ? 'తర్వాత చదవడానికి ఏదైనా వార్తను సేవ్ చేసుకుంటే అవి ఇక్కడ కనిపిస్తాయి.'
                : 'Stories you save while reading will appear here anytime.'
            }
            palette={palette}
          />
        ) : (
          articles.map((art) => {
            const title = !isTelugu && art.title_en ? art.title_en : art.title;
            return (
              <View
                key={art.id}
                style={[
                  styles.articleRowCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}>
                <TouchableOpacity
                  style={styles.articleTapFlex}
                  onPress={() => onOpenArticle(art)}
                  activeOpacity={0.75}>
                  <Image source={{ uri: art.imageUrl }} style={styles.thumbImg} resizeMode="cover" />
                  <View style={styles.articleRowMeta}>
                    <Text
                      style={[styles.articleRowTitle, { color: palette.textPrimary }]}
                      numberOfLines={2}>
                      {title}
                    </Text>
                    <Text style={[styles.articleRowDate, { color: palette.textMuted }]}>
                      {art.category} • {art.timeAgo}
                    </Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.removeBtn}
                  onPress={() => handleRemove(art.id)}
                  accessibilityLabel="Remove from saved">
                  <Ionicons name="trash-outline" size={19} color={palette.danger} />
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

/* ============================================================================
 * 4. SAVED SHORTS SCREEN
 * ========================================================================== */
export function SavedShortsScreen({
  palette,
  isTelugu,
  onBack,
  onOpenArticle,
  onShortsChanged,
}: {
  palette: AccountThemePalette;
  isTelugu: boolean;
  onBack: () => void;
  onOpenArticle: (article: NewsArticle) => void;
  onShortsChanged: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [savedShorts, setSavedShorts] = useState<NewsShort[]>([]);
  const [articleVideos, setArticleVideos] = useState<NewsArticle[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [shortMetaList, shortIds, bookmarkIds] = await Promise.all([
        ShortsService.getSavedShortsMetaList(),
        StorageService.getSavedShortIds(),
        StorageService.getBookmarks(),
      ]);
      setSavedShorts(shortMetaList);
      const savedMetaIds = new Set(shortMetaList.map((s) => s.id));
      const remainingIds = Array.from(new Set([...shortIds, ...bookmarkIds])).filter(
        (id) => !savedMetaIds.has(id)
      );
      const resolved = await AccountService.resolveArticlesByIds(remainingIds);
      setArticleVideos(resolved.filter((a) => Boolean(a.videoUrl) || a.mediaType === 'video'));
      setLoading(false);
    })();
  }, []);

  const handleRemove = async (id: string) => {
    const targetShort = savedShorts.find((s) => s.id === id);
    await Promise.all([
      StorageService.removeSavedShort(id),
      StorageService.removeBookmark(id),
      targetShort ? ShortsService.persistSavedShortMeta(targetShort, false) : Promise.resolve(),
    ]);
    setSavedShorts((prev) => prev.filter((s) => s.id !== id));
    setArticleVideos((prev) => prev.filter((s) => s.id !== id));
    onShortsChanged();
    setNotice(isTelugu ? 'షార్ట్ వీడియో తొలగించబడింది.' : 'Saved short removed.');
  };

  const totalCount = savedShorts.length + articleVideos.length;

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <AccountSubHeader
        title={isTelugu ? 'సేవ్ చేసిన షార్ట్స్' : 'Saved Shorts'}
        onBack={onBack}
        palette={palette}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {notice ? <AccountBanner type="info" message={notice} palette={palette} /> : null}
        {loading ? (
          <ActivityIndicator size="large" color={palette.accent} style={{ marginTop: 40 }} />
        ) : totalCount === 0 ? (
          <AccountEmptyState
            icon="play-circle-outline"
            title={isTelugu ? 'సేవ్ చేసిన షార్ట్స్ లేవు' : 'No Saved Shorts'}
            subtitle={
              isTelugu
                ? 'మీరు సేవ్ చేసిన న్యూస్ షార్ట్స్ వీడియోలు ఇక్కడ కనిపిస్తాయి.'
                : 'Short news videos you save will appear here for quick replay.'
            }
            palette={palette}
          />
        ) : (
          <>
            {savedShorts.map((item) => (
              <View
                key={`short-${item.id}`}
                style={[
                  styles.articleRowCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}>
                <TouchableOpacity
                  style={styles.articleTapFlex}
                  onPress={() => {
                    const target = item.playbackUrl || item.originalUrl;
                    if (target) Linking.openURL(target);
                  }}>
                  <Image
                    source={{ uri: item.thumbnailUrl || 'https://ntodaynews.com/assets/images/Logo_R.jpg' }}
                    style={styles.thumbImg}
                    resizeMode="cover"
                  />
                  <View style={styles.articleRowMeta}>
                    <Text
                      style={[styles.articleRowTitle, { color: palette.textPrimary }]}
                      numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text style={[styles.articleRowDate, { color: palette.textMuted }]}>
                      {item.publisherName} • {item.eventLocation} • {item.timeAgo}
                    </Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity style={styles.removeBtn} onPress={() => handleRemove(item.id)}>
                  <Ionicons name="trash-outline" size={19} color={palette.danger} />
                </TouchableOpacity>
              </View>
            ))}

            {articleVideos.map((item) => (
              <View
                key={`art-${item.id}`}
                style={[
                  styles.articleRowCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}>
                <TouchableOpacity
                  style={styles.articleTapFlex}
                  onPress={() =>
                    item.videoUrl ? Linking.openURL(item.videoUrl) : onOpenArticle(item)
                  }>
                  <Image source={{ uri: item.imageUrl }} style={styles.thumbImg} resizeMode="cover" />
                  <View style={styles.articleRowMeta}>
                    <Text
                      style={[styles.articleRowTitle, { color: palette.textPrimary }]}
                      numberOfLines={2}>
                      {!isTelugu && item.title_en ? item.title_en : item.title}
                    </Text>
                    <Text style={[styles.articleRowDate, { color: palette.textMuted }]}>
                      NTODAY VIDEO • {item.timeAgo}
                    </Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity style={styles.removeBtn} onPress={() => handleRemove(item.id)}>
                  <Ionicons name="trash-outline" size={19} color={palette.danger} />
                </TouchableOpacity>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

/* ============================================================================
 * 5. MY COMMENTS SCREEN
 * ========================================================================== */
export function MyCommentsScreen({
  palette,
  isTelugu,
  onBack,
  onOpenArticleById,
}: {
  palette: AccountThemePalette;
  isTelugu: boolean;
  onBack: () => void;
  onOpenArticleById: (articleId: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState<UserCommentHistoryItem[]>([]);

  useEffect(() => {
    StorageService.getUserCommentsHistory()
      .then(setComments)
      .finally(() => setLoading(false));
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <AccountSubHeader
        title={isTelugu ? 'నా వ్యాఖ్యలు' : 'My Comments'}
        onBack={onBack}
        palette={palette}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator size="large" color={palette.accent} style={{ marginTop: 40 }} />
        ) : comments.length === 0 ? (
          <AccountEmptyState
            icon="chatbubble-outline"
            title={isTelugu ? 'ఇంకా వ్యాఖ్యలు లేవు' : 'No Comments Yet'}
            subtitle={
              isTelugu
                ? 'మీరు వార్తలపై రాసిన వ్యాఖ్యలు మరియు వాటి లింక్‌లు ఇక్కడ కనిపిస్తాయి.'
                : 'Comments you post on news stories will appear here so you can jump back to the story.'
            }
            palette={palette}
          />
        ) : (
          comments.map((c) => (
            <TouchableOpacity
              key={c.id}
              style={[
                styles.commentCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
              onPress={() => onOpenArticleById(c.articleId)}>
              <Text style={[styles.commentArticleTitle, { color: palette.accent }]} numberOfLines={1}>
                {c.articleTitle}
              </Text>
              <Text style={[styles.commentText, { color: palette.textPrimary }]}>{c.text}</Text>
              {c.replyText ? (
                <Text style={[styles.replyText, { color: palette.textSecondary }]}>
                  {isTelugu ? 'సమాధానం: ' : 'Reply: '}
                  {c.replyText}
                </Text>
              ) : null}
              <Text style={[styles.commentDate, { color: palette.textMuted }]}>
                {new Date(c.createdAt).toLocaleString()}
              </Text>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 40 },
  chipRow: { gap: 8, paddingBottom: 14 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  submissionCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
    gap: 6,
  },
  submissionTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  submissionTitle: { flex: 1, fontSize: 14.5, fontWeight: '700', lineHeight: 20 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusBadgeText: { fontSize: 11, fontWeight: '800' },
  submissionDate: { fontSize: 12 },
  rejectionPreview: { fontSize: 12, fontWeight: '600' },
  detailBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 20,
  },
  detailCard: { borderRadius: 16, borderWidth: 1, padding: 18 },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  detailHeaderTitle: { fontSize: 16, fontWeight: '800' },
  articleRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    marginBottom: 10,
    gap: 10,
  },
  articleTapFlex: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumbImg: { width: 72, height: 58, borderRadius: 8 },
  articleRowMeta: { flex: 1, gap: 4 },
  articleRowTitle: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  articleRowDate: { fontSize: 11.5 },
  removeBtn: { padding: 8 },
  commentCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
    gap: 6,
  },
  commentArticleTitle: { fontSize: 12.5, fontWeight: '700' },
  commentText: { fontSize: 14, lineHeight: 20 },
  replyText: { fontSize: 12.5, fontStyle: 'italic' },
  commentDate: { fontSize: 11 },
});
