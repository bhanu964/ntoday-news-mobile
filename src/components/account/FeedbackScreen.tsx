import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Linking,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AccountThemePalette } from '@/context/PreferencesContext';
import { useLanguage } from '@/context/LanguageContext';
import { APP_CONFIG } from '@/config/appConfig';
import { AccountFeedbackCategory, FeedbackHistoryItem, UserProfile } from '@/types/user';
import { FeedbackService } from '@/services/feedbackService';
import { AccountBanner, AccountSubHeader } from './AccountShared';

const FEEDBACK_CATEGORIES: {
  id: AccountFeedbackCategory;
  en: string;
  te: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'bug', en: 'Bug Report', te: 'లోపం (Bug)', icon: 'bug-outline' },
  { id: 'improvement', en: 'App Improvement', te: 'యాప్ మెరుగుదల', icon: 'sparkles-outline' },
  { id: 'content_issue', en: 'News Content Issue', te: 'వార్తల సమస్య', icon: 'newspaper-outline' },
  { id: 'incorrect_info', en: 'Incorrect Information', te: 'తప్పు సమాచారం', icon: 'alert-circle-outline' },
  { id: 'suggestion', en: 'General Suggestion', te: 'సూచన', icon: 'bulb-outline' },
  { id: 'other', en: 'Other', te: 'ఇతరం', icon: 'ellipsis-horizontal-circle-outline' },
];

