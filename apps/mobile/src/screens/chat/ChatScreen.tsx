import React, { useState, useEffect, useCallback, useRef } from 'react';
import { FlatList as FlatListComponent, type FlatList } from 'react-native';
import {
  ActionSheetIOS,
  Alert,
  AppState,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  Linking,
  Platform,
} from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { useHeaderHeight } from '@react-navigation/elements';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useTranslation } from 'react-i18next';
import { ChatService } from '@bystrobarista/core/services/ChatService';
import {
  ScreenHeaderWithActions,
  type HeaderAction,
} from '../../components/ScreenHeaderWithActions';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { useChatUnreadStore } from '../../stores/chatUnreadStore';
import { useNotificationFeedStore } from '../../stores/notificationFeedStore';
import type { UserId } from '@bystrobarista/core/types/ids';
import type { Message, ConversationId, Conversation } from '@bystrobarista/core/types/chat';
import { formatDateHeader, isSameDay } from '../../utils/dateUtils';
import { clampToEffectiveLength } from '../../utils/textLength';
import { formatEmploymentDate } from '../../utils/employmentPresentation';
import { useReportSheet } from '../../hooks/useReportSheet';
import { handleApiError } from '../../utils/handleApiError';
import { useBlockedUsersStore } from '@bystrobarista/core/stores/blockedUsersStore';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

const MESSAGE_MAX_LENGTH = 500;

const URL_REGEX = /(https?:\/\/[^\s]+[^\s.,!?;:]|www\.[^\s]+[^\s.,!?;:])/gi;

const openUrl = async (raw: string): Promise<void> => {
  const url = raw.startsWith('www.') ? `https://${raw}` : raw;
  try {
    await Linking.openURL(url);
  } catch (error) {
    console.error('Error opening URL:', error);
  }
};

