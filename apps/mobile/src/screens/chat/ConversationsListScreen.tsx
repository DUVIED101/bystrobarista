import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { View, Text, FlatList, RefreshControl, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChatService } from '@bystrobarista/core/services/ChatService';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { useNotificationFeedStore } from '../../stores/notificationFeedStore';
import { ScreenHeaderWithActions } from '../../components/ScreenHeaderWithActions';
import { Avatar } from '../../components/Avatar';
import { Skeleton } from '../../components/Skeleton';
import { useMasterDetail } from '../../components/MasterDetailContext';
import { useBlockedUsersStore } from '@bystrobarista/core/stores/blockedUsersStore';
import { queryKeys } from '../../lib/queryClient';
import type { Conversation } from '@bystrobarista/core/types/chat';
import type { ApplicationStatus } from '@bystrobarista/core/types/application';
import type { ThemeColors } from '@bystrobarista/core/config/theme';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

const ARCHIVED_STATUSES: ReadonlyArray<ApplicationStatus> = [
  'rejected',
  'withdrawn',
  'completed',
  'expired',
];
const isArchived = (status?: ApplicationStatus): boolean =>
  !!status && ARCHIVED_STATUSES.includes(status);

const AVATAR_SIZE = 48;

const getStatusColor = (colors: ThemeColors, status?: string): string => {
  switch (status) {
    case 'accepted':
      return '#10B981';
    case 'rejected':
      return '#EF4444';
    case 'pending':
    case 'under_review':
      return '#F59E0B';
    case 'withdrawn':
    case 'expired':
      return '#6B7280';
    default:
      return colors.textSecondary;
  }
};

