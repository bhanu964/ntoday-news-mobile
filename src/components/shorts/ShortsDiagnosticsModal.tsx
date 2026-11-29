import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ShortsLocalDb } from '@/services/shortsLocalDb';
import { ShortsService } from '@/services/shortsService';
import {
  ShortDiscoveryKeyword,
  ShortPublisher,
  ShortsDiagnosticsSnapshot,
} from '@/types/shorts';

interface ShortsDiagnosticsModalProps {
  visible: boolean;
  isTelugu: boolean;
  onClose: () => void;
  onFeedUpdated?: () => void;
}

type ModalTab = 'status' | 'curate' | 'sources';

export function ShortsDiagnosticsModal({
  visible,
  isTelugu,
  onClose,
  onFeedUpdated,
}: ShortsDiagnosticsModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('status');
  const [snapshot, setSnapshot] = useState<ShortsDiagnosticsSnapshot | null>(null);
  const [publishers, setPublishers] = useState<ShortPublisher[]>([]);
  const [keywords, setKeywords] = useState<ShortDiscoveryKeyword[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Add Public URL Curator state
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [publisherInput, setPublisherInput] = useState('');
  const [isAddingUrl, setIsAddingUrl] = useState(false);
  const [curateMessage, setCurateMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Add keyword state
  const [newKeyword, setNewKeyword] = useState('');

  const loadDiagnostics = useCallback(async () => {
    setIsLoading(true);
    try {
      const [diag, pubs, kws] = await Promise.all([
        ShortsService.getDiagnosticsSnapshot(),
        ShortsLocalDb.getPublishers(),
        ShortsLocalDb.getKeywords(),
      ]);
      setSnapshot(diag);
      setPublishers(pubs);
      setKeywords(kws);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      setCurateMessage(null);
      loadDiagnostics();
    }
  }, [visible, loadDiagnostics]);

  const handleRunSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      await ShortsService.syncLocalDiscoveryEngine();
      await loadDiagnostics();
      onFeedUpdated?.();
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAddManualUrl = async () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setCurateMessage({
        ok: false,
        text: isTelugu ? 'దయచేసి వీడియో URL నమోదు చేయండి.' : 'Please paste a public YouTube, Instagram, Facebook, or X video URL.',
      });
      return;
    }
    setIsAddingUrl(true);
    setCurateMessage(null);
    try {
      const result = await ShortsService.addManualVideoUrl(trimmed, titleInput, publisherInput);
      setCurateMessage({ ok: result.success, text: result.message });
      if (result.success) {
        setUrlInput('');
        setTitleInput('');
        setPublisherInput('');
        await loadDiagnostics();
        onFeedUpdated?.();
      }
    } finally {
      setIsAddingUrl(false);
    }
  };

  const handleTogglePublisher = async (id: string) => {
    const updated = await ShortsLocalDb.togglePublisher(id);
    setPublishers(updated);
    onFeedUpdated?.();
  };

  const handleAddKeyword = async () => {
    const kw = newKeyword.trim();
    if (!kw) return;
    const updated = await ShortsLocalDb.addKeyword({
      keyword: kw,
      language: /[\u0C00-\u0C7F]/.test(kw) ? 'te' : 'en',
      categoryHint: 'breaking',
      regionHint: 'telangana',
      isActive: true,
    });
    setKeywords(updated);
    setNewKeyword('');
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.root}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>
              {isTelugu ? 'షార్ట్స్ డయాగ్నోస్టిక్స్ & సోర్సెస్' : 'Shorts Diagnostics & Sources'}
            </Text>
            <Text style={styles.headerSub}>
              {snapshot
                ? `Engine: ${snapshot.sourceMode === 'backend_api' ? 'Production API' : 'Local Expo Aggregator'}`
                : 'Inspecting player & 4-platform discovery'}
            </Text>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} accessibilityLabel="Close diagnostics">
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Sub-Tabs */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'status' && styles.tabBtnActive]}
            onPress={() => setActiveTab('status')}>
            <Ionicons name="pulse-outline" size={15} color={activeTab === 'status' ? '#FFFFFF' : '#A1A1AA'} />
            <Text style={[styles.tabText, activeTab === 'status' && styles.tabTextActive]}>
              {isTelugu ? 'స్థితి' : 'Status'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'curate' && styles.tabBtnActive]}
            onPress={() => setActiveTab('curate')}>
            <Ionicons name="add-circle-outline" size={15} color={activeTab === 'curate' ? '#FFFFFF' : '#A1A1AA'} />
            <Text style={[styles.tabText, activeTab === 'curate' && styles.tabTextActive]}>
              {isTelugu ? 'URL జోడించండి' : 'Add URL'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'sources' && styles.tabBtnActive]}
            onPress={() => setActiveTab('sources')}>
            <Ionicons name="tv-outline" size={15} color={activeTab === 'sources' ? '#FFFFFF' : '#A1A1AA'} />
            <Text style={[styles.tabText, activeTab === 'sources' && styles.tabTextActive]}>
              {isTelugu ? 'ఛానెల్స్' : 'Sources'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollBody} keyboardShouldPersistTaps="handled">
          {isLoading && !snapshot ? (
            <ActivityIndicator size="large" color="#E50914" style={{ marginTop: 40 }} />
          ) : null}

          {activeTab === 'status' && snapshot ? (
            <>
              {/* Playback Environment Card */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.cardTitle}>Player & Binary Capabilities</Text>
                  <View style={[styles.pill, snapshot.webViewAvailable ? styles.pillOk : styles.pillErr]}>
                    <Text style={styles.pillText}>
                      {snapshot.webViewAvailable ? 'WebView Active' : 'Rebuild Needed'}
                    </Text>
                  </View>
                </View>

                <View style={styles.kvRow}>
                  <Text style={styles.kvLabel}>Native WebView</Text>
                  <Text style={styles.kvValue}>{snapshot.webViewMethod}</Text>
                </View>
                <View style={styles.kvRow}>
                  <Text style={styles.kvLabel}>Hosted MP4 / HLS</Text>
                  <Text style={styles.kvValue}>
                    {snapshot.expoVideoAvailable ? 'expo-video enabled' : 'Unavailable'}
                  </Text>
                </View>
                <View style={styles.kvRow}>
                  <Text style={styles.kvLabel}>OS / Runtime</Text>
                  <Text style={styles.kvValue}>
                    {Platform.OS} | v{snapshot.appVersion} (rv {snapshot.runtimeVersion})
                  </Text>
                </View>
                <View style={styles.kvRow}>
                  <Text style={styles.kvLabel}>Backend API</Text>
                  <Text style={styles.kvValue}>{snapshot.backendStatus}</Text>
                </View>
              </View>

              {/* Sync Button & Counts */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.cardTitle}>4-Platform Discovery Engine</Text>
                  <TouchableOpacity
                    style={styles.syncBtn}
                    onPress={handleRunSync}
                    disabled={isSyncing}>
                    {isSyncing ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="refresh" size={14} color="#FFFFFF" />
                        <Text style={styles.syncBtnText}>Sync Now</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>

                <View style={styles.statsGrid}>
                  <View style={styles.statBox}>
                    <Text style={styles.statNum}>{snapshot.eligibleCount}</Text>
                    <Text style={styles.statLabel}>Eligible</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statNum}>{snapshot.discoveredPerPlatform.youtube || 0}</Text>
                    <Text style={styles.statLabel}>YouTube</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statNum}>{snapshot.discoveredPerPlatform.instagram || 0}</Text>
                    <Text style={styles.statLabel}>Instagram</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statNum}>{snapshot.discoveredPerPlatform.facebook || 0}</Text>
                    <Text style={styles.statLabel}>Facebook</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statNum}>{snapshot.discoveredPerPlatform.x || 0}</Text>
                    <Text style={styles.statLabel}>X</Text>
                  </View>
                </View>

                <Text style={styles.metaNote}>
                  Last Discovery:{' '}
                  {snapshot.lastDiscoveryAt
                    ? new Date(snapshot.lastDiscoveryAt).toLocaleString()
                    : 'Not run yet'}
                  {'  |  '}
                  Filtered Out: {snapshot.rejectedCount}
                </Text>
              </View>

              {/* Honest Platform Connection Statuses */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Platform Connector Truth Status</Text>
                {snapshot.providers.map((prov) => (
                  <View key={prov.platform} style={styles.providerRow}>
                    <View style={styles.providerTop}>
                      <Text style={styles.providerName}>{prov.platform.toUpperCase()}</Text>
                      <View
                        style={[
                          styles.pill,
                          prov.autoDiscovery
                            ? styles.pillOk
                            : prov.connected
                            ? styles.pillWarn
                            : styles.pillErr,
                        ]}>
                        <Text style={styles.pillText}>
                          {prov.autoDiscovery
                            ? 'Auto-Discovery'
                            : prov.connected
                            ? 'Manual URL / Embed'
                            : 'Needs API Key'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.providerMode}>{prov.mode}</Text>
                    {prov.quotaNote ? (
                      <Text style={styles.providerNote}>{prov.quotaNote}</Text>
                    ) : null}
                    {prov.lastError ? (
                      <Text style={styles.providerErr}>Last error: {prov.lastError}</Text>
                    ) : null}
                  </View>
                ))}
              </View>

              {/* Filtered / Rejected Video Audit */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  Non-News / Low-Score Rejections ({snapshot.rejectedReasons.length})
                </Text>
                {snapshot.rejectedReasons.length === 0 ? (
                  <Text style={styles.emptyText}>No rejected videos recorded in last sync.</Text>
                ) : (
                  snapshot.rejectedReasons.slice(0, 8).map((rej, idx) => (
                    <View key={`${rej.platform}-${idx}`} style={styles.logItem}>
                      <Text style={styles.logTitle} numberOfLines={1}>
                        [{rej.platform.toUpperCase()}] {rej.title}
                      </Text>
                      <Text style={styles.logSub}>
                        Score {rej.score} — {rej.reason}
                      </Text>
                    </View>
                  ))
                )}
              </View>

              {/* Player Error Log */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  Recent Player Init Errors ({snapshot.playerErrors.length})
                </Text>
                {snapshot.playerErrors.length === 0 ? (
                  <Text style={styles.emptyText}>No player errors logged on this device.</Text>
                ) : (
                  snapshot.playerErrors.slice(0, 8).map((err, idx) => (
                    <View key={`${err.shortId}-${idx}`} style={styles.logItem}>
                      <Text style={styles.logTitle}>
                        [{err.platform.toUpperCase()}] #{err.shortId}
                      </Text>
                      <Text style={styles.providerErr}>{err.message}</Text>
                      <Text style={styles.logSub}>{new Date(err.timestamp).toLocaleString()}</Text>
                    </View>
                  ))
                )}
              </View>
            </>
          ) : null}

          {activeTab === 'curate' ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Add News Video from Any of the 4 Platforms</Text>
              <Text style={styles.providerNote}>
                Paste any public YouTube Short/Watch link, Instagram Reel URL, Facebook Video/Reel URL, or X (Twitter) status URL. Official embed metadata is validated without scraping.
              </Text>

              <Text style={styles.inputLabel}>Public Video URL *</Text>
              <TextInput
                style={styles.input}
                value={urlInput}
                onChangeText={setUrlInput}
                placeholder="https://www.instagram.com/reel/... or facebook.com/... or x.com/... or youtube.com/..."
                placeholderTextColor="#71717A"
                autoCapitalize="none"
                autoCorrect={false}
              />

              <Text style={styles.inputLabel}>Headline / Title (optional)</Text>
              <TextInput
                style={styles.input}
                value={titleInput}
                onChangeText={setTitleInput}
                placeholder="Leave blank to auto-resolve via YouTube/oEmbed"
                placeholderTextColor="#71717A"
              />

              <Text style={styles.inputLabel}>Publisher / Channel Name (optional)</Text>
              <TextInput
                style={styles.input}
                value={publisherInput}
                onChangeText={setPublisherInput}
                placeholder="e.g. TV9 Telugu, NTV Telugu, News Clip"
                placeholderTextColor="#71717A"
              />

              {curateMessage ? (
                <View style={[styles.feedbackBox, curateMessage.ok ? styles.feedbackOk : styles.feedbackErr]}>
                  <Text style={styles.feedbackText}>{curateMessage.text}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleAddManualUrl}
                disabled={isAddingUrl}>
                {isAddingUrl ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Validate & Add to Shorts Feed</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : null}

          {activeTab === 'sources' ? (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Trusted News Publishers ({publishers.length})</Text>
                <Text style={styles.providerNote}>
                  Multiple independent Telugu and Indian news broadcasters configured for discovery:
                </Text>
                {publishers.map((pub) => (
                  <View key={pub.id} style={styles.pubRow}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={styles.pubName}>{pub.name}</Text>
                      <Text style={styles.logSub}>
                        {pub.platform.toUpperCase()} • {pub.region} • Trust {pub.trustLevel}
                      </Text>
                    </View>
                    <Switch
                      value={pub.isActive}
                      onValueChange={() => handleTogglePublisher(pub.id)}
                      trackColor={{ false: '#3F3F46', true: '#E50914' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                ))}
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>News Discovery Keywords ({keywords.length})</Text>
                <View style={styles.keywordInputRow}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                    value={newKeyword}
                    onChangeText={setNewKeyword}
                    placeholder="Add Telugu or English keyword..."
                    placeholderTextColor="#71717A"
                  />
                  <TouchableOpacity style={styles.kwAddBtn} onPress={handleAddKeyword}>
                    <Text style={styles.primaryBtnText}>Add</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.chipWrap}>
                  {keywords.map((kw) => (
                    <View key={kw.id} style={styles.kwChip}>
                      <Text style={styles.kwChipText}>{kw.keyword}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#09090B',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#27272A',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  headerSub: {
    color: '#A1A1AA',
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#18181B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#18181B',
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#18181B',
  },
  tabBtnActive: {
    backgroundColor: '#E50914',
  },
  tabText: {
    color: '#A1A1AA',
    fontSize: 12.5,
    fontWeight: '700',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  scrollBody: {
    padding: 14,
    paddingBottom: 42,
    gap: 12,
  },
  card: {
    backgroundColor: '#18181B',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#27272A',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  cardTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
    marginBottom: 8,
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#27272A',
    gap: 12,
  },
  kvLabel: {
    color: '#A1A1AA',
    fontSize: 12.5,
    fontWeight: '600',
  },
  kvValue: {
    color: '#F4F4F5',
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
  },
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
  },
  pillOk: {
    backgroundColor: 'rgba(34, 197, 94, 0.2)',
  },
  pillWarn: {
    backgroundColor: 'rgba(245, 158, 11, 0.22)',
  },
  pillErr: {
    backgroundColor: 'rgba(239, 68, 68, 0.22)',
  },
  pillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E50914',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  syncBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    marginVertical: 8,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#09090B',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  statNum: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  statLabel: {
    color: '#A1A1AA',
    fontSize: 10.5,
    marginTop: 2,
  },
  metaNote: {
    color: '#A1A1AA',
    fontSize: 11.5,
    marginTop: 6,
  },
  providerRow: {
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#27272A',
  },
  providerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  providerName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  providerMode: {
    color: '#E4E4E7',
    fontSize: 12,
    fontWeight: '600',
  },
  providerNote: {
    color: '#A1A1AA',
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 3,
  },
  providerErr: {
    color: '#FCA5A5',
    fontSize: 11.5,
    marginTop: 3,
  },
  logItem: {
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#27272A',
  },
  logTitle: {
    color: '#F4F4F5',
    fontSize: 12.5,
    fontWeight: '700',
  },
  logSub: {
    color: '#A1A1AA',
    fontSize: 11.5,
    marginTop: 2,
  },
  emptyText: {
    color: '#71717A',
    fontSize: 12.5,
  },
  inputLabel: {
    color: '#E4E4E7',
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#FFFFFF',
    fontSize: 13.5,
  },
  feedbackBox: {
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
  },
  feedbackOk: {
    backgroundColor: 'rgba(34, 197, 94, 0.16)',
  },
  feedbackErr: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
  },
  feedbackText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    lineHeight: 18,
  },
  primaryBtn: {
    backgroundColor: '#E50914',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 14,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  pubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#27272A',
  },
  pubName: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  keywordInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  kwAddBtn: {
    backgroundColor: '#E50914',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  kwChip: {
    backgroundColor: '#27272A',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  kwChipText: {
    color: '#E4E4E7',
    fontSize: 12,
    fontWeight: '600',
  },
});
