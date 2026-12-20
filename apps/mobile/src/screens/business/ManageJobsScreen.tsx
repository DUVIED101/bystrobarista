import React, { useState, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  SafeAreaView,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  ActionSheetIOS,
  Alert,
  Platform,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { JobService } from '@bystrobarista/core/services/JobService';
import { BusinessService } from '@bystrobarista/core/services/BusinessService';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { JobCard } from '../../components/JobCard';
import { AddFab } from '../../components/AddFab';
import type { Job, JobStatus } from '@bystrobarista/core/types/job';
import { showErrorToast } from '../../stores/errorToastStore';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type BusinessStackParamList = {
  CreateJob: undefined;
  ManageJobs: undefined;
  JobDetails: { jobId: string };
};

type Props = {
  navigation: NativeStackNavigationProp<BusinessStackParamList, 'ManageJobs'>;
};

const STATUS_TABS: JobStatus[] = ['open', 'filled', 'cancelled', 'expired'];

const getTabLabelKey = (status: JobStatus): string => {
  switch (status) {
    case 'open':
      return 'jobStatus.open';
    case 'filled':
      return 'jobStatus.filled';
    case 'cancelled':
      return 'jobStatus.cancelled';
    case 'expired':
      return 'jobStatus.expired';
    case 'in_review':
      return 'jobStatus.inReview';
    default:
      return status;
  }
};

export const ManageJobsScreen: React.FC<Props> = ({ navigation }) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<JobStatus>('open');

  const loadJobs = useCallback(async () => {
    const userId = useAuthStore.getState().user?.id;
    if (!userId) return;

    try {
      const business = await BusinessService.getBusinessByOwnerId(userId);
      if (business) {
        const jobsData = await JobService.getJobsByBusinessId(business.id);
        setJobs(jobsData);
      }
    } catch (error) {
      console.error('Error loading jobs:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadJobs();
    }, [loadJobs])
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadJobs();
  };

  const handleJobPress = useCallback(
    (jobId: string) => {
      navigation.navigate('JobDetails', { jobId });
    },
    [navigation]
  );

  const transitionStatus = useCallback(
    async (
      job: Job,
      nextStatus: JobStatus,
      successKey: 'job.markFilled.success' | 'job.cancel.success' | 'job.reopen.success'
    ) => {
      const userId = useAuthStore.getState().user?.id;
      if (!userId) return;
      try {
        await JobService.updateJobStatus(job.id, nextStatus, userId);
        await loadJobs();
        Alert.alert(t('common.success'), t(successKey));
      } catch (err) {
        console.error('Error updating job status:', err);
        showErrorToast(t('job.errors.updateFailed'));
      }
    },
    [loadJobs, t]
  );

  const confirmTransition = useCallback(
    (
      job: Job,
      titleKey:
        | 'job.markFilled.confirmTitle'
        | 'job.cancel.confirmTitle'
        | 'job.reopen.confirmTitle',
      bodyKey: 'job.markFilled.confirmBody' | 'job.cancel.confirmBody' | 'job.reopen.confirmBody',
      nextStatus: JobStatus,
      successKey: 'job.markFilled.success' | 'job.cancel.success' | 'job.reopen.success',
      destructive = false
    ) => {
      Alert.alert(t(titleKey), t(bodyKey), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.confirm'),
          style: destructive ? 'destructive' : 'default',
          onPress: () => transitionStatus(job, nextStatus, successKey),
        },
      ]);
    },
    [t, transitionStatus]
  );

  const handleJobLongPress = useCallback(
    (job: Job) => {
      const actions: { label: string; run: () => void; destructive?: boolean }[] = [];
      if (job.status === 'open' || job.status === 'in_review') {
        actions.push({
          label: t('job.actions.markFilled'),
          run: () =>
            confirmTransition(
              job,
              'job.markFilled.confirmTitle',
              'job.markFilled.confirmBody',
              'filled',
              'job.markFilled.success'
            ),
        });
        actions.push({
          label: t('job.actions.cancel'),
          destructive: true,
          run: () =>
            confirmTransition(
              job,
              'job.cancel.confirmTitle',
              'job.cancel.confirmBody',
              'cancelled',
              'job.cancel.success',
              true
            ),
        });
      } else if (
        job.status === 'filled' ||
        job.status === 'cancelled' ||
        job.status === 'expired'
      ) {
        actions.push({
          label: t('job.actions.reopen'),
          run: () =>
            confirmTransition(
              job,
              'job.reopen.confirmTitle',
              'job.reopen.confirmBody',
              'open',
              'job.reopen.success'
            ),
        });
      }
      if (actions.length === 0) return;

      if (Platform.OS === 'ios') {
        const options = [...actions.map(a => a.label), t('common.cancel')];
        const cancelButtonIndex = options.length - 1;
        const destructiveButtonIndex = actions.findIndex(a => a.destructive);
        ActionSheetIOS.showActionSheetWithOptions(
          {
            options,
            cancelButtonIndex,
            destructiveButtonIndex:
              destructiveButtonIndex >= 0 ? destructiveButtonIndex : undefined,
          },
          buttonIndex => {
            if (buttonIndex === cancelButtonIndex) return;
            actions[buttonIndex]?.run();
          }
        );
      } else {
        Alert.alert(job.title, undefined, [
          ...actions.map(a => ({
            text: a.label,
            style: a.destructive ? ('destructive' as const) : ('default' as const),
            onPress: a.run,
          })),
          { text: t('common.cancel'), style: 'cancel' as const },
        ]);
      }
    },
    [confirmTransition, t]
  );

  const filteredJobs = jobs.filter(job => job.status === selectedStatus);

  const renderJob = useCallback(
    ({ item }: { item: Job }) => (
      <JobCard job={item} onPress={handleJobPress} onLongPress={handleJobLongPress} />
    ),
    [handleJobPress, handleJobLongPress]
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>
        {t('manageJobs.empty', { status: t(getTabLabelKey(selectedStatus)).toLowerCase() })}
      </Text>
      <Text style={styles.emptySubtext}>{t('manageJobs.emptyHint')}</Text>
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('manageJobs.title')}</Text>
      </View>

      <View style={styles.tabsContainer}>
        {STATUS_TABS.map(status => {
          const count = jobs.filter(job => job.status === status).length;
          return (
            <TouchableOpacity
              key={status}
              style={[styles.tab, selectedStatus === status && styles.tabActive]}
              onPress={() => setSelectedStatus(status)}>
              <Text style={[styles.tabText, selectedStatus === status && styles.tabTextActive]}>
                {t(getTabLabelKey(status))}
              </Text>
              <View
                style={[styles.countBadge, selectedStatus === status && styles.countBadgeActive]}>
                <Text
                  style={[styles.countText, selectedStatus === status && styles.countTextActive]}>
                  {count}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <FlatList
        data={filteredJobs}
        renderItem={renderJob}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={renderEmpty}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
      />

      <AddFab
        onPress={() => navigation.navigate('CreateJob')}
        accessibilityLabel={t('manageJobs.create')}
      />
    </SafeAreaView>
  );
};

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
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
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 6,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: colors.primary,
  },
  tabText: {
    fontSize: 14,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  tabTextActive: {
    color: colors.primary,
    fontWeight: '600',
  },
  countBadge: {
    backgroundColor: colors.backgroundSecondary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    minWidth: 24,
    alignItems: 'center',
  },
  countBadgeActive: {
    backgroundColor: colors.primary,
  },
  countText: {
    fontSize: 12,
    color: colors.text,
    fontWeight: '600',
  },
  countTextActive: {
    color: colors.onPrimary,
  },
  listContent: {
    padding: 16,
    paddingBottom: 96,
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
  },
}));
