import React, { useState, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, SafeAreaView, FlatList, RefreshControl, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ApplicationService } from '@bystrobarista/core/services/ApplicationService';
import { ChatService } from '@bystrobarista/core/services/ChatService';
import { EmploymentService } from '@bystrobarista/core/services/EmploymentService';
import { CurrentEmploymentCard } from '../../components/CurrentEmploymentCard';
import { Skeleton } from '../../components/Skeleton';
import { useMasterDetail } from '../../components/MasterDetailContext';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import type { Application, ApplicationStatus } from '@bystrobarista/core/types/application';
import type { ConversationId } from '@bystrobarista/core/types/chat';
import type { Employment } from '@bystrobarista/core/types/employment';
import type { UserId } from '@bystrobarista/core/types/ids';
import type { ThemeColors } from '@bystrobarista/core/config/theme';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type BaristaStackParamList = {
  JobFeed: undefined;
  JobDetails: { jobId: string; distance?: number };
  Apply: { jobId: string };
  Applications: undefined;
  ApplicationDetails: { application: Application } | { applicationId: string };
  Chat: { applicationId: string; conversationId?: ConversationId };
};

type Props = {
  navigation: NativeStackNavigationProp<BaristaStackParamList, 'Applications'>;
};

const getStatusColor = (status: ApplicationStatus, colors: ThemeColors): string => {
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

const getStatusText = (status: ApplicationStatus, t: TFunction): string => {
  switch (status) {
    case 'pending':
      return t('applications.status.pending', { defaultValue: 'На рассмотрении' });
    case 'under_review':
      return t('applications.status.underReview', { defaultValue: 'Рассматривается' });
    case 'accepted':
      return t('applications.status.accepted', { defaultValue: 'Принято' });
    case 'rejected':
      return t('applications.status.rejected', { defaultValue: 'Отклонено' });
    case 'withdrawn':
      return t('applications.status.withdrawn', { defaultValue: 'Отозвано' });
    case 'completed':
      return t('applications.status.completed', { defaultValue: 'Завершено' });
    case 'expired':
      return t('applications.status.expired', { defaultValue: 'Закрыт — нет ответа' });
    default:
      return status;
  }
};

const ApplicationItem = React.memo<{
  application: Application;
  onPress: (application: Application) => void;
  onChatPress: (applicationId: string) => void;
  unreadCount: number;
  canBaristaWrite: boolean;
}>(({ application, onPress, onChatPress, unreadCount, canBaristaWrite }) => {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const locale = i18n.language === 'ru' ? 'ru-RU' : 'en-US';
  const statusColor = getStatusColor(application.status, colors);
  const statusText = getStatusText(application.status, t);

  const handlePress = useCallback(() => onPress(application), [onPress, application]);
  const handleChatPress = useCallback(
    () => onChatPress(application.id),
    [onChatPress, application.id]
  );

  return (
    <TouchableOpacity style={styles.applicationCard} onPress={handlePress}>
      <View style={styles.applicationHeader}>
        <Text style={styles.jobTitle} numberOfLines={1}>
          {application.job?.title || t('applications.fallbackJob', { defaultValue: 'Вакансия' })}
        </Text>
        <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
          <Text style={styles.statusText}>{statusText}</Text>
        </View>
      </View>
      <Text style={styles.businessName}>
        {application.job?.businessName ||
          t('applications.fallbackBusiness', { defaultValue: 'Бизнес' })}
      </Text>
      {application.job?.branchName && (
        <Text style={styles.branchName}>{application.job.branchName}</Text>
      )}
      {application.job?.compensation && (
        <Text style={styles.compensation}>
          {application.job.compensation.amount.toLocaleString(locale)} ₽{' · '}
          {application.job.compensation.type === 'hourly'
            ? t('applications.perHour', { defaultValue: 'за час' })
            : application.job.compensation.type === 'daily'
              ? t('applications.perDay', { defaultValue: 'за день' })
              : t('applications.fixed', { defaultValue: 'фикс.' })}
        </Text>
      )}
      <Text style={styles.appliedDate}>
        {t('applications.appliedShort', {
          date: new Date(application.createdAt).toLocaleDateString(locale),
          defaultValue: 'Откликнулись: {{date}}',
        })}
      </Text>

      <TouchableOpacity
        style={[styles.chatButton, !canBaristaWrite && styles.chatButtonDisabled]}
        onPress={handleChatPress}
        disabled={!canBaristaWrite}>
        <Text style={[styles.chatButtonText, !canBaristaWrite && styles.chatButtonTextDisabled]}>
          {t('applications.messageBusiness', { defaultValue: 'Написать бизнесу' })}
        </Text>
        {unreadCount > 0 && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
          </View>
        )}
      </TouchableOpacity>
      {!canBaristaWrite && (
        <Text style={styles.waitForBusinessHint}>
          {t('applications.waitForBusinessFirst', {
            defaultValue: 'Дождитесь, пока бизнес напишет первым',
          })}
        </Text>
      )}
    </TouchableOpacity>
  );
});