export function FeedbackScreen({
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
  const { t } = useLanguage();
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [category, setCategory] = useState<AccountFeedbackCategory>('suggestion');
  const [message, setMessage] = useState('');
  const [screenshotUri, setScreenshotUri] = useState('');
  const [showAttachUrlInput, setShowAttachUrlInput] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [lastSubmittedKey, setLastSubmittedKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    showEmailFallback?: boolean;
  } | null>(null);
  const [history, setHistory] = useState<FeedbackHistoryItem[]>([]);

  useEffect(() => {
    FeedbackService.getHistory().then(setHistory);
    // Focus automatically after transition so soft keyboard opens smoothly
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 180);
    return () => clearTimeout(timer);
  }, []);

  const handleWebFilePick = () => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setScreenshotUri(reader.result);
          }
        };
        reader.readAsDataURL(file);
      };
      input.click();
      return;
    }
    setShowAttachUrlInput((prev) => !prev);
  };

  const handleSubmit = async () => {
    if (submitting) return;
    const trimmed = message.trim();

    if (trimmed.length < 5) {
      setBanner({
        type: 'error',
        text: isTelugu
          ? 'దయచేసి కనీసం 5 అక్షరాల అభిప్రాయాన్ని వ్రాయండి.'
          : 'Please enter at least 5 characters before sending.',
      });
      inputRef.current?.focus();
      return;
    }

    const dedupeKey = `${category}::${trimmed}`;
    if (dedupeKey === lastSubmittedKey) {
      setBanner({
        type: 'info',
        text: isTelugu
          ? 'ఇదే అభిప్రాయం ఇప్పుడే పంపబడింది. నకిలీ సమర్పణ నిరోధించబడింది.'
          : 'This feedback was just submitted. Duplicate submission prevented.',
      });
      return;
    }

    setSubmitting(true);
    setBanner(null);

    try {
      const result = await FeedbackService.submitFeedback({
        category,
        message: trimmed,
        screenshotUri: screenshotUri.trim() || undefined,
        userId: profile?.id,
        mobile: profile?.mobile,
      });

      const refreshed = await FeedbackService.getHistory();
      setHistory(refreshed);

      if (result.success) {
        setLastSubmittedKey(dedupeKey);
        setMessage('');
        setScreenshotUri('');
        setShowAttachUrlInput(false);
        setBanner({
          type: 'success',
          text: isTelugu
            ? 'ధన్యవాదాలు! మీ అభిప్రాయం విజయవంతంగా పంపబడింది.'
            : 'Thank you! Your feedback has been submitted.',
        });
      } else {
        setBanner({
          type: 'error',
          text:
            result.error ||
            (isTelugu
              ? 'సర్వర్‌కు అభిప్రాయాన్ని పంపడం సాధ్యం కాలేదు.'
              : 'Could not reach the feedback server.'),
          showEmailFallback: true,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendViaEmail = () => {
    const selectedLabel = FEEDBACK_CATEGORIES.find((c) => c.id === category)?.en || category;
    const subject = encodeURIComponent(`N Today News Feedback: ${selectedLabel}`);
    const body = encodeURIComponent(
      `${message.trim()}\n\n${profile?.mobile ? `User Mobile: ${profile.mobile}` : ''}`
    );
    Linking.openURL(`mailto:${APP_CONFIG.officialLinks.feedbackEmail}?subject=${subject}&body=${body}`).catch(
      () => {}
    );
  };

  const categoryLabel = (id: AccountFeedbackCategory) => {
    const found = FEEDBACK_CATEGORIES.find((c) => c.id === id);
    return found ? (isTelugu ? found.te : found.en) : id;
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 12}>
      <AccountSubHeader
        title={isTelugu ? 'నా అభిప్రాయం' : 'My Feedback'}
        onBack={onBack}
        palette={palette}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {banner ? (
          <View style={styles.bannerGap}>
            <AccountBanner type={banner.type} message={banner.text} palette={palette} />
            {banner.showEmailFallback ? (
              <TouchableOpacity
                style={[styles.emailFallbackBtn, { borderColor: palette.border, backgroundColor: palette.surface }]}
                onPress={handleSendViaEmail}
                activeOpacity={0.75}>
                <Ionicons name="mail-outline" size={16} color={palette.accent} />
                <Text style={[styles.emailFallbackText, { color: palette.textPrimary }]}>
                  {isTelugu
                    ? `ఇమెయిల్ ద్వారా పంపండి (${APP_CONFIG.officialLinks.feedbackEmail})`
                    : `Send via Email (${APP_CONFIG.officialLinks.feedbackEmail})`}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          {isTelugu ? 'అంశాన్ని ఎంచుకోండి' : 'Feedback Category'}
        </Text>
        <View style={styles.categoryWrap}>
          {FEEDBACK_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                style={[
                  styles.categoryChip,
                  {
                    backgroundColor: active ? 'rgba(37, 99, 235, 0.16)' : palette.surface,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
                onPress={() => setCategory(cat.id)}
                activeOpacity={0.75}>
                <Ionicons
                  name={cat.icon}
                  size={15}
                  color={active ? palette.accent : palette.textMuted}
                />
                <Text
                  style={[
                    styles.categoryChipText,
                    { color: active ? palette.textPrimary : palette.textSecondary },
                  ]}>
                  {isTelugu ? cat.te : cat.en}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          {isTelugu ? 'మీ సందేశం' : 'Your Message'}
        </Text>
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => inputRef.current?.focus()}
          style={[
            styles.inputShell,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <TextInput
            ref={inputRef}
            style={[styles.multilineInput, { color: palette.textPrimary }]}
            value={message}
            onChangeText={(txt) => {
              setMessage(txt);
              if (banner?.type === 'error') setBanner(null);
            }}
            placeholder={t.accountFeedbackPlaceholder}
            placeholderTextColor={palette.textMuted}
            multiline
            numberOfLines={5}
            maxLength={1000}
            textAlignVertical="top"
            autoFocus
            editable={!submitting}
            returnKeyType="default"
          />
          <Text style={[styles.charCount, { color: palette.textMuted }]}>
            {message.length} / 1000
          </Text>
        </TouchableOpacity>

        {/* Optional Screenshot Attachment */}
        <View style={styles.attachRow}>
          <TouchableOpacity
            style={[styles.attachBtn, { borderColor: palette.border, backgroundColor: palette.surface }]}
            onPress={handleWebFilePick}
            activeOpacity={0.75}>
            <Ionicons name="image-outline" size={18} color={palette.accent} />
            <Text style={[styles.attachBtnText, { color: palette.textPrimary }]}>
              {isTelugu ? 'స్క్రీన్‌షాట్ జతచేయండి (ఐచ్ఛికం)' : 'Attach Screenshot (Optional)'}
            </Text>
          </TouchableOpacity>
        </View>

        {showAttachUrlInput && Platform.OS !== 'web' ? (
          <View style={styles.urlAttachBox}>
            <TextInput
              style={[
                styles.urlInput,
                {
                  color: palette.textPrimary,
                  backgroundColor: palette.inputBackground,
                  borderColor: palette.border,
                },
              ]}
              value={screenshotUri}
              onChangeText={setScreenshotUri}
              placeholder="https://... (screenshot image URL)"
              placeholderTextColor={palette.textMuted}
              autoCapitalize="none"
              keyboardType="url"
            />
            <Text style={[styles.attachHint, { color: palette.textMuted }]}>
              {isTelugu
                ? 'గమనిక: నేరుగా ఫోన్ గ్యాలరీ నుండి ఫైల్ ఎంచుకోవడానికి expo-image-picker ప్యాకేజీ అవసరం.'
                : 'Note: Local device photo picking on mobile requires expo-image-picker; you can attach a screenshot URL here.'}
            </Text>
          </View>
        ) : null}

        {screenshotUri ? (
          <View style={[styles.previewRow, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Image source={{ uri: screenshotUri }} style={styles.attachThumb} resizeMode="cover" />
            <Text style={[styles.attachName, { color: palette.textSecondary }]} numberOfLines={1}>
              {screenshotUri.startsWith('data:') ? 'Attached image' : screenshotUri}
            </Text>
            <TouchableOpacity onPress={() => setScreenshotUri('')}>
              <Ionicons name="close-circle" size={20} color={palette.danger} />
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Submission History */}
        {history.length > 0 ? (
          <View style={styles.historyBlock}>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              {isTelugu ? 'ఇటీవలి అభిప్రాయాలు' : 'Submission History'} ({history.length})
            </Text>
            {history.map((item) => {
              const isOk = item.status === 'submitted';
              return (
                <View
                  key={item.id}
                  style={[styles.historyCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  <View style={styles.historyTop}>
                    <Text style={[styles.historyCategory, { color: palette.accent }]}>
                      {categoryLabel(item.category)}
                    </Text>
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: isOk ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)' },
                      ]}>
                      <Text style={{ color: isOk ? palette.success : palette.danger, fontSize: 11, fontWeight: '700' }}>
                        {isOk
                          ? isTelugu ? 'పంపబడింది' : 'Submitted'
                          : isTelugu ? 'విఫలమైంది' : 'Failed'}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.historyMsg, { color: palette.textPrimary }]} numberOfLines={3}>
                    {item.message}
                  </Text>
                  <Text style={[styles.historyDate, { color: palette.textMuted }]}>
                    {new Date(item.submittedAt).toLocaleString()}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </ScrollView>

      {/* Sticky Footer inside KeyboardAvoidingView so keyboard NEVER covers Send button */}
      <View style={[styles.footerBar, { backgroundColor: palette.background, borderTopColor: palette.border }]}>
        <TouchableOpacity
          style={[
            styles.submitBtn,
            { backgroundColor: palette.accent, opacity: submitting ? 0.65 : 1 },
          ]}
          onPress={handleSubmit}
          disabled={submitting}
          activeOpacity={0.85}>
          {submitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="send" size={16} color="#FFFFFF" />
              <Text style={styles.submitBtnText}>
                {isTelugu ? 'అభిప్రాయం పంపండి' : 'Send Feedback'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 28,
  },
  bannerGap: {
    marginBottom: 14,
    gap: 8,
  },
  emailFallbackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
  },
  emailFallbackText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
    marginTop: 4,
  },
  categoryWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  inputShell: {
    borderWidth: 1.2,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  multilineInput: {
    minHeight: 126,
    fontSize: 15,
    lineHeight: 22,
  },
  charCount: {
    textAlign: 'right',
    fontSize: 12,
    marginTop: 6,
  },
  attachRow: {
    marginBottom: 12,
  },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
  },
  attachBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  urlAttachBox: {
    marginBottom: 12,
    gap: 6,
  },
  urlInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  attachHint: {
    fontSize: 12,
    lineHeight: 17,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 10,
    marginBottom: 14,
  },
  attachThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
  },
  attachName: {
    flex: 1,
    fontSize: 13,
  },
  historyBlock: {
    marginTop: 14,
  },
  historyCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    gap: 6,
  },
  historyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyCategory: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  historyMsg: {
    fontSize: 14,
    lineHeight: 20,
  },
  historyDate: {
    fontSize: 11.5,
  },
  footerBar: {
    padding: 16,
    borderTopWidth: 1,
  },
  submitBtn: {
    borderRadius: 12,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
  },
});
