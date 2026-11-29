import { AppState, AppStateStatus, Platform } from 'react-native';
import * as Speech from 'expo-speech';
import type { Voice } from 'expo-speech';

export type TtsSpeechLanguage = 'te' | 'en';
export type TtsPlaybackStatus = 'idle' | 'preparing' | 'playing' | 'paused' | 'stopped' | 'error';
export type TtsPlaybackRate = 0.75 | 1 | 1.25 | 1.5 | 2;
export const TTS_PLAYBACK_RATES: readonly TtsPlaybackRate[] = [1, 1.25, 1.5, 2, 0.75];

export type VoiceAvailabilityNoticeCode =
  | 'missing_telugu_voice'
  | 'missing_english_voice'
  | 'gender_unconfirmed'
  | 'voices_unavailable'
  | null;

export interface TtsArticleInput {
  articleId: string;
  title: string;
  body: string;
  sourceLanguageHint?: TtsSpeechLanguage;
}

export interface PreparedSpeechData {
  detectedLanguage: TtsSpeechLanguage;
  languageTag: 'te-IN' | 'en-IN' | 'en-US';
  targetGender: 'female' | 'male';
  cleanTitle: string;
  chunks: string[];
  totalChars: number;
}

export interface SelectedVoiceResolution {
  voiceIdentifier?: string;
  voiceName?: string;
  voiceLanguage: string;
  matchedPreferredGender: boolean;
  noticeCode: VoiceAvailabilityNoticeCode;
}

export interface TtsPlaybackSnapshot {
  articleId: string | null;
  title: string;
  status: TtsPlaybackStatus;
  detectedLanguage: TtsSpeechLanguage | null;
  voiceName: string | null;
  voiceLanguage: string | null;
  matchedPreferredGender: boolean;
  noticeCode: VoiceAvailabilityNoticeCode;
  errorMessage: string | null;
  currentChunkIndex: number;
  totalChunks: number;
  progress: number; // 0..1
  rate: number;
  elapsedSeconds: number;
  estimatedTotalSeconds: number;
}

/**
 * Pluggable TTS Provider contract so a Cloud TTS engine can be swapped in
 * without modifying article UI or Mini Audio Player components.
 */
export interface ArticleTtsEngine {
  readonly engineName: string;
  subscribe(listener: (snapshot: TtsPlaybackSnapshot) => void): () => void;
  getSnapshot(): TtsPlaybackSnapshot;
  playArticle(input: TtsArticleInput): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  setRate(rate: number): Promise<void>;
  skipForward(): Promise<void>;
  skipBackward(): Promise<void>;
  dispose(): void;
}

const TELUGU_CHAR_REGEX = /[\u0C00-\u0C7F]/g;
const LATIN_CHAR_REGEX = /[A-Za-z]/g;

// Known gender markers across Google Android TTS, Apple AVSpeechSynthesizer, and Web Speech API
const FEMALE_VOICE_PATTERNS = [
  'female',
  'woman',
  '-f-',
  '_f_',
  'te-in-x-tea',
  'te-in-x-tef',
  'te-in-x-tee',
  'te-in-x-teb',
  'lekha',
  'veena',
  'sangeeta',
  'shruti',
  'neerja',
  'vani',
  'kanya',
  'samantha',
  'victoria',
  'karen',
  'kate',
  'moira',
  'tessa',
  'zira',
  'heera',
  'kalpana',
  'swara',
];

const MALE_VOICE_PATTERNS = [
  'male',
  'man',
  '-m-',
  '_m_',
  'te-in-x-tem',
  'te-in-x-ted',
  'en-in-x-enc',
  'en-in-x-end',
  'en-in-x-ahp',
  'rishi',
  'prabhat',
  'madhur',
  'mohan',
  'suresh',
  'daniel',
  'aaron',
  'arthur',
  'oliver',
  'david',
  'mark',
  'alex',
  'ryan',
  'guy',
  'george',
  'thomas',
  'ravi',
  'hemant',
  'fred',
  'reed',
  'gordon',
  'rocko',
  'eddy',
];

