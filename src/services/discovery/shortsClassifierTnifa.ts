import {
  NewsShort,
  NewsShortCategory,
  RejectedShortLog,
  ShortDiscoveryKeyword,
  ShortFeedMixMode,
  ShortPublisher,
  TnifaWeights,
} from '@/types/shorts';

export const SHORTS_NEWS_CATEGORIES: NewsShortCategory[] = [
  { id: 'all', name: 'All News', name_te: 'అన్నీ', slug: 'all', sort_order: 0 },
  { id: '1', name: 'Breaking News', name_te: 'బ్రేకింగ్ న్యూస్', slug: 'breaking', sort_order: 1 },
  { id: '2', name: 'India National News', name_te: 'జాతీయ వార్తలు', slug: 'national', sort_order: 2 },
  { id: '3', name: 'Telangana News', name_te: 'తెలంగాణ వార్తలు', slug: 'telangana', sort_order: 3 },
  { id: '4', name: 'Andhra Pradesh News', name_te: 'ఆంధ్రప్రదేశ్ వార్తలు', slug: 'andhra-pradesh', sort_order: 4 },
  { id: '5', name: 'Hyderabad News', name_te: 'హైదరాబాద్ వార్తలు', slug: 'hyderabad', sort_order: 5 },
  { id: '6', name: 'Politics', name_te: 'రాజకీయాలు', slug: 'politics', sort_order: 6 },
  { id: '7', name: 'Government', name_te: 'ప్రభుత్వం', slug: 'government', sort_order: 7 },
  { id: '8', name: 'Crime', name_te: 'క్రైమ్ న్యూస్', slug: 'crime', sort_order: 8 },
  { id: '9', name: 'Police', name_te: 'పోలీస్ వార్తలు', slug: 'police', sort_order: 9 },
  { id: '10', name: 'Public Safety', name_te: 'ప్రజా భద్రత', slug: 'public-safety', sort_order: 10 },
  { id: '11', name: 'Elections', name_te: 'ఎన్నికలు', slug: 'elections', sort_order: 11 },
  { id: '12', name: 'Business and Economy', name_te: 'వ్యాపారం & ఆర్థికం', slug: 'business-economy', sort_order: 12 },
];

export const DEFAULT_TNIFA_WEIGHTS: TnifaWeights = {
  relevanceWeight: 0.25,
  freshnessWeight: 0.2,
  engagementWeight: 0.2,
  trustWeight: 0.15,
  regionalWeight: 0.1,
  userInterestWeight: 0.1,
  samePublisherPenalty: 12,
  sameClusterPenalty: 28,
  minRelevanceThreshold: 42,
};

const BLOCKED_NON_NEWS_TERMS = [
  'dance', 'dancing', 'choreography', 'comedy skit', 'prank', 'gaming', 'bgmi', 'free fire',
  'pubg', 'makeup tutorial', 'fashion haul', 'dj remix', 'song cover', 'teaser', 'jukebox',
  'full movie', 'trailer reaction', 'tiktok trend', 'డ్యాన్స్', 'కామెడీ', 'ప్రాంక్', 'గేమింగ్',
];

const STRONG_NEWS_SIGNALS = [
  'news', 'breaking', 'live', 'bulletin', 'update', 'report', 'india', 'telangana',
  'hyderabad', 'andhra', 'amaravati', 'vijayawada', 'visakhapatnam', 'delhi', 'parliament',
  'government', 'govt', 'policy', 'assembly', 'minister', 'cm ', 'pm ', 'police', 'crime',
  'fir', 'arrest', 'election', 'cabinet', 'budget', 'court', 'traffic', 'weather', 'cyclone',
  'వార్త', 'న్యూస్', 'బ్రేకింగ్', 'ప్రభుత్వ', 'మంత్రి', 'పోలీసు', 'క్రైమ్', 'కేసు',
  'అరెస్ట్', 'తెలంగాణ', 'ఆంధ్ర', 'హైదరాబాద్', 'విజయవాడ', 'అమరావతి', 'ఎన్నిక',
  'समाचार', 'खबर', 'सरकार', 'पुलिस', 'तेलंगाना', 'आंध्र', 'भारत', 'संसद',
];

