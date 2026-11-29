import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  FlatList,
  TextInput,
  KeyboardAvoidingView,
  Keyboard,
  LayoutChangeEvent,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NewsComment } from '@/types/news';
import { CommentsService } from '@/services/commentsService';
import { StorageService } from '@/services/storageService';
import { useLanguage } from '@/context/LanguageContext';

interface CommentsModalProps {
  visible: boolean;
  storyTitle: string;
  comments: NewsComment[];
  articleId?: string;
  isTelugu?: boolean;
  onClose: () => void;
  onAddComment: (comment: NewsComment) => void;
  onCommentsLoaded?: (comments: NewsComment[]) => void;
  onFetchComments?: () => Promise<NewsComment[]>;
  onSubmitComment?: (userName: string, text: string) => Promise<NewsComment>;
}

export function CommentsModal({
  visible,
  storyTitle,
  comments,
  articleId,
  isTelugu: propIsTelugu,
  onClose,
  onAddComment,
  onCommentsLoaded,
  onFetchComments,
  onSubmitComment,
}: CommentsModalProps) {
  const insets = useSafeAreaInsets();
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [androidKeyboardOffset, setAndroidKeyboardOffset] = useState(0);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const maxOverlayHeightRef = useRef(0);
  const latestOverlayHeightRef = useRef(0);
  const { isTelugu: ctxIsTelugu, t } = useLanguage();
  const isTelugu = propIsTelugu !== undefined ? propIsTelugu : ctxIsTelugu;

  useEffect(() => {
    if (!visible || (!articleId && !onFetchComments)) return;
    let cancelled = false;
    setLoadingComments(true);
    const loader = onFetchComments ? onFetchComments() : CommentsService.fetchComments(articleId!);
    loader
      .then((serverComments) => {
        if (!cancelled) {
          onCommentsLoaded?.(serverComments);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingComments(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, articleId]);

  useEffect(() => {
    if (!visible) {
      setAndroidKeyboardOffset(0);
      setIsKeyboardVisible(false);
      maxOverlayHeightRef.current = 0;
      return;
    }

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setIsKeyboardVisible(true);
      if (Platform.OS === 'android') {
        const kbdHeight = e.endCoordinates?.height || 0;
        const alreadyResizedBy = Math.max(
          0,
          maxOverlayHeightRef.current - latestOverlayHeightRef.current
        );
        // Only apply manual bottom offset when Android Modal window does not resize itself
        setAndroidKeyboardOffset(alreadyResizedBy >= kbdHeight * 0.6 ? 0 : kbdHeight);
      }
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setIsKeyboardVisible(false);
      setAndroidKeyboardOffset(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible]);

  const handleOverlayLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h > 0) {
      latestOverlayHeightRef.current = h;
      if (h > maxOverlayHeightRef.current) {
        maxOverlayHeightRef.current = h;
      }
    }
  };

  const handleSend = async () => {
    if (!commentText.trim()) return;

    const text = commentText.trim();
    const userName = t.commentsReaderName;
    setCommentText('');

    if (onSubmitComment || articleId) {
      try {
        const saved = onSubmitComment
          ? await onSubmitComment(userName, text)
          : await CommentsService.addComment(articleId!, userName, text);
        if (articleId && !onSubmitComment) {
          StorageService.addUserCommentHistory({
            id: saved.id,
            articleId,
            articleTitle: storyTitle,
            text: saved.text,
            createdAt: new Date().toISOString(),
          }).catch(() => {});
        }
        onAddComment(saved);
        return;
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : String(err);
        if (errMsg.toLowerCase().includes('rate limit')) {
          Alert.alert(t.commentsRateLimitTitle, t.commentsRateLimitMsg);
          return;
        }
        // Fallback to local
      }
    }

    const newComment: NewsComment = {
      id: `comment-${Date.now()}`,
      userName,
      text,
      timeAgo: 'Just now',
      likesCount: 0,
    };

    if (articleId) {
      StorageService.addUserCommentHistory({
        id: newComment.id,
        articleId,
        articleTitle: storyTitle,
        text: newComment.text,
        createdAt: new Date().toISOString(),
      }).catch(() => {});
    }

    onAddComment(newComment);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        onLayout={handleOverlayLayout}
        style={[
          styles.overlay,
          Platform.OS === 'android' && androidKeyboardOffset > 0
            ? { paddingBottom: androidKeyboardOffset }
            : null,
        ]}>
        <TouchableOpacity
          style={styles.backdropDismissArea}
          activeOpacity={1}
          onPress={() => {
            Keyboard.dismiss();
            onClose();
          }}
        />
        <View
          style={[
            styles.sheetContainer,
            {
              minHeight: isKeyboardVisible ? 210 : 340,
              maxHeight: isKeyboardVisible ? '92%' : '80%',
              paddingBottom: isKeyboardVisible ? 10 : Math.max(insets.bottom, 14),
            },
          ]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.dragHandle} />
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle}>{t.commentsTitle}</Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {storyTitle}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  Keyboard.dismiss();
                  onClose();
                }}
                style={styles.closeBtn}>
                <Ionicons name="close" size={22} color="#A1A1AA" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Comments List */}
          {loadingComments && comments.length === 0 ? (
            <View style={[styles.emptyContainer, isKeyboardVisible && styles.emptyContainerCompact]}>
              <ActivityIndicator size="small" color="#E50914" />
            </View>
          ) : comments.length === 0 ? (
            <View style={[styles.emptyContainer, isKeyboardVisible && styles.emptyContainerCompact]}>
              <Ionicons name="chatbubbles-outline" size={40} color="#52525B" />
              <Text
                style={styles.emptyText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}>
                {t.commentsEmptyTitle}
              </Text>
              {t.commentsEmptySubtitle ? (
                <Text style={styles.emptySubtext}>{t.commentsEmptySubtitle}</Text>
              ) : null}
            </View>
          ) : (
            <FlatList
              data={comments}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => (
                <View style={styles.commentItem}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{item.userName.charAt(0)}</Text>
                  </View>
                  <View style={styles.commentContent}>
                    <View style={styles.commentUserRow}>
                      <Text style={styles.userName}>{item.userName}</Text>
                      <Text style={styles.timeAgo}>{item.timeAgo}</Text>
                    </View>
                    <Text style={styles.commentText}>{item.text}</Text>
                  </View>
                </View>
              )}
            />
          )}

          {/* Add Comment Input Bar */}
          <View style={styles.inputBar}>
            <View style={{ flex: 1, position: 'relative' }}>
              <TextInput
                style={styles.input}
                placeholder={t.commentsPlaceholder}
                placeholderTextColor="#71717A"
                value={commentText}
                onChangeText={setCommentText}
                multiline
                maxLength={500}
              />
              {commentText.length > 350 && (
                <Text style={{ position: 'absolute', right: 12, bottom: -16, fontSize: 10, color: commentText.length >= 500 ? '#ef4444' : '#71717a' }}>
                  {commentText.length}/500
                </Text>
              )}
            </View>
            <TouchableOpacity
              style={[styles.sendBtn, !commentText.trim() && styles.sendBtnDisabled]}
              disabled={!commentText.trim()}
              onPress={handleSend}>
              <Ionicons name="send" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  backdropDismissArea: {
    flex: 1,
  },
  sheetContainer: {
    backgroundColor: '#18181b',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: '#27272a',
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
    overflow: 'hidden',
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#27272a',
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#52525B',
    alignSelf: 'center',
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: '#71717A',
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  listContent: {
    padding: 16,
    gap: 16,
  },
  commentItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#27272a',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#3f3f46',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  commentContent: {
    flex: 1,
  },
  commentUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  userName: {
    color: '#F4F4F5',
    fontSize: 13,
    fontWeight: '700',
  },
  timeAgo: {
    color: '#71717A',
    fontSize: 11,
  },
  commentText: {
    color: '#D4D4D8',
    fontSize: 13,
    lineHeight: 19,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 14,
  },
  emptyContainerCompact: {
    paddingVertical: 14,
  },
  emptyText: {
    color: '#E4E4E7',
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 10,
    textAlign: 'center',
  },
  emptySubtext: {
    color: '#71717A',
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#121214',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#27272a',
    gap: 10,
  },
  input: {
    flex: 1,
    backgroundColor: '#1c1c20',
    color: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 13,
    maxHeight: 80,
    borderWidth: 1,
    borderColor: '#27272a',
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E50914',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: '#3f3f46',
    opacity: 0.5,
  },
});
