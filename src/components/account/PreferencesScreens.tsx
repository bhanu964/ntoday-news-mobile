import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Linking,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AccountThemePalette, usePreferences } from '@/context/PreferencesContext';
import { useLanguage } from '@/context/LanguageContext';
import {
  AppearanceMode,
  FeedLocationId,
  NotificationPreferences,
  ReadingFontSize,
  UserProfile,
} from '@/types/user';
import { AccountBanner, AccountSubHeader } from './AccountShared';

const FEED_LOCATIONS: { id: FeedLocationId; en: string; te: string }[] = [
  { id: 'telangana', en: 'Telangana', te: 'తెలంగాణ' },
  { id: 'andhra', en: 'Andhra Pradesh', te: 'ఆంధ్రప్రదేశ్' },
  { id: 'india', en: 'India', te: 'భారతదేశం' },
  { id: 'global', en: 'Global', te: 'అంతర్జాతీయం' },
];

const REGIONAL_DISTRICTS: {
  id: string;
  region: 'telangana' | 'andhra';
  en: string;
  te: string;
}[] = [
  { id: 'hyderabad', region: 'telangana', en: 'Hyderabad', te: 'హైదరాబాద్' },
  { id: 'warangal', region: 'telangana', en: 'Warangal', te: 'వరంగల్' },
  { id: 'karimnagar', region: 'telangana', en: 'Karimnagar', te: 'కరీంనగర్' },
  { id: 'nizamabad', region: 'telangana', en: 'Nizamabad', te: 'నిజామాబాద్' },
  { id: 'khammam', region: 'telangana', en: 'Khammam', te: 'ఖమ్మం' },
  { id: 'nalgonda', region: 'telangana', en: 'Nalgonda', te: 'నల్గొండ' },
  { id: 'vijayawada', region: 'andhra', en: 'Vijayawada', te: 'విజయవాడ' },
  { id: 'visakhapatnam', region: 'andhra', en: 'Visakhapatnam', te: 'విశాఖపట్నం' },
  { id: 'tirupati', region: 'andhra', en: 'Tirupati', te: 'తిరుపతి' },
  { id: 'guntur', region: 'andhra', en: 'Guntur', te: 'గుంటూరు' },
  { id: 'rajahmundry', region: 'andhra', en: 'Rajahmundry', te: 'రాజమండ్రి' },
  { id: 'kurnool', region: 'andhra', en: 'Kurnool', te: 'కర్నూలు' },
];

const NEWS_CATEGORIES: { id: string; en: string; te: string }[] = [
  { id: 'politics', en: 'Politics', te: 'రాజకీయాలు' },
  { id: 'crime', en: 'Crime', te: 'క్రైమ్' },
  { id: 'public_safety', en: 'Public Safety', te: 'ప్రజా భద్రత' },
  { id: 'business', en: 'Business', te: 'వ్యాపారం' },
  { id: 'education', en: 'Education', te: 'విద్య' },
  { id: 'sports', en: 'Sports', te: 'క్రీడలు' },
  { id: 'technology', en: 'Technology', te: 'టెక్నాలజీ' },
  { id: 'entertainment', en: 'Entertainment', te: 'వినోదం' },
  { id: 'health', en: 'Health', te: 'ఆరోగ్యం' },
  { id: 'general', en: 'General News', te: 'సాధారణ వార్తలు' },
];

/* ============================================================================
 * 1. FEED & CONTENT PREFERENCES
 * ========================================================================== */