export interface ClassificationOutcome {
  eligible: boolean;
  relevanceScore: number;
  language: 'te' | 'en' | 'hi';
  region: string;
  eventLocation: string;
  categorySlug: string;
  categoryName: string;
  categoryNameTe: string;
  clusterKey: string;
  rejectionReason?: string;
}

export function detectLanguage(text: string): 'te' | 'en' | 'hi' {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return 'en';
}

export function detectEventLocation(title: string, description: string, fallbackRegion?: string): { region: string; location: string } {
  const txt = `${title} ${description}`.toLowerCase();

  if (/\b(hyderabad|secunderabad|ghmc|jubilee hills|banjara hills|kukatpally)\b/i.test(txt) || txt.includes('హైదరాబాద్') || txt.includes('हैदराबाद')) {
    return { region: 'telangana', location: 'Hyderabad' };
  }
  if (/\b(warangal|karimnagar|khammam|nizamabad|nalgonda|telangana)\b/i.test(txt) || txt.includes('తెలంగాణ') || txt.includes('వరంగల్')) {
    return { region: 'telangana', location: 'Telangana' };
  }
  if (/\b(amaravati|vijayawada|visakhapatnam|vizag|tirupati|guntur|kurnool|andhra)\b/i.test(txt) || txt.includes('అమరావతి') || txt.includes('విజయవాడ') || txt.includes('విశాఖ') || txt.includes('ఆంధ్ర')) {
    return { region: 'andhra-pradesh', location: txt.includes('విజయవాడ') || txt.includes('vijayawada') ? 'Vijayawada' : 'Andhra Pradesh' };
  }
  if (/\b(delhi|new delhi|parliament|lok sabha|rajya sabha|supreme court|mumbai|bengaluru|chennai|india)\b/i.test(txt) || txt.includes('ఢిల్లీ') || txt.includes('పార్లమెంట్') || txt.includes('दिल्ली') || txt.includes('भारत')) {
    return { region: 'india', location: txt.includes('delhi') || txt.includes('ఢిల్లీ') || txt.includes('दिल्ली') ? 'New Delhi' : 'India' };
  }
  if (fallbackRegion === 'telangana') return { region: 'telangana', location: 'Telangana' };
  if (fallbackRegion === 'andhra-pradesh') return { region: 'andhra-pradesh', location: 'Andhra Pradesh' };
  return { region: 'india', location: 'India' };
}

function detectCategory(lower: string, region: string): { slug: string; name: string; nameTe: string } {
  const bySlug = (slug: string) => {
    const found = SHORTS_NEWS_CATEGORIES.find((c) => c.slug === slug) || SHORTS_NEWS_CATEGORIES[1];
    return { slug: found.slug, name: found.name, nameTe: found.name_te };
  };

  if (/(police|dgp|commissioner|traffic|పోలీస|पुलिस)/i.test(lower)) return bySlug('police');
  if (/(crime|murder|arrest|fir|theft|scam|క్రైమ్|కేసు|అరెస్ట్|హత్య|अपराध)/i.test(lower)) return bySlug('crime');
  if (/(election|polling|nomination|votes|ఎన్నిక|ఓటింగ్)/i.test(lower)) return bySlug('elections');
  if (/(economy|sensex|nifty|rbi|gst|budget|farmers|msp|ఆర్థిక|వ్యాపార|బడ్జెట్)/i.test(lower)) return bySlug('business-economy');
  if (/(cyclone|flood|weather|rain|safety|rescue|భద్రత|వర్ష|తుఫాన్)/i.test(lower)) return bySlug('public-safety');
  if (/(cabinet|scheme|g\.o|government|collector|ప్రభుత్వ|పథకం|सरकार)/i.test(lower)) return bySlug('government');
  if (/(minister|mla|mp|party|congress|bjp|brs|tdp|ysrcp|రాజకీయ|అసెంబ్లీ|राजनीति)/i.test(lower)) return bySlug('politics');
  if (/(breaking|alert|urgent|బ్రేకింగ్|తాజా|🔴)/i.test(lower)) return bySlug('breaking');
  if (/(hyderabad|హైదరాబాద్|हैदराबाद)/i.test(lower)) return bySlug('hyderabad');
  if (region === 'telangana') return bySlug('telangana');
  if (region === 'andhra-pradesh') return bySlug('andhra-pradesh');
  return bySlug('national');
}

