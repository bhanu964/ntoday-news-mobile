import { NewsShort } from '@/types/shorts';

export interface VideoPlaybackProviderProps {
  short: NewsShort;
  isActive: boolean;
  isMuted: boolean;
  isPaused: boolean;
  isTelugu: boolean;
  onReady: () => void;
  onError: (message: string) => void;
  onTogglePlayPause: () => void;
  onProgressReport?: (watchDurationSec: number, completionPct: number) => void;
}