const renderMessageWithLinks = (text: string, linkTextStyle: object): React.ReactNode[] => {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  URL_REGEX.lastIndex = 0;
  while ((match = URL_REGEX.exec(text)) !== null) {
    const url = match[0];
    const start = match.index;
    if (start > lastIndex) {
      parts.push(text.slice(lastIndex, start));
    }
    parts.push(
      <Text
        key={`url-${start}`}
        style={linkTextStyle}
        onPress={() => openUrl(url)}
        suppressHighlighting>
        {url}
      </Text>
    );
    lastIndex = start + url.length;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts.length === 0 ? [text] : parts;
};

const DateHeader = React.memo<{ date: string }>(({ date }) => {
  const styles = useStyles();
  return (
    <View style={styles.dateHeaderContainer}>
      <View style={styles.dateHeaderLine} />
      <Text style={styles.dateHeaderText}>{date}</Text>
      <View style={styles.dateHeaderLine} />
    </View>
  );
});

const MessageBubble = React.memo<{
  message: Message;
  isOwnMessage: boolean;
  onLongPress?: () => void;
}>(({ message, isOwnMessage, onLongPress }) => {
  const styles = useStyles();
  const linkTextStyle = isOwnMessage ? styles.ownMessageLink : styles.otherMessageLink;
  return (
    <TouchableOpacity
      activeOpacity={1}
      onLongPress={onLongPress}
      delayLongPress={300}
      // Without an onPress the TouchableOpacity still triggers ripple; passing a
      // noop keeps Android happy. iOS ignores.
      onPress={() => {}}
      style={[
        styles.messageBubble,
        isOwnMessage ? styles.ownMessageBubble : styles.otherMessageBubble,
      ]}>
      <Text
        selectable
        style={[
          styles.messageText,
          isOwnMessage ? styles.ownMessageText : styles.otherMessageText,
        ]}>
        {renderMessageWithLinks(message.messageText, linkTextStyle)}
      </Text>
      <Text
        style={[
          styles.messageTime,
          isOwnMessage ? styles.ownMessageTime : styles.otherMessageTime,
        ]}>
        {new Date(message.createdAt).toLocaleTimeString('ru-RU', {
          hour: '2-digit',
          minute: '2-digit',
        })}
      </Text>
    </TouchableOpacity>
  );
});

export function ChatScreen({ navigation, route }: any) {
  const { applicationId, conversationId: initialConversationId } = route.params;
  const user = useAuthStore(state => state.user);
  const refreshChatUnread = useChatUnreadStore(s => s.refresh);
  const markConversationNotificationsRead = useNotificationFeedStore(s => s.markConversationAsRead);
  const headerHeight = useHeaderHeight();
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const locale = i18n.language === 'ru' ? 'ru-RU' : 'en-US';

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [messageText, setMessageText] = useState('');
  const [isSending, setIsSending] = useState(false);

  const flatListRef = useRef<FlatList<Message>>(null);
  const realtimeChannelRef = useRef<RealtimeChannel | null>(null);
  const textInputRef = useRef<TextInput>(null);
  const [reconnectVersion, setReconnectVersion] = useState(0);

  // Reconnect Realtime channel when app returns to foreground — iOS kills
  // WebSocket connections after ~5-10 seconds in background, leaving the
  // channel in a dead state. Incrementing reconnectVersion forces the
  // subscription useEffect below to tear down and recreate the channel.
  useEffect(() => {
    const sub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        setReconnectVersion(v => v + 1);
      }
    });
    return () => sub.remove();
  }, []);

  const loadConversationAndMessages = useCallback(async () => {
    if (!user?.id) {
      setIsLoading(false);
      return;
    }

    try {
      let conv: Conversation | null = null;

      if (initialConversationId && !applicationId) {
        conv = await ChatService.getConversationById(initialConversationId as ConversationId);
      } else {
        conv = await ChatService.getConversationByApplication(applicationId);

        if (!conv) {
          console.error('Conversation not found, creating one for application:', applicationId);
          conv = await ChatService.createConversation(applicationId);
        }
      }

      if (!conv) {
        return;
      }

      setConversation(conv);

      const msgs = await ChatService.getMessages(conv.id);
      setMessages(msgs.reverse());

      await ChatService.markAsRead(conv.id, user.id);
      markConversationNotificationsRead(user.id as UserId, conv.id).catch(error => {
        console.error('Error marking conversation notifications as read:', error);
      });
      if (user.accountType) {
        refreshChatUnread(user.id, user.accountType).catch(error => {
          console.error('Error refreshing chat unread count:', error);
        });
      }
    } catch (error) {
      console.error('Error loading conversation:', error);
    } finally {
      setIsLoading(false);
    }
  }, [
    applicationId,
    initialConversationId,
    user?.id,
    user?.accountType,
    refreshChatUnread,
    markConversationNotificationsRead,
  ]);

  useEffect(() => {
    loadConversationAndMessages();
  }, [loadConversationAndMessages]);

  useEffect(() => {
    // When the keyboard appears, the FlatList loses its bottom area to it;
    // jump back to the latest message so the most recent context stays visible.
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      flatListRef.current?.scrollToEnd({ animated: true });
    });
    return () => sub.remove();
  }, []);

  const blockUser = useBlockedUsersStore(s => s.block);

  useEffect(() => {
    const businessOwnerId = conversation?.businessId;
    const businessName = conversation?.businessName;
    const baristaId = conversation?.baristaId;
    let actions: HeaderAction[] | undefined;
    let onAvatarPress: (() => void) | undefined;
    const otherUserId = user?.accountType === 'barista' ? businessOwnerId : baristaId;
    const otherUserName =
      user?.accountType === 'barista' ? businessName : conversation?.baristaName;

    const promptBlock = () => {
      if (!otherUserId) return;
      const displayName = otherUserName || t('settings.blockedUsers.unknownUser');
      Alert.alert(t('chat.blockTitle'), t('chat.blockBody', { name: displayName }), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('chat.blockCta'),
          style: 'destructive',
          onPress: async () => {
            await blockUser(otherUserId, displayName);
            navigation.goBack();
          },
        },
      ]);
    };

    const blockAction: HeaderAction | null = otherUserId
      ? {
          icon: 'account-cancel-outline',
          accessibilityLabel: t('chat.blockCta'),
          onPress: promptBlock,
          testID: 'chat-block',
        }
      : null;

    if (user?.accountType === 'barista' && businessOwnerId) {
      onAvatarPress = () => navigation.navigate('BusinessPublicProfile', { businessOwnerId });
      actions = [
        {
          label: t('chat.headerJobsAction', { defaultValue: 'Вакансии' }),
          onPress: () => navigation.navigate('BusinessJobs', { businessOwnerId, businessName }),
        },
        ...(blockAction ? [blockAction] : []),
      ];
    } else if (user?.accountType === 'business' && baristaId) {
      onAvatarPress = () => navigation.navigate('ViewBaristaProfile', { baristaId });
      actions = blockAction ? [blockAction] : undefined;
    }
    const otherPartyName =
      user?.accountType === 'barista' ? businessName : conversation?.baristaName;
    const otherPartyAvatarUrl =
      user?.accountType === 'barista'
        ? conversation?.businessLogoUrl
        : conversation?.baristaAvatarUrl;
    const title =
      otherPartyName || conversation?.jobTitle || t('chat.fallbackTitle', { defaultValue: 'Chat' });
    navigation.setOptions({
      header: () => (
        <ScreenHeaderWithActions
          title={title}
          onBack={() => navigation.goBack()}
          actions={actions}
          avatarUri={otherPartyAvatarUrl}
          avatarName={otherPartyName}
          onAvatarPress={onAvatarPress}
        />
      ),
    });
  }, [
    navigation,
    user?.accountType,
    conversation?.businessId,
    conversation?.businessName,
    conversation?.businessLogoUrl,
    conversation?.baristaId,
    conversation?.baristaName,
    conversation?.baristaAvatarUrl,
    conversation?.jobTitle,
    blockUser,
    t,
  ]);

  const conversationId = conversation?.id;
  const userId = user?.id;

  useEffect(() => {
    if (!conversationId || !userId) return;

    if (realtimeChannelRef.current) {
      ChatService.unsubscribeFromMessages(realtimeChannelRef.current);
      realtimeChannelRef.current = null;
    }

    const channel = ChatService.subscribeToMessages(conversationId, newMessage => {
      setMessages(prevMessages => {
        if (prevMessages.some(m => m.id === newMessage.id)) return prevMessages;
        return [...prevMessages, newMessage];
      });

      if (newMessage.senderId !== userId) {
        ChatService.markAsRead(conversationId, userId)
          .then(() => {
            if (user?.accountType) {
              return refreshChatUnread(userId, user.accountType);
            }
          })
          .catch(error => {
            console.error('Error marking message as read:', error);
          });
        markConversationNotificationsRead(userId as UserId, conversationId).catch(error => {
          console.error('Error marking conversation notifications as read:', error);
        });
      }
    });

    realtimeChannelRef.current = channel;

    return () => {
      if (realtimeChannelRef.current) {
        ChatService.unsubscribeFromMessages(realtimeChannelRef.current);
        realtimeChannelRef.current = null;
      }
    };
  }, [
    conversationId,
    userId,
    user?.accountType,
    refreshChatUnread,
    markConversationNotificationsRead,
    reconnectVersion,
  ]);

  const handleSendMessage = useCallback(async () => {
    if (!messageText.trim() || !conversation || !user?.id || isSending) {
      return;
    }

    const textToSend = messageText.trim();
    setMessageText('');
    setIsSending(true);

    try {
      const sentMessage = await ChatService.sendMessage({
        conversationId: conversation.id,
        senderId: user.id,
        messageText: textToSend,
      });

      // Add the sent message to local state immediately.
      // FlatList onContentSizeChange below will scroll to end.
      setMessages(prevMessages => [...prevMessages, sentMessage]);
      // Keep keyboard open and focus on input so the user can keep typing.
      textInputRef.current?.focus();
    } catch (error) {
      console.error('Error sending message:', error);
      setMessageText(textToSend);
      void handleApiError(error);
    } finally {
      setIsSending(false);
    }
  }, [messageText, conversation, user?.id, isSending]);

  const { open: openReportSheet, sheet: reportSheet } = useReportSheet();

  const handleLongPressMessage = useCallback(
    (messageId: string) => {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: t('chat.report.actionSheetTitle'),
          options: [t('report.buttonLabel'), t('report.cancel')],
          destructiveButtonIndex: 0,
          cancelButtonIndex: 1,
        },
        index => {
          if (index === 0) openReportSheet({ type: 'message', id: messageId });
        }
      );
    },
    [t, openReportSheet]
  );

  const renderMessage = useCallback(
    ({ item, index }: { item: Message; index: number }) => {
      const isOwnMessage = item.senderId === user?.id;
      const currentMessageDate = new Date(item.createdAt);

      // Show date header if this is the first message or the date changed
      let showDateHeader = false;
      if (index === 0) {
        showDateHeader = true;
      } else {
        const prevMessageDate = new Date(messages[index - 1].createdAt);
        showDateHeader = !isSameDay(currentMessageDate, prevMessageDate);
      }

      return (
        <>
          {showDateHeader && <DateHeader date={formatDateHeader(currentMessageDate)} />}
          <MessageBubble
            message={item}
            isOwnMessage={isOwnMessage}
            onLongPress={isOwnMessage ? undefined : () => handleLongPressMessage(item.id)}
          />
        </>
      );
    },
    [user?.id, messages, handleLongPressMessage]
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>
        {t('chat.emptyTitle', { defaultValue: 'No messages yet' })}
      </Text>
      <Text style={styles.emptySubtext}>
        {t('chat.emptySubtitle', { defaultValue: 'Send a message to start the conversation' })}
      </Text>
    </View>
  );

  if (isLoading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </View>
    );
  }

  if (!conversation) {
    return (
      <View style={styles.container}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>
            {t('chat.loadFailed', { defaultValue: 'Conversation not found' })}
          </Text>
        </View>
      </View>
    );
  }

  const isChatClosed =
    conversation.applicationStatus === 'rejected' ||
    conversation.applicationStatus === 'withdrawn' ||
    conversation.applicationStatus === 'expired';
  const closedReason =
    conversation.applicationStatus === 'withdrawn'
      ? t('chat.closed.cancelled')
      : conversation.applicationStatus === 'expired'
        ? user?.accountType === 'business'
          ? t('chat.closed.expiredBusiness')
          : t('chat.closed.expired')
        : t('chat.closed.rejected');
  const employmentEnded =
    conversation.jobType === 'permanent' && conversation.employmentStatus === 'ended';

  // Server-side gate (migration 065): barista cannot send messages until the
  // business has spoken. Surface this in the UI instead of letting the send
  // fail silently. Also check the locally-loaded messages so the banner lifts
  // immediately when the business writes via realtime.
  const businessHasMessaged =
    Boolean(conversation.firstBusinessMessageAt) ||
    messages.some(m => m.senderId === conversation.businessId);
  const mustWaitForBusiness =
    user?.accountType === 'barista' &&
    !businessHasMessaged &&
    conversation.applicationStatus !== 'accepted';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}>
      <FlatListComponent
        ref={flatListRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={item => item.id}
        style={styles.messagesContainer}
        contentContainerStyle={styles.messagesList}
        ListEmptyComponent={renderEmpty}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
        onContentSizeChange={() => {
          if (messages.length > 0) {
            flatListRef.current?.scrollToEnd({ animated: false });
          }
        }}
      />

      {isChatClosed ? (
        <View style={styles.closedBanner}>
          <Text style={styles.closedBannerTitle}>{t('chat.closed.title')}</Text>
          <Text style={styles.closedBannerSubtitle}>{closedReason}</Text>
        </View>
      ) : mustWaitForBusiness ? (
        <View style={styles.closedBanner}>
          <Text style={styles.closedBannerTitle}>{t('chat.waitingForBusiness.title')}</Text>
          <Text style={styles.closedBannerSubtitle}>{t('chat.waitingForBusiness.subtitle')}</Text>
        </View>
      ) : (
        <>
          {employmentEnded && (
            <View style={[styles.closedBanner, styles.endedBanner]}>
              <Text style={[styles.closedBannerSubtitle, styles.endedBannerText]}>
                {t('chat.employmentEnded', {
                  date: formatEmploymentDate(conversation.employmentEndedAt, locale),
                })}
              </Text>
            </View>
          )}
          <View style={styles.inputContainer}>
            <TextInput
              ref={textInputRef}
              style={styles.textInput}
              value={messageText}
              onChangeText={text =>
                setMessageText(clampToEffectiveLength(text, MESSAGE_MAX_LENGTH))
              }
              placeholder={t('chat.inputPlaceholder', { defaultValue: 'Type a message...' })}
              placeholderTextColor={colors.textSecondary}
              multiline
              blurOnSubmit={false}
              autoCorrect={false}
              spellCheck={false}
              autoComplete="off"
              keyboardType="default"
            />
            <TouchableOpacity
              style={[
                styles.sendButton,
                (!messageText.trim() || isSending) && styles.sendButtonDisabled,
              ]}
              onPress={handleSendMessage}
              disabled={!messageText.trim() || isSending}>
              {isSending ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Text style={styles.sendButtonText}>
                  {t('chat.send', { defaultValue: 'Send' })}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </>
      )}
      {reportSheet}
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  errorText: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  header: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  messagesContainer: {
    flex: 1,
  },
  messagesList: {
    padding: 16,
    flexGrow: 1,
  },
  dateHeaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  dateHeaderLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dateHeaderText: {
    fontSize: 13,
    color: colors.textSecondary,
    marginHorizontal: 12,
    fontWeight: '500',
  },
  messageBubble: {
    maxWidth: '75%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    marginBottom: 8,
  },
  ownMessageBubble: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },
  otherMessageBubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.border,
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 20,
    marginBottom: 4,
  },
  messageTextWithAttachment: {
    marginTop: 8,
  },
  ownMessageText: {
    color: colors.onPrimary,
  },
  otherMessageText: {
    color: colors.text,
  },
  ownMessageLink: {
    color: colors.onPrimary,
    textDecorationLine: 'underline',
  },
  otherMessageLink: {
    color: colors.primary,
    textDecorationLine: 'underline',
  },
  messageTime: {
    fontSize: 11,
  },
  ownMessageTime: {
    color: colors.onPrimary,
    opacity: 0.8,
    textAlign: 'right',
  },
  otherMessageTime: {
    color: colors.textSecondary,
    textAlign: 'left',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  filePreviewContainer: {
    padding: 12,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  filePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 12,
  },
  filePreviewIcon: {
    marginRight: 12,
  },
  filePreviewName: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
  },
  fileRemoveButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.textSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    alignItems: 'flex-end',
  },
  attachButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    backgroundColor: colors.surface,
  },
  textInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
    maxHeight: 100,
    fontSize: 16,
    color: colors.text,
  },
  sendButton: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 60,
  },
  sendButtonDisabled: {
    backgroundColor: colors.textSecondary,
    opacity: 0.5,
  },
  sendButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  closedBanner: {
    backgroundColor: colors.errorSurface,
    borderTopWidth: 1,
    borderTopColor: colors.errorSurface,
    paddingVertical: 16,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  closedBannerTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.onErrorSurface,
    marginBottom: 4,
  },
  closedBannerSubtitle: {
    fontSize: 13,
    color: colors.onErrorSurface,
    textAlign: 'center',
  },
  endedBanner: {
    backgroundColor: colors.backgroundSecondary,
    borderTopColor: colors.border,
    paddingVertical: 10,
  },
  endedBannerText: {
    color: colors.textSecondary,
  },
}));
