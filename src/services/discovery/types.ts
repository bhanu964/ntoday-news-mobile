import {
  NewsShort,
  ProviderStatusInfo,
  ShortDiscoveryKeyword,
  ShortPublisher,
  ShortVideoPlatform,
} from '@/types/shorts';

export interface ProviderDiscoverOutput {
  platform: ShortVideoPlatform;
  candidates: NewsShort[];
  errors: string[];
  quotaNote?: string | null;
}

export interface VideoDiscoveryProvider {
  readonly platform: ShortVideoPlatform;
  getStatus(): ProviderStatusInfo;
  discover(publishers: ShortPublisher[], keywords: ShortDiscoveryKeyword[]): Promise<ProviderDiscoverOutput>;
  resolveUrl(rawUrl: string): Promise<{ valid: boolean; candidate?: NewsShort; error?: string }>;
}
