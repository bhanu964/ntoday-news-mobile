import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '@/context/LanguageContext';
import { usePreferences } from '@/context/PreferencesContext';

export type FeedFilterType = 'latest' | 'unread' | 'feedback';

interface TopHeaderProps {
  activeFilter: FeedFilterType;
  unreadCount: number;
  isTelugu?: boolean;
  onFilterChange: (filter: FeedFilterType) => void;
  onLanguageToggle?: () => void;
  onUserPress: () => void;
}

export function TopHeader({
  activeFilter,
  unreadCount,
  isTelugu: propIsTelugu,
  onFilterChange,
  onLanguageToggle,
  onUserPress,
}: TopHeaderProps) {
  const insets = useSafeAreaInsets();
  const { isTelugu: ctxIsTelugu, t, toggleLanguage } = useLanguage();
  const { resolvedAppearance } = usePreferences();
  const isLight = resolvedAppearance === 'light';
  const isTelugu = propIsTelugu !== undefined ? propIsTelugu : ctxIsTelugu;

  const handleLangPress = () => {
    if (onLanguageToggle) {
      onLanguageToggle();
    } else {
      toggleLanguage();
    }
  };

  return (
    <View
      style={[
        styles.headerContainer,
        {
          paddingTop: Math.max(insets.top, 8),
          backgroundColor: isLight ? '#FFFFFF' : '#121214',
          borderBottomColor: isLight ? '#E2E8F0' : '#26262a',
        },
      ]}>
      {/* 1. Left: Profile Icon + Enlarged NToday News Logo */}
      <View style={styles.leftSection}>
        <TouchableOpacity
          style={[
            styles.userButton,
            isLight && {
              backgroundColor: '#F1F5F9',
              borderColor: '#CBD5E1',
            },
          ]}
          onPress={onUserPress}
          activeOpacity={0.7}
          accessibilityLabel="User Profile and Settings">
          <Ionicons name="person-outline" size={18} color={isLight ? '#0F172A' : '#FFFFFF'} />
        </TouchableOpacity>

        <Image
          source={require('../../assets/images/ntoday-official-logo.png')}
          style={styles.headerLogo}
          resizeMode="contain"
          accessibilityLabel="N Today News"
        />
      </View>

      {/* 2. Center: Segmented Filter Capsule (News | Unread) */}
      <View
        style={[
          styles.segmentedContainer,
          isLight && {
            backgroundColor: '#F1F5F9',
            borderColor: '#E2E8F0',
          },
        ]}>
        {/* News */}
        <TouchableOpacity
          style={[
            styles.segmentPill,
            activeFilter === 'latest' &&
              (isLight ? styles.segmentPillActiveLight : styles.segmentPillActive),
          ]}
          onPress={() => onFilterChange('latest')}
          activeOpacity={0.8}>
          <Text
            style={[
              styles.segmentText,
              isLight && { color: '#475569' },
              activeFilter === 'latest' &&
                (isLight ? styles.segmentTextActiveLight : styles.segmentTextActive),
            ]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.1}>
            {t.newsTab}
          </Text>
        </TouchableOpacity>

        {/* Unread with Red Badge */}
        <TouchableOpacity
          style={[
            styles.segmentPill,
            activeFilter === 'unread' &&
              (isLight ? styles.segmentPillActiveLight : styles.segmentPillActive),
          ]}
          onPress={() => onFilterChange('unread')}
          activeOpacity={0.8}>
          <Text
            style={[
              styles.segmentText,
              isLight && { color: '#475569' },
              activeFilter === 'unread' &&
                (isLight ? styles.segmentTextActiveLight : styles.segmentTextActive),
            ]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.1}>
            {t.unreadTab}
          </Text>
          {unreadCount > 0 && (
            <View style={styles.badgeRed}>
              <Text style={styles.badgeRedText} maxFontSizeMultiplier={1.0}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* 3. Right: Smooth Capsule [తె / A] Language Toggle */}
      <TouchableOpacity
        style={[
          styles.langPill,
          isLight && {
            backgroundColor: '#F1F5F9',
            borderColor: '#CBD5E1',
          },
        ]}
        activeOpacity={0.75}
        onPress={handleLangPress}
        accessibilityLabel={isTelugu ? 'Switch language to English' : 'Switch language to Telugu'}>
        <View style={[styles.langSegment, isTelugu && styles.langSegmentActive]}>
          <Text
            style={[
              styles.langText,
              isLight && { color: '#475569' },
              isTelugu && styles.langTextActive,
            ]}
            maxFontSizeMultiplier={1.0}>
            తె
          </Text>
        </View>
        <View style={[styles.langSegment, !isTelugu && styles.langSegmentActive]}>
          <Text
            style={[
              styles.langText,
              isLight && { color: '#475569' },
              !isTelugu && styles.langTextActive,
            ]}
            maxFontSizeMultiplier={1.0}>
            A
          </Text>
        </View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 8,
    gap: 8,
    backgroundColor: '#121214',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#26262a',
    zIndex: 10,
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  userButton: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#1E1E24',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLogo: {
    width: 48,
    height: 29,
  },
  segmentedContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    backgroundColor: '#1f1f23',
    borderRadius: 24,
    padding: 2.5,
    gap: 2,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  segmentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5.5,
    borderRadius: 20,
  },
  segmentPillActive: {
    backgroundColor: '#FFFFFF',
  },
  segmentPillActiveLight: {
    backgroundColor: '#0F172A',
  },
  segmentText: {
    color: '#A1A1AA',
    fontSize: 12.5,
    fontWeight: '700',
  },
  segmentTextActive: {
    color: '#09090B',
    fontWeight: '800',
  },
  segmentTextActiveLight: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  badgeRed: {
    backgroundColor: '#E50914',
    borderRadius: 10,
    paddingHorizontal: 4,
    paddingVertical: 1,
    marginLeft: 4,
  },
  badgeRedText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    flexShrink: 0,
    backgroundColor: '#1f1f23',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    padding: 3,
    gap: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  langSegment: {
    minWidth: 28,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 999,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  langSegmentActive: {
    backgroundColor: '#E50914',
  },
  langText: {
    color: '#D4D4D8',
    fontSize: 11.5,
    fontWeight: '700',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  langTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