const ConversationItem = React.memo<{
  conversation: Conversation;
  onPress: (conversation: Conversation) => void;
  isBarista: boolean;
  currentUserId?: string;
  fallbackTitle: string;
  t: TFunction;
}>(({ conversation, onPress, isBarista, currentUserId, fallbackTitle, t }) => {
  const styles = useStyles();
  const colors = useThemeColors();
  const unreadCount = isBarista
    ? conversation.unreadCountBarista
    : conversation.unreadCountBusiness;

  const otherPartyName = isBarista ? conversation.businessName : conversation.baristaName;
  const otherPartyAvatarUrl = isBarista
    ? conversation.businessLogoUrl
    : conversation.baristaAvatarUrl;
  const title = conversation.jobTitle || otherPartyName || fallbackTitle;
  const showSubtitle = !!otherPartyName && title !== otherPartyName;

  const statusColor = getStatusColor(colors, conversation.applicationStatus);
  const handlePress = useCallback(() => onPress(conversation), [onPress, conversation]);

  const lastMessageSenderLabel = conversation.lastMessageText
    ? conversation.lastMessageSenderId === currentUserId
      ? t('conversations.youPrefix', { defaultValue: 'Вы' })
      : otherPartyName || ''
    : '';

  const a11yLabel = [
    title,
    otherPartyName && otherPartyName !== title ? otherPartyName : null,
    unreadCount > 0 ? t('conversations.unreadA11y', { count: unreadCount }) : null,
    conversation.lastMessageText,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <TouchableOpacity
      style={styles.conversationCard}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}>
      <View style={styles.conversationHeader}>
        <Avatar size={AVATAR_SIZE} uri={otherPartyAvatarUrl} name={otherPartyName} />
        <View style={styles.conversationInfo}>
          <Text style={styles.jobTitle} numberOfLines={1}>
            {title}
          </Text>
          {showSubtitle && (
            <Text style={styles.otherPartyName} numberOfLines={1}>
              {otherPartyName}
            </Text>
          )}
        </View>
        {unreadCount > 0 && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadText}>{unreadCount}</Text>
          </View>
        )}
      </View>

      {conversation.lastMessageText && (
        <Text style={styles.lastMessagePreview} numberOfLines={2}>
          {lastMessageSenderLabel ? `${lastMessageSenderLabel}: ` : ''}
          {conversation.lastMessageText}
        </Text>
      )}

      <View style={styles.conversationFooter}>
        {conversation.applicationStatus && (
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
        )}
        {conversation.lastMessageAt && (
          <Text style={styles.lastMessageTime}>
            {new Date(conversation.lastMessageAt).toLocaleDateString('ru-RU', {
              day: '2-digit',
              month: '2-digit',
              year: '2-digit',
            })}{' '}
            {new Date(conversation.lastMessageAt).toLocaleTimeString('ru-RU', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
});

export function ConversationsListScreen({ navigation }: any) {
  const user = useAuthStore(state => state.user);
  const unreadCount = useNotificationFeedStore(state => state.unreadCount);
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const masterDetail = useMasterDetail();
  const queryClient = useQueryClient();
  const blockedUsers = useBlockedUsersStore(s => s.blocked);
  const hydrateBlocked = useBlockedUsersStore(s => s.hydrate);
  useEffect(() => {
    void hydrateBlocked();
  }, [hydrateBlocked]);
  const [archiveTab, setArchiveTab] = useState<'active' | 'archive'>('active');

  const userId = user?.id;
  const accountType = user?.accountType;

  const conversationsQuery = useQuery({
    queryKey: queryKeys.conversations.forUser(userId ?? '', accountType ?? ''),
    queryFn: () =>
      ChatService.getConversations(userId as string, accountType as 'barista' | 'business'),
    enabled: Boolean(userId && accountType),
  });

  // Re-fetch whenever the tab regains focus so a new message landing while the
  // user is on another tab still bumps the conversation to the top.
  useFocusEffect(
    useCallback(() => {
      if (!userId || !accountType) return;
      void queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.forUser(userId, accountType),
      });
    }, [queryClient, userId, accountType])
  );

  const conversations = conversationsQuery.data ?? [];
  const isLoading = conversationsQuery.isPending && Boolean(userId && accountType);

  const handleRefresh = useCallback(async (): Promise<void> => {
    await conversationsQuery.refetch();
  }, [conversationsQuery]);

  const handleConversationPress = useCallback(
    (conversation: Conversation) => {
      if (masterDetail) {
        masterDetail.select(conversation.id);
        return;
      }
      navigation.navigate('Chat', {
        applicationId: conversation.applicationId,
        conversationId: conversation.id,
      });
    },
    [navigation, masterDetail]
  );

  const fallbackTitle = t('chat.fallbackTitle', { defaultValue: 'Chat' });

  const blockedIds = useMemo(() => new Set(blockedUsers.map(b => b.userId)), [blockedUsers]);
  const isBarista = user?.accountType === 'barista';
  const visibleConversations = useMemo(
    () =>
      conversations
        .filter(c => {
          const otherPartyId = isBarista ? c.businessId : c.baristaId;
          return !blockedIds.has(otherPartyId);
        })
        .filter(c =>
          archiveTab === 'archive'
            ? isArchived(c.applicationStatus)
            : !isArchived(c.applicationStatus)
        ),
    [conversations, archiveTab, blockedIds, isBarista]
  );

  const archiveCount = useMemo(
    () => conversations.filter(c => isArchived(c.applicationStatus)).length,
    [conversations]
  );
  const activeCount = conversations.length - archiveCount;

  const renderConversation = useCallback(
    ({ item }: { item: Conversation }) => (
      <ConversationItem
        conversation={item}
        onPress={handleConversationPress}
        isBarista={user?.accountType === 'barista'}
        currentUserId={user?.id}
        fallbackTitle={fallbackTitle}
        t={t}
      />
    ),
    [handleConversationPress, user?.accountType, user?.id, fallbackTitle, t]
  );

  const renderEmpty = () => {
    if (archiveTab === 'archive') {
      return (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>
            {t('conversations.emptyArchive', { defaultValue: 'В архиве пусто' })}
          </Text>
        </View>
      );
    }
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>
          {t('conversations.emptyTitle', { defaultValue: 'No conversations yet' })}
        </Text>
        <Text style={styles.emptySubtext}>
          {user?.accountType === 'barista'
            ? t('conversations.emptyBarista', {
                defaultValue: 'Apply to jobs to start conversations with businesses',
              })
            : t('conversations.emptyBusiness', {
                defaultValue: 'Conversations will appear here when baristas apply to your jobs',
              })}
        </Text>
      </View>
    );
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <View style={styles.skeletonList}>
          {Array.from({ length: 6 }).map((_, i) => (
            <View key={i} style={styles.skeletonRow}>
              <Skeleton width={AVATAR_SIZE} height={AVATAR_SIZE} borderRadius={AVATAR_SIZE / 2} />
              <View style={styles.skeletonRowText}>
                <Skeleton width="55%" height={15} />
                <Skeleton width="80%" height={13} style={styles.skeletonGap} />
              </View>
            </View>
          ))}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScreenHeaderWithActions
        title={t('chats.title')}
        actions={[
          {
            icon: 'bell-outline',
            badgeCount: unreadCount,
            onPress: () => navigation.navigate('NotificationFeed'),
            testID: 'bell',
            tutorialKey: 'header.bell',
          },
        ]}
      />

      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tab, archiveTab === 'active' && styles.tabActive]}
          onPress={() => setArchiveTab('active')}
          activeOpacity={0.7}>
          <Text style={[styles.tabText, archiveTab === 'active' && styles.tabTextActive]}>
            {t('conversations.tabActive', { count: activeCount, defaultValue: 'Активные' })}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, archiveTab === 'archive' && styles.tabActive]}
          onPress={() => setArchiveTab('archive')}
          activeOpacity={0.7}>
          <Text style={[styles.tabText, archiveTab === 'archive' && styles.tabTextActive]}>
            {t('conversations.tabArchive', { count: archiveCount, defaultValue: 'Архив' })}
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={visibleConversations}
        renderItem={renderConversation}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={renderEmpty}
        initialNumToRender={10}
        maxToRenderPerBatch={15}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews
        refreshControl={
          <RefreshControl
            refreshing={conversationsQuery.isFetching && !conversationsQuery.isPending}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  skeletonList: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 12,
  },
  skeletonRowText: {
    flex: 1,
  },
  skeletonGap: {
    marginTop: 6,
  },
  header: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
  },
  listContent: {
    padding: 16,
  },
  conversationCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 12,
  },
  conversationInfo: {
    flex: 1,
    marginRight: 12,
  },
  jobTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 4,
  },
  otherPartyName: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  lastMessagePreview: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  unreadBadge: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  unreadText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  conversationFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  lastMessageTime: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 8,
  },
  tab: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabText: {
    fontSize: 13,
    color: colors.text,
    fontWeight: '600',
  },
  tabTextActive: {
    color: colors.onPrimary,
  },
  emptyContainer: {
    alignItems: 'center',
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
}));