const BOILERPLATE_LINE_PATTERNS: RegExp[] = [
  /^(advertisement|sponsored|promoted|recommended|related stories?|trending now)\b/i,
  /^(read also|also read|read more|watch also|subscribe now|follow us on|join our)\b/i,
  /^(tags?|categories|filed under|published on|updated on)\s*:/i,
  /^(share this (article|story)|click here to|tap here to)\b/i,
  /^(copyright|©)\s*\d{0,4}/i,
  /^(ntoday news|n today news)\s*[|\-–:]?\s*$/i,
  /^(ఇది కూడా చదవండి|మరిన్ని వార్తల కోసం|తాజా వార్తల కోసం|వాట్సాప్ గ్రూప్|టెలిగ్రామ్ ఛానల్)/,
];

const DEFAULT_SNAPSHOT: TtsPlaybackSnapshot = {
  articleId: null,
  title: '',
  status: 'idle',
  detectedLanguage: null,
  voiceName: null,
  voiceLanguage: null,
  matchedPreferredGender: false,
  noticeCode: null,
  errorMessage: null,
  currentChunkIndex: 0,
  totalChunks: 0,
  progress: 0,
  rate: 1,
  elapsedSeconds: 0,
  estimatedTotalSeconds: 0,
};

export function formatAudioTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function getNextPlaybackRate(current: number): TtsPlaybackRate {
  const idx = TTS_PLAYBACK_RATES.findIndex((r) => Math.abs(r - current) < 0.05);
  if (idx === -1) return 1.25;
  return TTS_PLAYBACK_RATES[(idx + 1) % TTS_PLAYBACK_RATES.length];
}

export function estimateChunkTimeline(
  chunks: string[],
  lang: TtsSpeechLanguage
): { chunkDurations: number[]; cumulativeStarts: number[]; totalBaseSeconds: number } {
  const charsPerSecond = lang === 'te' ? 12 : 14;
  const chunkDurations: number[] = [];
  const cumulativeStarts: number[] = [];
  let running = 0;

  for (const chunk of chunks) {
    cumulativeStarts.push(running);
    const dur = Math.max(1.5, chunk.length / charsPerSecond);
    chunkDurations.push(dur);
    running += dur;
  }

  return {
    chunkDurations,
    cumulativeStarts,
    totalBaseSeconds: Math.max(1, Math.round(running)),
  };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&ndash;|&mdash;/gi, ', ')
    .replace(/&hellip;/gi, '.')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCharCode(code) : ' ';
    });
}

