import React from 'react';
import { useRouter } from 'expo-router';
import { NewsShortsView } from '@/components/shorts/NewsShortsView';
import { useLanguage } from '@/context/LanguageContext';

export default function ShortsRouteScreen() {
  const router = useRouter();
  const { isTelugu } = useLanguage();

  return (
    <NewsShortsView
      isTelugu={isTelugu}
      isActiveScreen={true}
      onBack={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/');
        }
      }}
    />
  );
}
