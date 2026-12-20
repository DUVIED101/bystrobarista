import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BaristaStackParamList } from '../../navigation/BaristaStack';
import { JobService } from '@bystrobarista/core/services/JobService';
import { JobCard } from '../../components/JobCard';
import type { Job } from '@bystrobarista/core/types/job';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type Props = NativeStackScreenProps<BaristaStackParamList, 'BusinessJobs'>;

const JobCardItem = React.memo<{
  job: Job;
  onPressJobId: (jobId: string) => void;
}>(({ job, onPressJobId }) => <JobCard job={job} onPress={onPressJobId} />);

export const BusinessJobsScreen: React.FC<Props> = ({ navigation, route }) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const { businessOwnerId, businessName } = route.params;

  const [jobs, setJobs] = useState<Job[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    navigation.setOptions({
      title: businessName ?? t('businessJobs.fallbackTitle', { defaultValue: 'Вакансии' }),
    });
  }, [navigation, businessName, t]);

  const loadJobs = useCallback(async () => {
    try {
      const data = await JobService.getJobsByOwnerId(businessOwnerId);
      setJobs(data);
    } catch (error) {
      console.error('Error loading business jobs:', error);
      Alert.alert(
        t('businessJobs.loadFailedTitle', { defaultValue: 'Ошибка' }),
        t('businessJobs.loadFailedBody', {
          defaultValue: 'Не удалось загрузить вакансии этого бизнеса.',
        })
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [businessOwnerId, t]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await loadJobs();
  }, [loadJobs]);

  const handleJobPress = useCallback(
    (jobId: string) => {
      navigation.navigate('JobDetails', { jobId });
    },
    [navigation]
  );

  const renderJob = useCallback(
    ({ item }: { item: Job }) => <JobCardItem job={item} onPressJobId={handleJobPress} />,
    [handleJobPress]
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>
        {t('businessJobs.empty', { defaultValue: 'Нет открытых вакансий' })}
      </Text>
      <Text style={styles.emptySubtext}>
        {t('businessJobs.emptySubtitle', {
          defaultValue: 'У этого бизнеса сейчас нет открытых вакансий.',
        })}
      </Text>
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
      <FlatList
        data={jobs}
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
  listContent: {
    padding: 16,
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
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
}));
