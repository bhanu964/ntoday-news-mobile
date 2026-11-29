import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SHORT_REPORT_REASONS } from '@/types/shorts';
import { ShortsService } from '@/services/shortsService';
import { usePreferences } from '@/context/PreferencesContext';

interface ReportShortModalProps {
  visible: boolean;
  shortId: string | null;
  shortTitle: string;
  isTelugu: boolean;
  onClose: () => void;
  onSubmitted?: (message: string) => void;
}

export function ReportShortModal({
  visible,
  shortId,
  shortTitle,
  isTelugu,
  onClose,
  onSubmitted,
}: ReportShortModalProps) {
  const insets = useSafeAreaInsets();
  const { palette, resolvedAppearance } = usePreferences();
  const isLight = resolvedAppearance === 'light';

  const [selectedReason, setSelectedReason] = useState<string>(SHORT_REPORT_REASONS[0].labelEn);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!shortId || submitting) return;
    setSubmitting(true);
    const res = await ShortsService.reportShort(shortId, selectedReason, details.trim());
    setSubmitting(false);
    setDetails('');
    onSubmitted?.(res.message);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.sheet,
            {
              paddingBottom: Math.max(insets.bottom, 16),
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}>
          <View style={[styles.header, { borderBottomColor: palette.border }]}>
            <Text style={[styles.title, { color: palette.textPrimary }]}>
              {isTelugu ? 'కంటెంట్ రిపోర్ట్ చేయండి' : 'Report Short Video'}
            </Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={palette.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            <Text style={[styles.videoTitle, { color: palette.textMuted }]} numberOfLines={2}>
              {shortTitle}
            </Text>

            {SHORT_REPORT_REASONS.map((reason) => {
              const label = isTelugu ? reason.labelTe : reason.labelEn;
              const active = selectedReason === reason.labelEn;
              return (
                <TouchableOpacity
                  key={reason.key}
                  style={[
                    styles.reasonRow,
                    { backgroundColor: isLight ? '#F8FAFC' : '#1c1c20', borderColor: active ? '#E50914' : palette.border },
                  ]}
                  onPress={() => setSelectedReason(reason.labelEn)}>
                  <Ionicons
                    name={active ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={active ? '#E50914' : palette.textMuted}
                  />
                  <Text style={[styles.reasonText, { color: palette.textPrimary }]}>{label}</Text>
                </TouchableOpacity>
              );
            })}

            <TextInput
              style={[
                styles.detailsInput,
                {
                  backgroundColor: isLight ? '#F8FAFC' : '#1c1c20',
                  color: palette.textPrimary,
                  borderColor: palette.border,
                },
              ]}
              placeholder={isTelugu ? 'అదనపు వివరాలు (ఐచ్ఛికం)...' : 'Additional context (optional)...'}
              placeholderTextColor={palette.textMuted}
              multiline
              maxLength={400}
              value={details}
              onChangeText={setDetails}
            />

            <TouchableOpacity
              style={styles.submitBtn}
              disabled={submitting}
              onPress={handleSubmit}>
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>
                  {isTelugu ? 'రిపోర్ట్ పంపండి' : 'Submit Report'}
                </Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
    maxHeight: '82%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    padding: 16,
    gap: 10,
  },
  videoTitle: {
    fontSize: 12,
    marginBottom: 4,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  reasonText: {
    fontSize: 13.5,
    fontWeight: '600',
    flex: 1,
  },
  detailsInput: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    minHeight: 74,
    textAlignVertical: 'top',
    fontSize: 13,
    marginTop: 4,
  },
  submitBtn: {
    backgroundColor: '#E50914',
    paddingVertical: 13,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: 6,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