export function FeedContentScreen({
  palette,
  isTelugu,
  onBack,
}: {
  palette: AccountThemePalette;
  isTelugu: boolean;
  onBack: () => void;
}) {
  const { preferences, setFeedPreferences } = usePreferences();

  const [locations, setLocations] = useState<FeedLocationId[]>(preferences.feed.locations);
  const [districts, setDistricts] = useState<string[]>(preferences.feed.districts);
  const [categories, setCategories] = useState<string[]>(preferences.feed.categories);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const visibleDistricts = useMemo(() => {
    return REGIONAL_DISTRICTS.filter((d) => locations.includes(d.region));
  }, [locations]);

  const hasChanges = useMemo(() => {
    return (
      JSON.stringify([...locations].sort()) !== JSON.stringify([...preferences.feed.locations].sort()) ||
      JSON.stringify([...districts].sort()) !== JSON.stringify([...preferences.feed.districts].sort()) ||
      JSON.stringify([...categories].sort()) !== JSON.stringify([...preferences.feed.categories].sort())
    );
  }, [locations, districts, categories, preferences.feed]);

  const toggleLocation = (id: FeedLocationId) => {
    setSavedBanner(null);
    setLocations((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      if (!next.includes('telangana') && !next.includes('andhra')) {
        setDistricts([]);
      } else {
        setDistricts((curr) =>
          curr.filter((dId) => {
            const found = REGIONAL_DISTRICTS.find((r) => r.id === dId);
            return found ? next.includes(found.region) : false;
          })
        );
      }
      return next;
    });
  };

  const toggleDistrict = (id: string) => {
    setSavedBanner(null);
    setDistricts((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleCategory = (id: string) => {
    setSavedBanner(null);
    setCategories((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleSelectAll = () => {
    setSavedBanner(null);
    const allLocs: FeedLocationId[] = ['telangana', 'andhra', 'india', 'global'];
    setLocations(allLocs);
    setDistricts(REGIONAL_DISTRICTS.map((d) => d.id));
    setCategories(NEWS_CATEGORIES.map((c) => c.id));
  };

  const handleClearAll = () => {
    setSavedBanner(null);
    setLocations([]);
    setDistricts([]);
    setCategories([]);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await setFeedPreferences({
        locations,
        districts,
        categories,
      });
      setSavedBanner(
        isTelugu
          ? 'మీ ఫీడ్ & కంటెంట్ ప్రాధాన్యతలు సేవ్ చేయబడ్డాయి.'
          : 'Your Feed & Content preferences have been saved.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleBackPress = () => {
    if (!hasChanges) {
      onBack();
      return;
    }
    Alert.alert(
      isTelugu ? 'సేవ్ చేయని మార్పులు' : 'Unsaved Changes',
      isTelugu
        ? 'మీరు ఎంచుకున్న ప్రాధాన్యతలు సేవ్ చేయబడలేదు. విస్మరించాలా?'
        : 'You have unsaved feed preferences. Discard changes?',
      [
        { text: isTelugu ? 'రద్దు చేయండి' : 'Stay', style: 'cancel' },
        { text: isTelugu ? 'విస్మరించండి' : 'Discard', style: 'destructive', onPress: onBack },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <AccountSubHeader
        title={isTelugu ? 'ఫీడ్ & కంటెంట్' : 'Feed & Content'}
        onBack={handleBackPress}
        palette={palette}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {savedBanner ? (
          <View style={styles.bannerGap}>
            <AccountBanner type="success" message={savedBanner} palette={palette} />
          </View>
        ) : null}

        <AccountBanner
          type="info"
          message={
            isTelugu
              ? 'ఈ ఎంపికలు పరికరంలో సేవ్ చేయబడతాయి. బ్యాక్‌ఎండ్ ఫీడ్ API మద్దతు ఇచ్చినప్పుడు మీ వ్యక్తిగత ఫీడ్‌ను అనుకూలీకరిస్తాయి.'
              : 'Saved locally now and applied to personalize your feed whenever backend topic filtering is supported.'
          }
          palette={palette}
        />

        <View style={styles.quickActionRow}>
          <TouchableOpacity
            style={[styles.quickBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
            onPress={handleSelectAll}
            activeOpacity={0.75}>
            <Ionicons name="checkmark-done-outline" size={16} color={palette.accent} />
            <Text style={[styles.quickBtnText, { color: palette.textPrimary }]}>
              {isTelugu ? 'అన్నీ ఎంచుకోండి' : 'Select All'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.quickBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
            onPress={handleClearAll}
            activeOpacity={0.75}>
            <Ionicons name="close-circle-outline" size={16} color={palette.textMuted} />
            <Text style={[styles.quickBtnText, { color: palette.textSecondary }]}>
              {isTelugu ? 'అన్నీ క్లియర్ చేయండి' : 'Clear All'}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.blockTitle, { color: palette.textPrimary }]}>
          {isTelugu ? 'ప్రాంతాలు / స్థానాలు' : 'Preferred Locations'}
        </Text>
        <View style={styles.chipWrap}>
          {FEED_LOCATIONS.map((loc) => {
            const active = locations.includes(loc.id);
            return (
              <TouchableOpacity
                key={loc.id}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? 'rgba(37, 99, 235, 0.16)' : palette.surface,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
                onPress={() => toggleLocation(loc.id)}
                activeOpacity={0.75}>
                <Ionicons
                  name={active ? 'checkmark-circle' : 'location-outline'}
                  size={16}
                  color={active ? palette.accent : palette.textMuted}
                />
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? palette.textPrimary : palette.textSecondary },
                  ]}>
                  {isTelugu ? loc.te : loc.en}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {visibleDistricts.length > 0 ? (
          <>
            <Text style={[styles.blockTitle, { color: palette.textPrimary }]}>
              {isTelugu ? 'జిల్లాలు & నగరాలు (ఐచ్ఛికం)' : 'Districts & Cities (Optional)'}
            </Text>
            <View style={styles.chipWrap}>
              {visibleDistricts.map((dist) => {
                const active = districts.includes(dist.id);
                return (
                  <TouchableOpacity
                    key={dist.id}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? 'rgba(37, 99, 235, 0.16)' : palette.surface,
                        borderColor: active ? palette.accent : palette.border,
                      },
                    ]}
                    onPress={() => toggleDistrict(dist.id)}
                    activeOpacity={0.75}>
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? palette.textPrimary : palette.textSecondary },
                      ]}>
                      {isTelugu ? dist.te : dist.en}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        ) : null}

        <Text style={[styles.blockTitle, { color: palette.textPrimary }]}>
          {isTelugu ? 'వార్తా వర్గాలు' : 'News Categories'} ({categories.length}/{NEWS_CATEGORIES.length})
        </Text>
        <View style={styles.chipWrap}>
          {NEWS_CATEGORIES.map((cat) => {
            const active = categories.includes(cat.id);
            return (
              <TouchableOpacity
                key={cat.id}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? 'rgba(37, 99, 235, 0.16)' : palette.surface,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
                onPress={() => toggleCategory(cat.id)}
                activeOpacity={0.75}>
                <Ionicons
                  name={active ? 'checkbox' : 'square-outline'}
                  size={16}
                  color={active ? palette.accent : palette.textMuted}
                />
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? palette.textPrimary : palette.textSecondary },
                  ]}>
                  {isTelugu ? cat.te : cat.en}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <View style={[styles.footerBar, { backgroundColor: palette.background, borderTopColor: palette.border }]}>
        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: palette.accent, opacity: saving ? 0.65 : 1 }]}
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.85}>
          <Text style={styles.primaryBtnText}>
            {isTelugu ? 'ప్రాధాన్యతలను సేవ్ చేయండి' : 'Save Preferences'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/* ============================================================================
 * 2. LANGUAGE PREFERENCES
 * ========================================================================== */
export function LanguagePreferencesScreen({
  profile,
  palette,
  isTelugu,
  onBack,
  onSyncProfileLanguage,
}: {
  profile: UserProfile | null;
  palette: AccountThemePalette;
  isTelugu: boolean;
  onBack: () => void;
  onSyncProfileLanguage?: (lang: 'te' | 'en') => void;
}) {
  const { language, setLanguage } = useLanguage();
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const handleSelect = async (nextLang: 'te' | 'en') => {
    await setLanguage(nextLang);
    if (profile && onSyncProfileLanguage) {
      onSyncProfileLanguage(nextLang);
    }
    setFeedbackMsg(
      nextLang === 'te'
        ? 'యాప్ భాష తెలుగులోకి మార్చబడింది మరియు సేవ్ చేయబడింది.'
        : 'App language switched to English and saved.'
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <AccountSubHeader
        title={isTelugu ? 'భాష ప్రాధాన్యతలు' : 'Language Preferences'}
        onBack={onBack}
        palette={palette}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {feedbackMsg ? (
          <View style={styles.bannerGap}>
            <AccountBanner type="success" message={feedbackMsg} palette={palette} />
          </View>
        ) : null}

        <Text style={[styles.helperCopy, { color: palette.textMuted }]}>
          {isTelugu
            ? 'భాషను ఎంచుకున్న వెంటనే మెనూలు, సెట్టింగ్‌లు మరియు సందేశాలన్నీ తక్షణమే మారుతాయి.'
            : 'Changing language immediately updates all menus, labels, settings, and messages across your session.'}
        </Text>

        {[
          {
            code: 'te' as const,
            title: 'తెలుగు (Telugu)',
            subtitle: 'తెలంగాణ, ఆంధ్రప్రదేశ్ మరియు అంతర్జాతీయ వార్తలు తెలుగులో',
          },
          {
            code: 'en' as const,
            title: 'English',
            subtitle: 'Read N Today News in English across all categories',
          },
        ].map((option) => {
          const active = language === option.code;
          return (
            <TouchableOpacity
              key={option.code}
              style={[
                styles.radioCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: active ? palette.accent : palette.border,
                },
              ]}
              onPress={() => handleSelect(option.code)}
              activeOpacity={0.75}>
              <View style={styles.radioTextCol}>
                <Text style={[styles.radioTitle, { color: palette.textPrimary }]}>{option.title}</Text>
                <Text style={[styles.radioSub, { color: palette.textMuted }]}>{option.subtitle}</Text>
              </View>
              <Ionicons
                name={active ? 'radio-button-on' : 'radio-button-off'}
                size={24}
                color={active ? palette.accent : palette.textMuted}
              />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

/* ============================================================================
 * 3. NOTIFICATION SETTINGS
 * ========================================================================== */
const NOTIFICATION_ITEMS: {
  key: keyof Omit<NotificationPreferences, 'masterEnabled'>;
  en: string;
  te: string;
  descEn: string;
  descTe: string;
}[] = [
  {
    key: 'breakingNews',
    en: 'Breaking News',
    te: 'బ్రేకింగ్ న్యూస్',
    descEn: 'Urgent alerts as major stories happen',
    descTe: 'ముఖ్యమైన వార్తలు వెంటనే పొందండి',
  },
  {
    key: 'telangana',
    en: 'Telangana News',
    te: 'తెలంగాణ వార్తలు',
    descEn: 'State governance, Hyderabad & districts',
    descTe: 'హైదరాబాద్ మరియు తెలంగాణ జిల్లాల వార్తలు',
  },
  {
    key: 'andhra',
    en: 'Andhra Pradesh News',
    te: 'ఆంధ్రప్రదేశ్ వార్తలు',
    descEn: 'Updates from Amaravati, Vizag & districts',
    descTe: 'ఆంధ్రప్రదేశ్ రాష్ట్ర మరియు జిల్లాల వార్తలు',
  },
  {
    key: 'national',
    en: 'National News',
    te: 'జాతీయ వార్తలు',
    descEn: 'Major developments across India',
    descTe: 'భారతదేశం అంతటా ముఖ్యమైన పరిణామాలు',
  },
  {
    key: 'politics',
    en: 'Politics',
    te: 'రాజకీయాలు',
    descEn: 'Policy, elections and parliamentary updates',
    descTe: 'రాజకీయ పరిణామాలు మరియు విధానాలు',
  },
  {
    key: 'crimeSafety',
    en: 'Crime and Public Safety',
    te: 'క్రైమ్ & ప్రజా భద్రత',
    descEn: 'Important safety advisories and crime reports',
    descTe: 'ప్రజా భద్రత మరియు క్రైమ్ నివేదికలు',
  },
  {
    key: 'general',
    en: 'General News',
    te: 'సాధారణ వార్తలు',
    descEn: 'Daily top stories and human interest',
    descTe: 'రోజువారీ ముఖ్య వార్తలు',
  },
  {
    key: 'followedTopics',
    en: 'Followed Topics',
    te: 'అనుసరించే అంశాలు',
    descEn: 'Alerts for stories matching your preferences',
    descTe: 'మీరు ఎంచుకున్న అంశాలకు సంబంధించిన అలర్ట్‌లు',
  },
];

export function NotificationsSettingsScreen({
  palette,
  isTelugu,
  onBack,
}: {
  palette: AccountThemePalette;
  isTelugu: boolean;
  onBack: () => void;
}) {
  const { preferences, setNotificationPreferences } = usePreferences();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const notif = preferences.notifications;

  const updateKey = async (key: keyof NotificationPreferences, value: boolean) => {
    const next: NotificationPreferences = {
      ...notif,
      [key]: value,
    };
    await setNotificationPreferences(next);
    setStatusMsg(
      isTelugu
        ? 'నోటిఫికేషన్ సెట్టింగ్‌లు అప్‌డేట్ చేయబడ్డాయి.'
        : 'Notification preferences updated.'
    );
  };

  const handleOpenDeviceSettings = async () => {
    try {
      await Linking.openSettings();
    } catch {
      Alert.alert(
        isTelugu ? 'సమాచారం' : 'Unavailable',
        isTelugu
          ? 'పరికర నోటిఫికేషన్ సెట్టింగ్‌లను మాన్యువల్‌గా తెరవండి.'
          : 'Please open system Settings to manage notification permissions for N Today News.'
      );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <AccountSubHeader
        title={isTelugu ? 'నోటిఫికేషన్ సెట్టింగ్‌లు' : 'Notification Settings'}
        onBack={onBack}
        palette={palette}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {statusMsg ? (
          <View style={styles.bannerGap}>
            <AccountBanner type="success" message={statusMsg} palette={palette} />
          </View>
        ) : null}

        {/* Master Toggle Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <View style={styles.switchRow}>
            <View style={styles.switchTextCol}>
              <Text style={[styles.switchTitle, { color: palette.textPrimary }]}>
                {isTelugu ? 'అన్ని నోటిఫికేషన్లు' : 'Master Notifications'}
              </Text>
              <Text style={[styles.switchSub, { color: palette.textMuted }]}>
                {isTelugu
                  ? 'బ్రేకింగ్ మరియు కేటగిరీ అలర్ట్‌లను ఆన్ లేదా ఆఫ్ చేయండి'
                  : 'Turn all N Today News alerts on or off at once'}
              </Text>
            </View>
            <Switch
              value={notif.masterEnabled}
              onValueChange={(val) => updateKey('masterEnabled', val)}
              trackColor={{ false: palette.border, true: palette.accent }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Device permission notice + shortcut */}
        <View
          style={[
            styles.permissionCard,
            { backgroundColor: palette.surfaceElevated, borderColor: palette.border },
          ]}>
          <View style={styles.permissionTop}>
            <Ionicons name="notifications-circle-outline" size={22} color={palette.warning} />
            <Text style={[styles.permissionText, { color: palette.textSecondary }]}>
              {isTelugu
                ? 'OS అనుమతి కోసం పరికర సెట్టింగ్‌లను తనిఖీ చేయండి. సర్వర్ పుష్ రిజిస్ట్రేషన్ (expo-notifications) ఇంకా అనుసంధానం చేయబడలేదు.'
                : 'Alerts also depend on your phone OS notification permission. Remote push registration (expo-notifications + push server) is not yet enabled.'}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.outlineActionBtn, { borderColor: palette.border }]}
            onPress={handleOpenDeviceSettings}
            activeOpacity={0.75}>
            <Ionicons name="settings-outline" size={16} color={palette.accent} />
            <Text style={[styles.outlineActionText, { color: palette.textPrimary }]}>
              {isTelugu ? 'పరికర నోటిఫికేషన్ సెట్టింగ్‌లు తెరవండి' : 'Open Device Notification Settings'}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.blockTitle, { color: palette.textPrimary }]}>
          {isTelugu ? 'వర్గాల వారీగా అలర్ట్‌లు' : 'Category & Region Alerts'}
        </Text>

        <View
          style={[
            styles.card,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              opacity: notif.masterEnabled ? 1 : 0.52,
            },
          ]}>
          {NOTIFICATION_ITEMS.map((item, idx) => (
            <View
              key={item.key}
              style={[
                styles.switchRow,
                idx < NOTIFICATION_ITEMS.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: palette.border,
                  paddingBottom: 14,
                  marginBottom: 14,
                },
              ]}>
              <View style={styles.switchTextCol}>
                <Text style={[styles.switchTitle, { color: palette.textPrimary }]}>
                  {isTelugu ? item.te : item.en}
                </Text>
                <Text style={[styles.switchSub, { color: palette.textMuted }]}>
                  {isTelugu ? item.descTe : item.descEn}
                </Text>
              </View>
              <Switch
                value={notif[item.key]}
                disabled={!notif.masterEnabled}
                onValueChange={(val) => updateKey(item.key, val)}
                trackColor={{ false: palette.border, true: palette.accent }}
                thumbColor="#FFFFFF"
              />
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

/* ============================================================================
 * 4. READING FONT SIZE
 * ========================================================================== */
const FONT_OPTIONS: {
  id: ReadingFontSize;
  en: string;
  te: string;
  scale: number;
  scaleLabel: string;
}[] = [
  { id: 'small', en: 'Small', te: 'చిన్నది', scale: 0.9, scaleLabel: '90%' },
  { id: 'medium', en: 'Medium (Recommended)', te: 'మధ్యస్థం (సిఫార్సు)', scale: 1.0, scaleLabel: '100%' },
  { id: 'large', en: 'Large', te: 'పెద్దది', scale: 1.15, scaleLabel: '115%' },
  { id: 'xlarge', en: 'Extra Large', te: 'అతి పెద్దది', scale: 1.3, scaleLabel: '130%' },
];

export function FontSizeScreen({
  palette,
  isTelugu,
  onBack,
}: {
  palette: AccountThemePalette;
  isTelugu: boolean;
  onBack: () => void;
}) {
  const { preferences, fontScale, setFontSize } = usePreferences();
  const [savedNotice, setSavedNotice] = useState(false);

  const handleChoose = async (size: ReadingFontSize) => {
    await setFontSize(size);
    setSavedNotice(true);
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <AccountSubHeader
        title={isTelugu ? 'అక్షర పరిమాణం' : 'Reading Font Size'}
        onBack={onBack}
        palette={palette}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {savedNotice ? (
          <View style={styles.bannerGap}>
            <AccountBanner
              type="success"
              message={
                isTelugu
                  ? 'పూర్తి కథనాల చదువు తెరకు అక్షర పరిమాణం వర్తించబడింది.'
                  : 'Font size updated and applied to article reading views.'
              }
              palette={palette}
            />
          </View>
        ) : null}

        {/* Live Text Preview */}
        <View
          style={[
            styles.previewBox,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <View style={styles.previewBadge}>
            <Ionicons name="eye-outline" size={14} color={palette.accent} />
            <Text style={[styles.previewBadgeText, { color: palette.accent }]}>
              {isTelugu ? 'ప్రత్యక్ష ప్రివ్యూ' : 'LIVE PREVIEW'} ({Math.round(fontScale * 100)}%)
            </Text>
          </View>
          <Text
            style={{
              color: palette.textPrimary,
              fontSize: Math.round(20 * fontScale),
              fontWeight: '700',
              lineHeight: Math.round(28 * fontScale),
              marginBottom: 10,
            }}>
            {isTelugu
              ? 'తెలంగాణ, ఆంధ్రప్రదేశ్ తాజా వార్తలు - ఎన్ టుడే న్యూస్'
              : 'Breaking Updates from Telangana & Andhra Pradesh — N Today News'}
          </Text>
          <Text
            style={{
              color: palette.textSecondary,
              fontSize: Math.round(15 * fontScale),
              lineHeight: Math.round(24 * fontScale),
            }}>
            {isTelugu
              ? 'పాఠకులకు సౌకర్యవంతమైన పఠన అనుభవం కోసం మీరు ఇక్కడ అక్షరాల పరిమాణాన్ని సులభంగా మార్చుకోవచ్చు.'
              : 'Adjust text size here for comfortable long-form article reading across every story.'}
          </Text>
        </View>

        <Text style={[styles.blockTitle, { color: palette.textPrimary }]}>
          {isTelugu ? 'పరిమాణాన్ని ఎంచుకోండి' : 'Select Size'}
        </Text>

        {FONT_OPTIONS.map((opt) => {
          const active = preferences.fontSize === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              style={[
                styles.radioCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: active ? palette.accent : palette.border,
                },
              ]}
              onPress={() => handleChoose(opt.id)}
              activeOpacity={0.75}>
              <View style={styles.radioTextCol}>
                <Text style={[styles.radioTitle, { color: palette.textPrimary }]}>
                  {isTelugu ? opt.te : opt.en}
                </Text>
                <Text style={[styles.radioSub, { color: palette.textMuted }]}>
                  {isTelugu ? `స్కేల్: ${opt.scaleLabel}` : `Scale: ${opt.scaleLabel}`}
                </Text>
              </View>
              <Ionicons
                name={active ? 'checkmark-circle' : 'ellipse-outline'}
                size={24}
                color={active ? palette.accent : palette.textMuted}
              />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

/* ============================================================================
 * 5. APPEARANCE MODE
 * ========================================================================== */
const APPEARANCE_OPTIONS: {
  id: AppearanceMode;
  icon: keyof typeof Ionicons.glyphMap;
  en: string;
  te: string;
  descEn: string;
  descTe: string;
}[] = [
  {
    id: 'dark',
    icon: 'moon',
    en: 'Dark Mode',
    te: 'డార్క్ మోడ్',
    descEn: 'Default N Today experience with high contrast for night reading',
    descTe: 'కళ్ళకు విశ్రాంతినిచ్చే డార్క్ డిజైన్ (డిఫాల్ట్)',
  },
  {
    id: 'light',
    icon: 'sunny',
    en: 'Light Mode',
    te: 'లైట్ మోడ్',
    descEn: 'Clean bright surface optimized for daylight reading',
    descTe: 'పగటిపూట చదవడానికి ప్రకాశవంతమైన థీమ్',
  },
  {
    id: 'system',
    icon: 'phone-portrait-outline',
    en: 'System Default',
    te: 'సిస్టమ్ డిఫాల్ట్',
    descEn: 'Follows your device Dark/Light system preference automatically',
    descTe: 'మీ ఫోన్ సిస్టమ్ సెట్టింగ్‌లను స్వయంచాలకంగా అనుసరిస్తుంది',
  },
];

export function AppearanceScreen({
  palette,
  isTelugu,
  onBack,
}: {
  palette: AccountThemePalette;
  isTelugu: boolean;
  onBack: () => void;
}) {
  const { preferences, setAppearance } = usePreferences();
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSelect = async (mode: AppearanceMode) => {
    await setAppearance(mode);
    setSavedNotice(true);
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <AccountSubHeader
        title={isTelugu ? 'రూపం / థీమ్' : 'Appearance'}
        onBack={onBack}
        palette={palette}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {savedNotice ? (
          <View style={styles.bannerGap}>
            <AccountBanner
              type="success"
              message={
                isTelugu
                  ? 'థీమ్ ప్రాధాన్యత సేవ్ చేయబడింది.'
                  : 'Appearance preference saved and applied.'
              }
              palette={palette}
            />
          </View>
        ) : null}

        {APPEARANCE_OPTIONS.map((opt) => {
          const active = preferences.appearance === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              style={[
                styles.radioCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: active ? palette.accent : palette.border,
                },
              ]}
              onPress={() => handleSelect(opt.id)}
              activeOpacity={0.75}>
              <View style={styles.appearanceLeft}>
                <View
                  style={[
                    styles.appearanceIconBox,
                    { backgroundColor: active ? 'rgba(37, 99, 235, 0.16)' : palette.surfaceElevated },
                  ]}>
                  <Ionicons
                    name={opt.icon}
                    size={20}
                    color={active ? palette.accent : palette.textSecondary}
                  />
                </View>
                <View style={styles.radioTextCol}>
                  <Text style={[styles.radioTitle, { color: palette.textPrimary }]}>
                    {isTelugu ? opt.te : opt.en}
                  </Text>
                  <Text style={[styles.radioSub, { color: palette.textMuted }]}>
                    {isTelugu ? opt.descTe : opt.descEn}
                  </Text>
                </View>
              </View>
              <Ionicons
                name={active ? 'radio-button-on' : 'radio-button-off'}
                size={24}
                color={active ? palette.accent : palette.textMuted}
              />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 32,
  },
  bannerGap: {
    marginBottom: 14,
  },
  helperCopy: {
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: 16,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    marginBottom: 8,
  },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
  },
  quickBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  blockTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 10,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  chipText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  footerBar: {
    padding: 16,
    borderTopWidth: 1,
  },
  primaryBtn: {
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
  },
  radioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.2,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    gap: 12,
  },
  appearanceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  appearanceIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioTextCol: {
    flex: 1,
  },
  radioTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    marginBottom: 3,
  },
  radioSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchTextCol: {
    flex: 1,
  },
  switchTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
  },
  switchSub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  permissionCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 12,
    marginBottom: 8,
  },
  permissionTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  permissionText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  outlineActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
  },
  outlineActionText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  previewBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 18,
    marginBottom: 10,
  },
  previewBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  previewBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
});