function buildClusterKey(title: string, region: string, categorySlug: string): string {
  const tokens = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['news', 'live', 'latest', 'today', 'video', 'shorts'].includes(w))
    .slice(0, 4)
    .sort()
    .join('-');
  return `${region}:${categorySlug}:${tokens || 'general'}`;
}

export function classifyShortCandidate(
  short: NewsShort,
  keywords: ShortDiscoveryKeyword[],
  publisher?: ShortPublisher,
  minThreshold = DEFAULT_TNIFA_WEIGHTS.minRelevanceThreshold
): ClassificationOutcome {
  const text = `${short.title} ${short.description}`.trim();
  const lower = text.toLowerCase();
  const language = detectLanguage(text);
  const { region, location } = detectEventLocation(short.title, short.description, publisher?.region || short.region);
  const cat = detectCategory(lower, region);

  // Trusted news organization feeds carry inherent baseline editorial signal
  const publisherBonus = publisher && publisher.trustLevel >= 80 ? 34 : 18;
  let score = publisherBonus;

  for (const sig of STRONG_NEWS_SIGNALS) {
    if (lower.includes(sig.trim())) {
      score += 10;
    }
  }
  for (const kw of keywords) {
    if (kw.isActive && kw.keyword && lower.includes(kw.keyword.toLowerCase())) {
      score += 9;
    }
  }

  let blockedTerm = '';
  for (const bad of BLOCKED_NON_NEWS_TERMS) {
    if (lower.includes(bad)) {
      blockedTerm = bad;
      score -= 45;
      break;
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  if (blockedTerm && score < minThreshold) {
    return {
      eligible: false,
      relevanceScore: score,
      language,
      region,
      eventLocation: location,
      categorySlug: cat.slug,
      categoryName: cat.name,
      categoryNameTe: cat.nameTe,
      clusterKey: buildClusterKey(short.title, region, cat.slug),
      rejectionReason: `Filtered non-news content matching "${blockedTerm}"`,
    };
  }

  if (score < minThreshold) {
    return {
      eligible: false,
      relevanceScore: score,
      language,
      region,
      eventLocation: location,
      categorySlug: cat.slug,
      categoryName: cat.name,
      categoryNameTe: cat.nameTe,
      clusterKey: buildClusterKey(short.title, region, cat.slug),
      rejectionReason: `Relevance score ${score} below threshold ${minThreshold}`,
    };
  }

  return {
    eligible: true,
    relevanceScore: score,
    language,
    region,
    eventLocation: location,
    categorySlug: cat.slug,
    categoryName: cat.name,
    categoryNameTe: cat.nameTe,
    clusterKey: buildClusterKey(short.title, region, cat.slug),
  };
}

/**
 * Client-side TNIFA eligibility + weighted scoring + 3-platform (Facebook, Instagram, X) & publisher diversity re-ranking.
 */
export function rankAndDiversifyShorts(
  candidates: NewsShort[],
  options: {
    publishers: ShortPublisher[];
    keywords: ShortDiscoveryKeyword[];
    preferredRegions: string[];
    preferredLanguage: string;
    weights?: TnifaWeights;
    mix?: ShortFeedMixMode;
    seenIds?: string[];
  }
): { ranked: NewsShort[]; rejectedLogs: RejectedShortLog[] } {
  const weights = options.weights || DEFAULT_TNIFA_WEIGHTS;
  const pubMap = new Map(options.publishers.map((p) => [p.id, p]));
  const seenSet = new Set(options.seenIds || []);
  const rejectedLogs: RejectedShortLog[] = [];
  const eligibleList: NewsShort[] = [];

  for (const item of candidates) {
    if (item.moderationStatus === 'rejected' || item.moderationStatus === 'disabled') continue;
    if (item.rightsStatus === 'revoked') continue;

    const pub = (item.publisherId ? pubMap.get(item.publisherId) : undefined)
      || options.publishers.find(
        (p) =>
          p.name.toLowerCase() === item.publisherName.toLowerCase() ||
          (item.publisherName.trim().length >= 3 &&
            p.name.toLowerCase().startsWith(item.publisherName.trim().toLowerCase()))
      );
    const effectiveThreshold =
      item.discoverySource === 'admin_manual'
        ? Math.min(weights.minRelevanceThreshold, 25)
        : weights.minRelevanceThreshold;
    const cls = classifyShortCandidate(item, options.keywords, pub, effectiveThreshold);
    if (!cls.eligible) {
      rejectedLogs.push({
        title: item.title,
        platform: item.sourcePlatform,
        reason: cls.rejectionReason || 'Failed news eligibility check',
        score: cls.relevanceScore,
      });
      continue;
    }

    const pubTs = item.publishedAt ? Date.parse(item.publishedAt) : Date.now();
    const ageHours = Math.max(0, (Date.now() - (Number.isFinite(pubTs) ? pubTs : Date.now())) / 3600000);
    const R = cls.relevanceScore;
    const F = Math.min(100, 100 * Math.exp(-ageHours / 36) + (item.isBreaking ? 10 : 0));
    const E = Math.min(100, 52 + item.likesCount * 2 + item.bookmarksCount * 3);
    const T = pub ? pub.trustLevel : 72;
    const prefNorm = options.preferredRegions.map((r) => (r === 'andhra' ? 'andhra-pradesh' : r));
    const P = prefNorm.includes(cls.region) ? 92 : cls.region === 'india' ? 68 : 45;
    const U = options.preferredLanguage === cls.language ? 85 : 55;

    let S =
      weights.relevanceWeight * R +
      weights.freshnessWeight * F +
      weights.engagementWeight * E +
      weights.trustWeight * T +
      weights.regionalWeight * P +
      weights.userInterestWeight * U;

    if (options.mix === 'trending') {
      S = 0.45 * E + 0.35 * F + 0.2 * R;
    } else if (options.mix === 'latest') {
      S = 0.75 * F + 0.25 * R;
    }
    if (seenSet.has(item.id)) {
      S = Math.max(1, S - 20);
    }

    eligibleList.push({
      ...item,
      language: item.language || cls.language,
      region: item.region || cls.region,
      eventLocation: item.eventLocation || cls.eventLocation,
      categorySlug: item.categorySlug || cls.categorySlug,
      categoryName: item.categoryName || cls.categoryName,
      categoryNameTe: item.categoryNameTe || cls.categoryNameTe,
      clusterKey: item.clusterKey || cls.clusterKey,
      tnifaScore: Number(S.toFixed(2)),
    });
  }

  // Greedy diversity re-ranking across publishers, platforms, and story clusters
  const pool = [...eligibleList].sort((a, b) => (b.tnifaScore || 0) - (a.tnifaScore || 0));
  const result: NewsShort[] = [];
  const pubCounts = new Map<string, number>();
  const clusterCounts = new Map<string, number>();
  const platCounts = new Map<string, number>();
  let lastPublisher = '';
  let lastPlatform = '';

  while (pool.length > 0) {
    let bestIdx = 0;
    let bestEff = -9999;

    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      const pKey = c.publisherName || c.attribution || c.id;
      const clKey = c.clusterKey || c.id;
      let eff = c.tnifaScore || 0;

      const pc = pubCounts.get(pKey) || 0;
      const cc = clusterCounts.get(clKey) || 0;
      const plc = platCounts.get(c.sourcePlatform) || 0;

      eff -= pc * weights.samePublisherPenalty;
      eff -= cc * weights.sameClusterPenalty;
      if (pKey === lastPublisher) eff -= 22;
      if (lastPlatform !== '' && c.sourcePlatform === lastPlatform) eff -= 14;
      if (c.sourcePlatform !== lastPlatform) eff += plc === 0 ? 12 : 6; // Interleave FB, IG, and X cleanly

      if (eff > bestEff) {
        bestEff = eff;
        bestIdx = i;
      }
    }

    const [chosen] = pool.splice(bestIdx, 1);
    const pKey = chosen.publisherName || chosen.attribution || chosen.id;
    const clKey = chosen.clusterKey || chosen.id;
    pubCounts.set(pKey, (pubCounts.get(pKey) || 0) + 1);
    clusterCounts.set(clKey, (clusterCounts.get(clKey) || 0) + 1);
    platCounts.set(chosen.sourcePlatform, (platCounts.get(chosen.sourcePlatform) || 0) + 1);
    lastPublisher = pKey;
    lastPlatform = chosen.sourcePlatform;
    result.push({ ...chosen, tnifaScore: Number(bestEff.toFixed(2)) });
  }

  return { ranked: result, rejectedLogs };
}