export function cleanTextForSpeech(raw: string): string {
  if (!raw) return '';

  let cleaned = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, ' ')
    .replace(/<ins[\s\S]*?<\/ins>/gi, ' ')
    .replace(/<\/?(p|div|li|br|h[1-6]|blockquote)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  cleaned = decodeHtmlEntities(cleaned)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    // Strip URLs and email addresses so TTS doesn't spell domains aloud
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/www\.\S+/gi, ' ')
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, ' ')
    // Strip standalone hashtags/handles while preserving normal words
    .replace(/(^|\s)[#@][A-Za-z0-9_]+/g, ' ')
    // Remove decorative dividers and repeated punctuation symbols
    .replace(/[*=_~`|<>^\\]{2,}/g, ' ')
    .replace(/[•▪▸►◆◇→⇒👉✅🔥🔴⭐]+/g, ' ')
    .replace(/\r\n/g, '\n');

  const keptLines = cleaned
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => {
      if (!line) return false;
      if (line.length <= 2 && !/[\u0C00-\u0C7FA-Za-z0-9]/.test(line)) return false;
      return !BOILERPLATE_LINE_PATTERNS.some((re) => re.test(line));
    });

  return keptLines.join('\n');
}

function normalizeSpokenTokens(text: string, lang: TtsSpeechLanguage): string {
  let out = text
    .replace(/!+/g, '!')
    .replace(/\?+/g, '?')
    .replace(/\.{2,}/g, '.')
    .replace(/\s*([,;:])\s*/g, '$1 ');

  if (lang === 'te') {
    out = out
      .replace(/₹\s*([\d,.]+)/g, 'రూపాయలు $1 ')
      .replace(/\bRs\.?\s*([\d,.]+)/gi, 'రూపాయలు $1 ')
      .replace(/(\d+)\s*%/g, '$1 శాతం')
      .replace(/\s*&\s*/g, ', ');
  } else {
    out = out
      .replace(/₹\s*([\d,.]+)/g, 'Rupees $1 ')
      .replace(/\bRs\.?\s*([\d,.]+)/gi, 'Rupees $1 ')
      .replace(/(\d+)\s*%/g, '$1 percent')
      .replace(/\bDr\.\s+/g, 'Doctor ')
      .replace(/\bMr\.\s+/g, 'Mister ')
      .replace(/\bMrs\.\s+/g, 'Missus ')
      .replace(/\bMs\.\s+/g, 'Miss ')
      .replace(/\bNo\.\s*(\d+)/gi, 'Number $1')
      .replace(/\s*&\s*/g, ' and ');
  }

  return out.replace(/[ \t]+/g, ' ').trim();
}

/**
 * Detects article language primarily from extracted content rather than device/UI settings.
 */
export function detectArticleSpeechLanguage(
  title: string,
  body: string,
  sourceLanguageHint?: TtsSpeechLanguage
): TtsSpeechLanguage {
  const sample = `${title} ${body}`;
  const teluguCount = (sample.match(TELUGU_CHAR_REGEX) || []).length;
  const latinCount = (sample.match(LATIN_CHAR_REGEX) || []).length;

  if (teluguCount >= 5 && (teluguCount >= latinCount * 0.25 || latinCount < 25)) {
    return 'te';
  }
  if (latinCount >= 12 && teluguCount < 5) {
    return 'en';
  }
  if (teluguCount > latinCount) {
    return 'te';
  }
  if (latinCount > teluguCount) {
    return 'en';
  }
  return sourceLanguageHint || 'te';
}

function ensureTerminalPunctuation(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (/[.!?।॥]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

function splitLongSentence(sentence: string, maxLen: number): string[] {
  if (sentence.length <= maxLen) return [sentence];
  const segments: string[] = [];
  let remaining = sentence.trim();

  while (remaining.length > maxLen) {
    const windowStr = remaining.slice(0, maxLen);
    let cutIndex = Math.max(
      windowStr.lastIndexOf('; '),
      windowStr.lastIndexOf(', '),
      windowStr.lastIndexOf('—'),
      windowStr.lastIndexOf('- ')
    );
    if (cutIndex < Math.floor(maxLen * 0.45)) {
      cutIndex = windowStr.lastIndexOf(' ');
    }
    if (cutIndex < Math.floor(maxLen * 0.3)) {
      cutIndex = maxLen;
    } else {
      cutIndex += 1;
    }
    const piece = remaining.slice(0, cutIndex).trim();
    if (piece) segments.push(piece);
    remaining = remaining.slice(cutIndex).trim();
  }

  if (remaining) segments.push(remaining);
  return segments;
}

/**
 * Splits cleaned article text into natural sentence chunks below engine limits
 * so pause/resume, progress tracking, and long-article playback work consistently.
 */
export function chunkSpeechSegments(
  cleanTitle: string,
  paragraphLines: string[],
  lang: TtsSpeechLanguage,
  maxChunkChars: number
): string[] {
  const chunks: string[] = [];
  // Keep sentence chunks compact so pause/resume and skip forward/back feel responsive
  const safeLimit = Math.max(140, Math.min(maxChunkChars, 240));

  if (cleanTitle) {
    const spokenTitle = ensureTerminalPunctuation(normalizeSpokenTokens(cleanTitle, lang));
    if (spokenTitle) {
      chunks.push(...splitLongSentence(spokenTitle, safeLimit));
    }
  }

  for (const para of paragraphLines) {
    const normalizedPara = ensureTerminalPunctuation(normalizeSpokenTokens(para, lang));
    if (!normalizedPara) continue;

    // Split along sentence punctuation while keeping delimiters attached
    const rawSentences = normalizedPara.match(/[^.!?।॥]+[.!?।॥]*/g) || [normalizedPara];
    let buffer = '';

    for (const rawSentence of rawSentences) {
      const sentence = rawSentence.trim();
      if (!sentence) continue;

      if (sentence.length > safeLimit) {
        if (buffer) {
          chunks.push(buffer);
          buffer = '';
        }
        chunks.push(...splitLongSentence(sentence, safeLimit));
        continue;
      }

      if (!buffer) {
        buffer = sentence;
      } else if (buffer.length + 1 + sentence.length <= safeLimit) {
        buffer = `${buffer} ${sentence}`;
      } else {
        chunks.push(buffer);
        buffer = sentence;
      }
    }

    if (buffer) {
      chunks.push(buffer);
    }
  }

  return chunks;
}

function normalizeForCompare(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
}

export function prepareArticleForSpeech(
  input: TtsArticleInput,
  engineMaxLength: number
): PreparedSpeechData {
  const cleanTitle = cleanTextForSpeech(input.title).replace(/\n+/g, ' ').trim();
  const cleanBody = cleanTextForSpeech(input.body);
  const detectedLanguage = detectArticleSpeechLanguage(
    cleanTitle,
    cleanBody,
    input.sourceLanguageHint
  );

  const normalizedTitleKey = normalizeForCompare(cleanTitle);
  const paragraphs = cleanBody
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean)
    .filter((p, idx) => {
      // Avoid speaking an immediately repeated article headline
      if (idx === 0 && normalizedTitleKey.length > 8) {
        const pKey = normalizeForCompare(p);
        if (pKey === normalizedTitleKey) return false;
      }
      return true;
    });

  const chunks = chunkSpeechSegments(cleanTitle, paragraphs, detectedLanguage, engineMaxLength);
  const totalChars = chunks.reduce((acc, c) => acc + c.length, 0);

  return {
    detectedLanguage,
    languageTag: detectedLanguage === 'te' ? 'te-IN' : 'en-IN',
    targetGender: detectedLanguage === 'te' ? 'female' : 'male',
    cleanTitle,
    chunks,
    totalChars,
  };
}

function voiceTextBlob(v: Voice): string {
  return `${v.identifier || ''} ${v.name || ''}`.toLowerCase();
}

function isKnownFemaleVoice(v: Voice): boolean {
  const blob = voiceTextBlob(v);
  return FEMALE_VOICE_PATTERNS.some((p) => blob.includes(p));
}

function isKnownMaleVoice(v: Voice): boolean {
  const blob = voiceTextBlob(v);
  return MALE_VOICE_PATTERNS.some((p) => blob.includes(p));
}

function normalizeLocale(lang?: string): string {
  return (lang || '').replace(/_/g, '-').toLowerCase();
}

/**
 * Selects the best available runtime voice matching:
 * - Telugu -> Telugu Female (te-IN preferred)
 * - English -> English Male (en-IN preferred)
 */
export function selectBestVoiceFromList(
  voices: Voice[],
  targetLang: TtsSpeechLanguage
): SelectedVoiceResolution {
  if (!voices || voices.length === 0) {
    return {
      voiceLanguage: targetLang === 'te' ? 'te-IN' : 'en-IN',
      matchedPreferredGender: false,
      noticeCode: targetLang === 'te' ? 'missing_telugu_voice' : 'voices_unavailable',
    };
  }

  if (targetLang === 'te') {
    const teVoices = voices.filter((v) => {
      const loc = normalizeLocale(v.language);
      const blob = voiceTextBlob(v);
      return loc === 'te' || loc.startsWith('te-') || blob.includes('telugu');
    });

    if (teVoices.length === 0) {
      return {
        voiceLanguage: 'te-IN',
        matchedPreferredGender: false,
        noticeCode: 'missing_telugu_voice',
      };
    }

    const scored = teVoices
      .map((v) => {
        const loc = normalizeLocale(v.language);
        const female = isKnownFemaleVoice(v);
        const male = isKnownMaleVoice(v);
        let score = 0;
        if (loc === 'te-in') score += 40;
        if (female) score += 60;
        if (male) score -= 50;
        if (String(v.quality).toLowerCase() === 'enhanced') score += 15;
        // Prefer local offline-ready Android voices over network-only when tied
        if (voiceTextBlob(v).includes('-local')) score += 5;
        return { voice: v, score, female, male };
      })
      .sort((a, b) => b.score - a.score);

    const best = scored[0];
    return {
      voiceIdentifier: best.voice.identifier,
      voiceName: best.voice.name || best.voice.identifier,
      voiceLanguage: best.voice.language || 'te-IN',
      matchedPreferredGender: best.female || !best.male,
      noticeCode: best.male ? 'gender_unconfirmed' : null,
    };
  }

  // Target: English Male (prefer Indian English en-IN)
  const enVoices = voices.filter((v) => {
    const loc = normalizeLocale(v.language);
    return loc === 'en' || loc.startsWith('en-');
  });

  if (enVoices.length === 0) {
    return {
      voiceLanguage: 'en-IN',
      matchedPreferredGender: false,
      noticeCode: 'missing_english_voice',
    };
  }

  const scored = enVoices
    .map((v) => {
      const loc = normalizeLocale(v.language);
      const male = isKnownMaleVoice(v);
      const female = isKnownFemaleVoice(v);
      let score = 0;
      if (loc === 'en-in') score += 45;
      else if (loc === 'en-gb' || loc === 'en-us' || loc === 'en-au') score += 20;
      if (male) score += 80;
      if (female) score -= 45;
      if (String(v.quality).toLowerCase() === 'enhanced') score += 15;
      if (voiceTextBlob(v).includes('-local')) score += 5;
      return { voice: v, score, male, female };
    })
    .sort((a, b) => b.score - a.score);

  const best = scored[0];
  return {
    voiceIdentifier: best.voice.identifier,
    voiceName: best.voice.name || best.voice.identifier,
    voiceLanguage: best.voice.language || 'en-IN',
    matchedPreferredGender: best.male,
    noticeCode: best.male ? null : 'gender_unconfirmed',
  };
}

async function fetchAvailableVoicesSafely(): Promise<Voice[]> {
  try {
    const timeout = new Promise<Voice[]>((resolve) => setTimeout(() => resolve([]), 1500));
    return await Promise.race([Speech.getAvailableVoicesAsync(), timeout]);
  } catch {
    return [];
  }
}

class ExpoSpeechArticleTtsEngine implements ArticleTtsEngine {
  readonly engineName = 'expo-speech';
  private snapshot: TtsPlaybackSnapshot = { ...DEFAULT_SNAPSHOT };
  private listeners = new Set<(s: TtsPlaybackSnapshot) => void>();

  private activePrepared: PreparedSpeechData | null = null;
  private activeVoice: SelectedVoiceResolution | null = null;
  private timeline: { chunkDurations: number[]; cumulativeStarts: number[]; totalBaseSeconds: number } = {
    chunkDurations: [],
    cumulativeStarts: [],
    totalBaseSeconds: 0,
  };
  private playbackRate: number = 1;
  private basePositionSeconds: number = 0;
  private progressTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickMs: number = 0;

  private sessionToken = 0;
  private stopIntent: 'none' | 'pause' | 'stop' = 'none';
  private appStateSub: { remove: () => void } | null = null;

  constructor() {
    this.ensureAppStateListener();
  }

  private ensureAppStateListener() {
    if (this.appStateSub) return;
    try {
      this.appStateSub = AppState.addEventListener('change', this.handleAppStateChange);
    } catch {
      // Non-native test environments
    }
  }

  private handleAppStateChange = (nextState: AppStateStatus) => {
    // Pause cleanly on incoming calls / backgrounding rather than continuing unseen background speech
    if ((nextState === 'background' || nextState === 'inactive') && this.snapshot.status === 'playing') {
      void this.pause();
    }
  };

  private clearProgressTimer() {
    if (this.progressTimer !== null) {
      clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
  }

  private computeScaledTiming(): { elapsedSeconds: number; estimatedTotalSeconds: number; progress: number } {
    const rate = Math.max(0.5, this.playbackRate || 1);
    const totalBase = this.timeline.totalBaseSeconds;
    if (totalBase <= 0) {
      return { elapsedSeconds: 0, estimatedTotalSeconds: 0, progress: 0 };
    }
    const estimatedTotalSeconds = Math.max(1, Math.round(totalBase / rate));
    const progress = Math.max(0, Math.min(1, this.basePositionSeconds / totalBase));
    const elapsedSeconds = Math.min(
      estimatedTotalSeconds,
      Math.max(0, Math.floor(this.basePositionSeconds / rate))
    );
    return { elapsedSeconds, estimatedTotalSeconds, progress };
  }

  private startProgressTimer(token: number) {
    this.clearProgressTimer();
    this.lastTickMs = Date.now();
    this.progressTimer = setInterval(() => {
      if (token !== this.sessionToken || this.snapshot.status !== 'playing' || !this.activePrepared) {
        this.clearProgressTimer();
        return;
      }

      const now = Date.now();
      const deltaWallSec = Math.max(0, (now - this.lastTickMs) / 1000);
      this.lastTickMs = now;

      const idx = Math.min(
        Math.max(0, this.snapshot.currentChunkIndex),
        Math.max(0, this.timeline.chunkDurations.length - 1)
      );
      const chunkStart = this.timeline.cumulativeStarts[idx] ?? 0;
      const chunkDur = this.timeline.chunkDurations[idx] ?? 2;
      const chunkCeiling = Math.max(chunkStart, chunkStart + chunkDur - 0.25);

      this.basePositionSeconds = Math.min(
        chunkCeiling,
        this.basePositionSeconds + deltaWallSec * this.playbackRate
      );

      const timing = this.computeScaledTiming();
      if (
        timing.elapsedSeconds !== this.snapshot.elapsedSeconds ||
        Math.abs(timing.progress - this.snapshot.progress) >= 0.01
      ) {
        this.updateSnapshot({
          elapsedSeconds: timing.elapsedSeconds,
          estimatedTotalSeconds: timing.estimatedTotalSeconds,
          progress: timing.progress,
        });
      }
    }, 450);
  }

  private updateSnapshot(patch: Partial<TtsPlaybackSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  subscribe(listener: (snapshot: TtsPlaybackSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): TtsPlaybackSnapshot {
    return this.snapshot;
  }

  async playArticle(input: TtsArticleInput): Promise<void> {
    this.ensureAppStateListener();
    const token = ++this.sessionToken;
    this.stopIntent = 'stop';
    this.clearProgressTimer();

    try {
      await Speech.stop();
    } catch {
      // Safe stop reset before starting new playback
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined' && !('speechSynthesis' in window)) {
      this.updateSnapshot({
        ...DEFAULT_SNAPSHOT,
        articleId: input.articleId,
        title: input.title,
        rate: this.playbackRate,
        status: 'error',
        errorMessage: 'Text-to-Speech is not supported in this browser.',
      });
      return;
    }

    const prepared = prepareArticleForSpeech(
      input,
      Speech.maxSpeechInputLength || 3800
    );

    if (prepared.chunks.length === 0) {
      this.updateSnapshot({
        ...DEFAULT_SNAPSHOT,
        articleId: input.articleId,
        title: input.title,
        rate: this.playbackRate,
        status: 'error',
        errorMessage: 'No readable article text available.',
      });
      return;
    }

    this.activePrepared = prepared;
    this.timeline = estimateChunkTimeline(prepared.chunks, prepared.detectedLanguage);
    this.basePositionSeconds = 0;
    const initialTiming = this.computeScaledTiming();

    this.updateSnapshot({
      articleId: input.articleId,
      title: prepared.cleanTitle || input.title,
      status: 'preparing',
      detectedLanguage: prepared.detectedLanguage,
      voiceName: null,
      voiceLanguage: prepared.languageTag,
      matchedPreferredGender: false,
      noticeCode: null,
      errorMessage: null,
      currentChunkIndex: 0,
      totalChunks: prepared.chunks.length,
      progress: 0,
      rate: this.playbackRate,
      elapsedSeconds: 0,
      estimatedTotalSeconds: initialTiming.estimatedTotalSeconds,
    });

    const voices = await fetchAvailableVoicesSafely();
    if (token !== this.sessionToken) return;

    const voiceResolution = selectBestVoiceFromList(voices, prepared.detectedLanguage);
    this.activeVoice = voiceResolution;

    this.stopIntent = 'none';
    this.updateSnapshot({
      voiceName: voiceResolution.voiceName || null,
      voiceLanguage: voiceResolution.voiceLanguage,
      matchedPreferredGender: voiceResolution.matchedPreferredGender,
      noticeCode: voiceResolution.noticeCode,
    });

    this.speakChunk(0, token);
  }

  private speakChunk(chunkIndex: number, token: number, preserveWithinChunk = false) {
    if (token !== this.sessionToken || !this.activePrepared) return;

    const chunks = this.activePrepared.chunks;
    if (chunkIndex >= chunks.length) {
      this.clearProgressTimer();
      this.activePrepared = null;
      this.basePositionSeconds = this.timeline.totalBaseSeconds;
      const doneTiming = this.computeScaledTiming();
      this.updateSnapshot({
        status: 'stopped',
        currentChunkIndex: chunks.length,
        progress: 1,
        elapsedSeconds: doneTiming.estimatedTotalSeconds,
      });
      return;
    }

    const total = chunks.length;
    const text = chunks[chunkIndex];
    const resolution = this.activeVoice;
    const langTag = resolution?.voiceLanguage || this.activePrepared.languageTag;

    if (!preserveWithinChunk) {
      this.basePositionSeconds = this.timeline.cumulativeStarts[chunkIndex] ?? 0;
    }
    const timing = this.computeScaledTiming();

    this.updateSnapshot({
      status: 'playing',
      currentChunkIndex: chunkIndex,
      totalChunks: total,
      rate: this.playbackRate,
      progress: timing.progress,
      elapsedSeconds: timing.elapsedSeconds,
      estimatedTotalSeconds: timing.estimatedTotalSeconds,
    });
    this.startProgressTimer(token);

    const engineSpeechRate = Math.max(0.5, Math.min(2.0, 0.96 * this.playbackRate));

    try {
      Speech.speak(text, {
        language: langTag,
        voice: resolution?.voiceIdentifier,
        rate: engineSpeechRate,
        pitch: this.activePrepared.targetGender === 'male' ? 0.95 : 1.0,
        volume: 1.0,
        useApplicationAudioSession: false,
        onDone: () => {
          if (token !== this.sessionToken || this.stopIntent !== 'none') return;
          this.speakChunk(chunkIndex + 1, token);
        },
        onStopped: () => {
          if (token !== this.sessionToken) return;
          this.clearProgressTimer();
          if (this.stopIntent === 'pause') {
            this.updateSnapshot({ status: 'paused' });
            return;
          }
          if (this.stopIntent === 'none') {
            // External OS interruption (phone call / audio focus loss)
            this.updateSnapshot({ status: 'paused' });
          }
        },
        onError: (err: Error) => {
          if (token !== this.sessionToken) return;
          this.clearProgressTimer();
          this.stopIntent = 'stop';
          this.updateSnapshot({
            status: 'error',
            errorMessage: err?.message || 'Speech playback failed on this device.',
          });
        },
      });
    } catch (err: any) {
      if (token !== this.sessionToken) return;
      this.clearProgressTimer();
      this.updateSnapshot({
        status: 'error',
        errorMessage: err?.message || 'Unable to start speech engine.',
      });
    }
  }

  async pause(): Promise<void> {
    if (this.snapshot.status !== 'playing') return;
    this.stopIntent = 'pause';
    this.clearProgressTimer();
    // Using sentence-chunk checkpoint + stop works uniformly on Android, iOS & Web
    try {
      await Speech.stop();
    } catch {
      // Ignore engine stop errors
    }
    this.updateSnapshot({ status: 'paused' });
  }

  async resume(): Promise<void> {
    if (this.snapshot.status !== 'paused' || !this.activePrepared) return;
    const resumeIndex = Math.min(
      Math.max(0, this.snapshot.currentChunkIndex),
      Math.max(0, this.activePrepared.chunks.length - 1)
    );
    const token = ++this.sessionToken;
    this.stopIntent = 'none';
    this.speakChunk(resumeIndex, token);
  }

  async setRate(rate: number): Promise<void> {
    const safeRate = Math.max(0.5, Math.min(2.0, Number(rate) || 1));
    this.playbackRate = safeRate;

    const timing = this.computeScaledTiming();
    if (this.snapshot.status === 'idle' || this.snapshot.status === 'stopped' || !this.activePrepared) {
      this.updateSnapshot({ rate: safeRate });
      return;
    }

    if (this.snapshot.status !== 'playing') {
      this.updateSnapshot({
        rate: safeRate,
        elapsedSeconds: timing.elapsedSeconds,
        estimatedTotalSeconds: timing.estimatedTotalSeconds,
        progress: timing.progress,
      });
      return;
    }

    // Restart current chunk immediately at new speed without losing position
    const token = ++this.sessionToken;
    this.stopIntent = 'stop';
    this.clearProgressTimer();
    try {
      await Speech.stop();
    } catch {
      // Ignore engine stop errors
    }
    if (token !== this.sessionToken || !this.activePrepared) return;
    this.stopIntent = 'none';
    this.speakChunk(this.snapshot.currentChunkIndex, token, true);
  }

  async skipForward(): Promise<void> {
    if (
      !this.activePrepared ||
      this.activePrepared.chunks.length === 0 ||
      (this.snapshot.status !== 'playing' && this.snapshot.status !== 'paused')
    ) {
      return;
    }
    const nextIdx = this.snapshot.currentChunkIndex + 1;

    if (nextIdx >= this.activePrepared.chunks.length) {
      await this.stop();
      return;
    }

    const wasPlaying = this.snapshot.status === 'playing';
    const token = ++this.sessionToken;
    this.stopIntent = 'stop';
    this.clearProgressTimer();
    try {
      await Speech.stop();
    } catch {
      // Ignore stop errors
    }
    if (token !== this.sessionToken || !this.activePrepared) return;

    if (wasPlaying) {
      this.stopIntent = 'none';
      this.speakChunk(nextIdx, token);
      return;
    }

    this.basePositionSeconds = this.timeline.cumulativeStarts[nextIdx] ?? 0;
    const timing = this.computeScaledTiming();
    this.stopIntent = 'pause';
    this.updateSnapshot({
      status: 'paused',
      currentChunkIndex: nextIdx,
      progress: timing.progress,
      elapsedSeconds: timing.elapsedSeconds,
      estimatedTotalSeconds: timing.estimatedTotalSeconds,
    });
  }

  async skipBackward(): Promise<void> {
    if (
      !this.activePrepared ||
      this.activePrepared.chunks.length === 0 ||
      (this.snapshot.status !== 'playing' && this.snapshot.status !== 'paused')
    ) {
      return;
    }
    const targetIdx = Math.max(0, this.snapshot.currentChunkIndex - 1);
    const wasPlaying = this.snapshot.status === 'playing';
    const token = ++this.sessionToken;
    this.stopIntent = 'stop';
    this.clearProgressTimer();
    try {
      await Speech.stop();
    } catch {
      // Ignore stop errors
    }
    if (token !== this.sessionToken || !this.activePrepared) return;

    if (wasPlaying) {
      this.stopIntent = 'none';
      this.speakChunk(targetIdx, token);
      return;
    }

    this.basePositionSeconds = this.timeline.cumulativeStarts[targetIdx] ?? 0;
    const timing = this.computeScaledTiming();
    this.stopIntent = 'pause';
    this.updateSnapshot({
      status: 'paused',
      currentChunkIndex: targetIdx,
      progress: timing.progress,
      elapsedSeconds: timing.elapsedSeconds,
      estimatedTotalSeconds: timing.estimatedTotalSeconds,
    });
  }

  async stop(): Promise<void> {
    this.sessionToken++;
    this.stopIntent = 'stop';
    this.clearProgressTimer();
    this.activePrepared = null;
    this.activeVoice = null;
    this.timeline = { chunkDurations: [], cumulativeStarts: [], totalBaseSeconds: 0 };
    this.basePositionSeconds = 0;
    try {
      await Speech.stop();
    } catch {
      // Ignore engine stop errors
    }
    this.updateSnapshot({ ...DEFAULT_SNAPSHOT, rate: this.playbackRate });
  }

  dispose(): void {
    void this.stop();
    if (this.appStateSub) {
      this.appStateSub.remove();
      this.appStateSub = null;
    }
  }
}

export const TtsService: ArticleTtsEngine = new ExpoSpeechArticleTtsEngine();