export const ApplicationsScreen: React.FC<Props> = ({ navigation }) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const user = useAuthStore(state => state.user);
  const masterDetail = useMasterDetail();

  const [applications, setApplications] = useState<Application[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [businessHasSpoken, setBusinessHasSpoken] = useState<Set<string>>(new Set());
  const [activeEmployment, setActiveEmployment] = useState<Employment | null>(null);

  const loadApplications = useCallback(async () => {
    if (!user?.id) {
      setIsLoading(false);
      return;
    }

    try {
      const data = await ApplicationService.getApplicationsByBarista(user.id);
      setApplications(data);

      const ids = data.map(a => a.id);
      const [countsResult, spokenResult, employmentResult] = await Promise.allSettled([
        ChatService.getUnreadCountsByApplicationIds(ids, 'barista'),
        ChatService.getBusinessHasSpokenByApplicationIds(ids),
        EmploymentService.getActiveForBarista(user.id as UserId),
      ]);
      if (employmentResult.status === 'fulfilled') {
        setActiveEmployment(employmentResult.value);
      } else {
        console.error('Error fetching active employment:', employmentResult.reason);
      }
      if (countsResult.status === 'fulfilled') {
        setUnreadCounts(countsResult.value);
      } else {
        console.error('Error fetching unread counts:', countsResult.reason);
        setUnreadCounts({});
      }
      if (spokenResult.status === 'fulfilled') {
        setBusinessHasSpoken(spokenResult.value);
      } else {
        console.error('Error fetching chat-gate state:', spokenResult.reason);
        setBusinessHasSpoken(new Set());
      }
    } catch (error) {
      console.error('Error loading applications:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      loadApplications();
    }, [loadApplications])
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadApplications();
  };

  const handleApplicationPress = useCallback(
    (application: Application) => {
      if (masterDetail) {
        masterDetail.select(application.id);
        return;
      }
      navigation.navigate('ApplicationDetails', { application });
    },
    [navigation, masterDetail]
  );

  const handleChatPress = useCallback(
    (applicationId: string) => {
      navigation.getParent()?.navigate('Chats', {
        screen: 'Chat',
        initial: false,
        params: { applicationId },
      });
    },
    [navigation]
  );

  const handleOpenEmployment = useCallback(
    (employment: Employment) => {
      if (masterDetail) {
        masterDetail.select(employment.applicationId);
        return;
      }
      const application = applications.find(a => a.id === employment.applicationId);
      navigation.navigate(
        'ApplicationDetails',
        application ? { application } : { applicationId: employment.applicationId }
      );
    },
    [navigation, masterDetail, applications]
  );

  const renderApplication = useCallback(
    ({ item }: { item: Application }) => {
      const canBaristaWrite =
        item.createdViaOffer || item.status === 'accepted' || businessHasSpoken.has(item.id);
      return (
        <ApplicationItem
          application={item}
          onPress={handleApplicationPress}
          onChatPress={handleChatPress}
          unreadCount={unreadCounts[item.id] || 0}
          canBaristaWrite={canBaristaWrite}
        />
      );
    },
    [handleApplicationPress, handleChatPress, unreadCounts, businessHasSpoken]
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>
        {t('applications.empty', { defaultValue: 'Пока нет откликов' })}
      </Text>
      <Text style={styles.emptySubtext}>
        {t('applications.emptyHint', {
          defaultValue: 'Откликнитесь на вакансии — они появятся здесь',
        })}
      </Text>
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.skeletonList}>
          {Array.from({ length: 4 }).map((_, i) => (
            <View key={i} style={styles.skeletonRow}>
              <Skeleton width="65%" height={16} />
              <Skeleton width="45%" height={13} style={styles.skeletonGap} />
              <Skeleton width="30%" height={13} style={styles.skeletonGap} />
            </View>
          ))}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('applications.title', { defaultValue: 'Мои отклики' })}</Text>
      </View>

      <FlatList
        data={applications}
        renderItem={renderApplication}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          activeEmployment ? (
            <CurrentEmploymentCard
              employment={activeEmployment}
              onOpen={handleOpenEmployment}
              onChat={handleChatPress}
            />
          ) : null
        }
        ListEmptyComponent={renderEmpty}
        initialNumToRender={8}
        maxToRenderPerBatch={15}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
      />
    </SafeAreaView>
  );
};

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  skeletonList: {
    padding: 16,
  },
  skeletonRow: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 12,
  },
  skeletonGap: {
    marginTop: 8,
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
  applicationCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  applicationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
    gap: 12,
  },
  jobTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.onAccent,
  },
  businessName: {
    fontSize: 16,
    color: colors.text,
    marginBottom: 4,
  },
  branchName: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  compensation: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '600',
    marginBottom: 8,
  },
  appliedDate: {
    fontSize: 12,
    color: colors.textSecondary,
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
  chatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  chatButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
  },
  chatButtonDisabled: {
    borderColor: colors.border,
    backgroundColor: colors.backgroundSecondary,
  },
  chatButtonTextDisabled: {
    color: colors.textSecondary,
  },
  waitForBusinessHint: {
    marginTop: 6,
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  unreadBadge: {
    position: 'absolute',
    right: 12,
    backgroundColor: '#EF4444',
    borderRadius: 12,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  unreadBadgeText: {
    color: colors.onAccent,
    fontSize: 12,
    fontWeight: '600',
  },
}));
