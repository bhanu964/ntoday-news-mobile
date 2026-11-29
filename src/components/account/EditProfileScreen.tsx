import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AccountThemePalette } from '@/context/PreferencesContext';
import { UserProfile } from '@/types/user';
import { AccountService } from '@/services/accountService';
import { useLanguage } from '@/context/LanguageContext';
import {
  AccountBanner,
  AccountSubHeader,
  getInitials,
} from './AccountShared';

const AVATAR_COLOR_OPTIONS = ['#1E3A8A', '#4338CA', '#059669', '#3F3F46'];

interface EditProfileScreenProps {
  profile: UserProfile | null;
  palette: AccountThemePalette;
  isTelugu: boolean;
  onBack: () => void;
  onSaveProfile: (updated: UserProfile) => void;
  onOpenVerifyMobile: () => void;
}

export function EditProfileScreen({
  profile,
  palette,
  isTelugu,
  onBack,
  onSaveProfile,
  onOpenVerifyMobile,
}: EditProfileScreenProps) {
  const { language, setLanguage } = useLanguage();

  const initialName = profile?.name || '';
  const initialEmail = profile?.email || '';
  const initialAvatarUrl = profile?.avatarUrl || '';
  const initialAvatarColor =
    profile?.avatarColor && profile.avatarColor !== '#E50914'
      ? profile.avatarColor
      : '#1E3A8A';
  const initialPrefLang = profile?.preferredLanguage || language;

  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl);
  const [avatarColor, setAvatarColor] = useState(initialAvatarColor);
  const [preferredLang, setPreferredLang] = useState<'te' | 'en'>(initialPrefLang);
  const [showPhotoUrlInput, setShowPhotoUrlInput] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isDirty = useMemo(() => {
    return (
      name.trim() !== initialName.trim() ||
      email.trim() !== initialEmail.trim() ||
      avatarUrl.trim() !== initialAvatarUrl.trim() ||
      avatarColor !== initialAvatarColor ||
      preferredLang !== initialPrefLang
    );
  }, [
    name,
    email,
    avatarUrl,
    avatarColor,
    preferredLang,
    initialName,
    initialEmail,
    initialAvatarUrl,
    initialAvatarColor,
    initialPrefLang,
  ]);

  const handleBackPress = () => {
    if (!isDirty) {
      onBack();
      return;
    }
    Alert.alert(
      isTelugu ? 'సేవ్ చేయని మార్పులు' : 'Unsaved Changes',
      isTelugu
        ? 'మీరు చేసిన మార్పులు సేవ్ చేయలేదు. బయటకు వెళ్లాలనుకుంటున్నారా?'
        : 'You have unsaved changes. Discard them and go back?',
      [
        { text: isTelugu ? 'ఉండండి' : 'Stay', style: 'cancel' },
        { text: isTelugu ? 'వదిలేయండి' : 'Discard', style: 'destructive', onPress: onBack },
      ]
    );
  };

  const handlePhotoAction = () => {
    setShowPhotoUrlInput((prev) => !prev);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!profile?.isVerified) {
      setErrorMsg(
        isTelugu
          ? 'ప్రొఫైల్ సేవ్ చేయడానికి ముందుగా మీ మొబైల్ నంబర్ ధృవీకరించండి.'
          : 'Please verify your mobile number first to save profile changes.'
      );
      return;
    }

    if (name.trim().length < 2) {
      setErrorMsg(
        isTelugu
          ? 'దయచేసి కనీసం 2 అక్షరాల పేరును నమోదు చేయండి.'
          : 'Display name must be at least 2 characters.'
      );
      return;
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg(
        isTelugu ? 'సరైన ఇమెయిల్ చిరునామాను నమోదు చేయండి.' : 'Please enter a valid email address.'
      );
      return;
    }

    if (avatarUrl.trim() && !/^https?:\/\//i.test(avatarUrl.trim())) {
      setErrorMsg(
        isTelugu
          ? 'ప్రొఫైల్ ఫోటో URL https:// తో ప్రారంభం కావాలి.'
          : 'Profile photo URL must start with https://'
      );
      return;
    }

    setSaving(true);
    try {
      const updated = await AccountService.updateProfile(profile, {
        name,
        email,
        avatarUrl,
        avatarColor,
        preferredLanguage: preferredLang,
      });
      setLanguage(preferredLang);
      onSaveProfile(updated);
      setSuccessMsg(
        isTelugu
          ? 'ప్రొఫైల్ వివరాలు విజయవంతంగా సేవ్ చేయబడ్డాయి.'
          : 'Profile changes saved successfully.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || (isTelugu ? 'సేవ్ చేయడంలో లోపం' : 'Failed to save profile'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <AccountSubHeader
        title={isTelugu ? 'ప్రొఫైల్ సవరించండి' : 'Edit Profile'}
        onBack={handleBackPress}
        palette={palette}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {successMsg ? <AccountBanner type="success" message={successMsg} palette={palette} /> : null}
        {errorMsg ? <AccountBanner type="error" message={errorMsg} palette={palette} /> : null}

        {!profile?.isVerified ? (
          <View
            style={[
              styles.verifyNoticeCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <Text style={[styles.verifyNoticeTitle, { color: palette.textPrimary }]}>
              {isTelugu ? 'మొబైల్ నంబర్ ధృవీకరణ అవసరం' : 'Mobile Verification Required'}
            </Text>
            <Text style={[styles.verifyNoticeSub, { color: palette.textMuted }]}>
              {isTelugu
                ? 'మీ ప్రొఫైల్‌ను సేవ్ చేయడానికి OTP ద్వారా సైన్ ఇన్ చేయండి.'
                : 'Verify your mobile number via OTP to unlock editing and saving your profile.'}
            </Text>
            <TouchableOpacity
              style={[styles.verifyBtn, { backgroundColor: palette.accent }]}
              onPress={onOpenVerifyMobile}>
              <Text style={styles.verifyBtnText}>
                {isTelugu ? 'మొబైల్ OTP తో సైన్ ఇన్' : 'Verify Mobile Number'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Avatar Preview & Change Photo */}
        <View style={styles.avatarSection}>
          <View style={[styles.avatarLarge, { backgroundColor: avatarColor }]}>
            {avatarUrl.trim() ? (
              <Image source={{ uri: avatarUrl.trim() }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarInitials}>{getInitials(name || profile?.name)}</Text>
            )}
          </View>

          <TouchableOpacity
            style={[
              styles.changePhotoBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
            onPress={handlePhotoAction}>
            <Ionicons name="camera-outline" size={16} color={palette.textPrimary} />
            <Text style={[styles.changePhotoText, { color: palette.textPrimary }]}>
              {isTelugu ? 'ప్రొఫైల్ ఫోటో మార్చండి' : 'Change Profile Photo'}
            </Text>
          </TouchableOpacity>

          <View style={styles.colorSwatches}>
            {AVATAR_COLOR_OPTIONS.map((col) => (
              <TouchableOpacity
                key={col}
                onPress={() => setAvatarColor(col)}
                style={[
                  styles.colorDot,
                  { backgroundColor: col },
                  avatarColor === col && { borderWidth: 2.5, borderColor: '#FFFFFF' },
                ]}
              />
            ))}
          </View>

          {showPhotoUrlInput ? (
            <View style={styles.photoInputWrap}>
              <Text style={[styles.helperNote, { color: palette.textMuted }]}>
                {isTelugu
                  ? 'నేరుగా ఇమేజ్ HTTPS లింక్ ఇవ్వండి (గ్యాలరీ పికర్ కోసం expo-image-picker అవసరం).'
                  : 'Enter a public HTTPS image URL (native device gallery picker requires expo-image-picker module).'}
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.inputBackground,
                    borderColor: palette.border,
                    color: palette.textPrimary,
                  },
                ]}
                value={avatarUrl}
                onChangeText={setAvatarUrl}
                placeholder="https://example.com/photo.jpg"
                placeholderTextColor={palette.textMuted}
                autoCapitalize="none"
                keyboardType="url"
              />
            </View>
          ) : null}
        </View>

        {/* Display Name */}
        <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
          {isTelugu ? 'పేరు (Display Name) *' : 'Display Name *'}
        </Text>
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: palette.inputBackground,
              borderColor: palette.border,
              color: palette.textPrimary,
            },
          ]}
          value={name}
          onChangeText={setName}
          placeholder={isTelugu ? 'మీ పేరు నమోదు చేయండి' : 'Enter your display name'}
          placeholderTextColor={palette.textMuted}
          maxLength={60}
        />

        {/* Mobile Number (Verified or Trigger Verify) */}
        <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
          {isTelugu ? 'మొబైల్ నంబర్' : 'Mobile Number'}
        </Text>
        <View
          style={[
            styles.mobileCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <View style={styles.mobileLeft}>
            <Text style={[styles.mobileText, { color: palette.textPrimary }]}>
              {profile?.mobile ? `+91 ${profile.mobile}` : isTelugu ? 'నమోదు కాలేదు' : 'Not set'}
            </Text>
            {profile?.isVerified ? (
              <View style={styles.verifiedChip}>
                <Ionicons name="shield-checkmark" size={12} color={palette.success} />
                <Text style={[styles.verifiedChipText, { color: palette.success }]}>
                  {isTelugu ? 'ధృవీకరించబడింది' : 'Verified'}
                </Text>
              </View>
            ) : null}
          </View>
          <TouchableOpacity onPress={onOpenVerifyMobile}>
            <Text style={[styles.changeMobileLink, { color: palette.accent }]}>
              {profile?.isVerified
                ? isTelugu
                  ? 'మార్చండి'
                  : 'Change / Verify'
                : isTelugu
                ? 'ధృవీకరించండి'
                : 'Verify'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Email Address */}
        <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
          {isTelugu ? 'ఇమెయిల్ చిరునామా (ఐచ్ఛికం)' : 'Email Address (Optional)'}
        </Text>
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: palette.inputBackground,
              borderColor: palette.border,
              color: palette.textPrimary,
            },
          ]}
          value={email}
          onChangeText={setEmail}
          placeholder="reader@example.com"
          placeholderTextColor={palette.textMuted}
          keyboardType="email-address"
          autoCapitalize="none"
        />

        {/* Preferred Language */}
        <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
          {isTelugu ? 'ప్రాధాన్య భాష' : 'Preferred Language'}
        </Text>
        <View style={styles.langRow}>
          {[
            { id: 'te' as const, label: 'తెలుగు (Telugu)' },
            { id: 'en' as const, label: 'English' },
          ].map((opt) => {
            const active = preferredLang === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                style={[
                  styles.langChip,
                  {
                    backgroundColor: active ? palette.accent : palette.surface,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
                onPress={() => setPreferredLang(opt.id)}>
                <Text
                  style={[
                    styles.langChipText,
                    { color: active ? '#FFFFFF' : palette.textPrimary },
                  ]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={[
            styles.saveBtn,
            { backgroundColor: palette.accent },
            saving && { opacity: 0.65 },
          ]}
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.85}>
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.saveBtnText}>
              {isTelugu ? 'మార్పులను సేవ్ చేయండి' : 'Save Changes'}
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 18, paddingBottom: 40 },
  verifyNoticeCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 18,
    gap: 8,
  },
  verifyNoticeTitle: { fontSize: 15, fontWeight: '800' },
  verifyNoticeSub: { fontSize: 12.5, lineHeight: 18 },
  verifyBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    marginTop: 4,
  },
  verifyBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  avatarSection: { alignItems: 'center', marginBottom: 20, gap: 10 },
  avatarLarge: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarInitials: { color: '#FFFFFF', fontSize: 28, fontWeight: '800' },
  changePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
  },
  changePhotoText: { fontSize: 12.5, fontWeight: '600' },
  colorSwatches: { flexDirection: 'row', gap: 10, marginTop: 2 },
  colorDot: { width: 22, height: 22, borderRadius: 11 },
  photoInputWrap: { width: '100%', marginTop: 6, gap: 6 },
  helperNote: { fontSize: 11.5, lineHeight: 16 },
  fieldLabel: { fontSize: 13, fontWeight: '700', marginBottom: 6, marginTop: 14 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14.5,
  },
  mobileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  mobileLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mobileText: { fontSize: 14.5, fontWeight: '700' },
  verifiedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  verifiedChipText: { fontSize: 11, fontWeight: '700' },
  changeMobileLink: { fontSize: 13, fontWeight: '700' },
  langRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  langChip: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  langChipText: { fontSize: 13.5, fontWeight: '700' },
  saveBtn: {
    marginTop: 26,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
