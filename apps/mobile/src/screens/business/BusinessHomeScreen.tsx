import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  FlatList,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Switch,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import type { BusinessStackParamList } from '../../navigation/BusinessStack';
import { EmploymentCard } from '../../components/EmploymentCard';
import { JobCard } from '../../components/JobCard';
import { ReviewModal } from '../../components/ReviewModal';
import { ScreenHeaderWithActions } from '../../components/ScreenHeaderWithActions';
import { ShiftCard } from '../../components/ShiftCard';
import { ShiftFilterSheet, type ShiftFilters } from '../../components/ShiftFilterSheet';
import { Skeleton } from '../../components/Skeleton';
import { AddFab } from '../../components/AddFab';
import { useEmploymentActions } from '../../hooks/useEmploymentActions';
import { JobService } from '@bystrobarista/core/services/JobService';
import { ApplicationService } from '@bystrobarista/core/services/ApplicationService';
import { BusinessService } from '@bystrobarista/core/services/BusinessService';
import { EmploymentService } from '@bystrobarista/core/services/EmploymentService';
import { ReviewService } from '@bystrobarista/core/services/ReviewService';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { useNotificationFeedStore } from '../../stores/notificationFeedStore';
import { showErrorToast } from '../../stores/errorToastStore';
import { RADII } from '@bystrobarista/core/config/constants';
import { ResponsiveContainer } from '../../components/ResponsiveContainer';
import { classifyShiftLifecycle } from '@bystrobarista/core/utils/shiftLifecycle';
import type { Job, JobStatus } from '@bystrobarista/core/types';
import type { Application, ShiftLifecycleStatus } from '@bystrobarista/core/types/application';
import type { Employment } from '@bystrobarista/core/types/employment';
import type { ApplicationId, UserId } from '@bystrobarista/core/types/ids';
import { TutorialAnchor } from '../../components/tutorial/TutorialAnchor';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

const SHOW_ARCHIVED_KEY = 'business.showArchivedJobs';
const ARCHIVED_STATUSES: JobStatus[] = ['filled', 'expired', 'cancelled'];

type BusinessHomeScreenProps = NativeStackScreenProps<BusinessStackParamList, 'BusinessHome'>;

type TabType = 'jobs' | 'shifts' | 'staff';

type StaffFilter = 'active' | 'ended';

type LifecycleTabValue = ShiftLifecycleStatus | 'all';

type ShiftEntry = {
  job: Job;
  applications: Application[];
  lifecycle: ShiftLifecycleStatus;
};

const LIFECYCLE_TAB_VALUES: LifecycleTabValue[] = [
  'all',
  'open',
  'under_review',
  'accepted',
  'in_progress',
  'completed',
];

export const BusinessHomeScreen: React.FC<BusinessHomeScreenProps> = ({ navigation, route }) => {
  const [activeTab, setActiveTab] = useState<TabType>('jobs');
  const user = useAuthStore(s => s.user);
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const unreadCount = useNotificationFeedStore(state => state.unreadCount);

  // Resolve the businessId on every focus so the screen reflects newly created
  // profiles without an app restart. Param value (if any) seeds the initial render.
  const [businessId, setBusinessId] = useState<string | undefined>(route.params?.businessId);
  const [isResolvingBusiness, setIsResolvingBusiness] = useState(!route.params?.businessId);

  const handleGoToProfile = useCallback(() => {
    const parent = navigation.getParent();
    parent?.navigate('Profile' as never);
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const resolve = async () => {
        if (!user?.id) {
          setIsResolvingBusiness(false);
          return;
        }
        try {
          const business = await BusinessService.getBusinessByOwnerId(user.id);
          if (!cancelled) setBusinessId(business?.id);
        } catch (error) {
          console.error('Error resolving business in home screen:', error);
        } finally {
          if (!cancelled) setIsResolvingBusiness(false);
        }
      };
      resolve();
      return () => {
        cancelled = true;
      };
    }, [user?.id])
  );

  const [jobs, setJobs] = useState<Job[]>([]);
  const [isLoadingJobs, setIsLoadingJobs] = useState(false);
  const [isRefreshingJobs, setIsRefreshingJobs] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<JobStatus>('open');
  const [showArchived, setShowArchived] = useState(false);
  const pillOffsetsRef = useRef<Record<string, number>>({});
  const [snapOffsets, setSnapOffsets] = useState<number[]>([]);

  // Shifts tab state
  const [shiftApplications, setShiftApplications] = useState<Application[]>([]);
  const [isLoadingShifts, setIsLoadingShifts] = useState(false);
  const [isRefreshingShifts, setIsRefreshingShifts] = useState(false);
  const [selectedLifecycle, setSelectedLifecycle] = useState<LifecycleTabValue>('all');
  const [shiftFilters, setShiftFilters] = useState<ShiftFilters>({ includeArchive: false });
  const [filterSheetVisible, setFilterSheetVisible] = useState(false);

  // Staff tab state (permanent hires)
  const [employments, setEmployments] = useState<Employment[]>([]);
  const [isLoadingStaff, setIsLoadingStaff] = useState(false);
  const [isRefreshingStaff, setIsRefreshingStaff] = useState(false);
  const [staffFilter, setStaffFilter] = useState<StaffFilter>('active');
  const [reviewTarget, setReviewTarget] = useState<{
    applicationId: ApplicationId;
    rateeId: UserId;
  } | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(SHOW_ARCHIVED_KEY)
      .then(value => {
        if (value === 'true') setShowArchived(true);
      })
      .catch(err => console.error('Error loading showArchived pref:', err));
  }, []);

  const toggleShowArchived = async () => {
    const next = !showArchived;
    setShowArchived(next);
    pillOffsetsRef.current = {};
    setSnapOffsets([]);
    if (next === false && ARCHIVED_STATUSES.includes(selectedStatus)) {
      setSelectedStatus('open');
    }
    try {
      await AsyncStorage.setItem(SHOW_ARCHIVED_KEY, next ? 'true' : 'false');
    } catch (err) {
      console.error('Error persisting showArchived pref:', err);
    }
  };

  useEffect(() => {
    navigation.setOptions({
      header: () => (
        <ScreenHeaderWithActions
          title={t('business.home.title')}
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
      ),
    });
  }, [navigation, unreadCount, t]);

  const loadJobs = useCallback(async () => {
    if (!user?.id || !businessId) return;
    setIsLoadingJobs(true);
    try {
      const fetchedJobs = await JobService.getJobsByBusinessId(businessId);
      setJobs(fetchedJobs);
    } catch (error) {
      console.error('Error loading jobs:', error);
    } finally {
      setIsLoadingJobs(false);
    }
  }, [businessId, user?.id]);

  const loadShifts = useCallback(async () => {
    if (!businessId) return;
    setIsLoadingShifts(true);
    try {
      const [fetchedApps, fetchedJobs] = await Promise.all([
        ApplicationService.getApplicationsByBusiness(businessId),
        JobService.getJobsByBusinessId(businessId),
      ]);
      setShiftApplications(fetchedApps);
      setJobs(fetchedJobs);
    } catch (error) {
      console.error('Error loading shifts:', error);
    } finally {
      setIsLoadingShifts(false);
    }
  }, [businessId]);

  const loadStaff = useCallback(async () => {
    if (!user?.id) return;
    setIsLoadingStaff(true);
    try {
      const fetched = await EmploymentService.getForBusinessOwner(user.id as UserId);
      setEmployments(fetched);
    } catch (error) {
      console.error('Error loading staff:', error);
      showErrorToast(t('employment.staff.loadFailed'));
    } finally {
      setIsLoadingStaff(false);
    }
  }, [user?.id, t]);

  // Combined focus + tab-switch loader. useFocusEffect re-fires on focus AND
  // whenever its callback identity changes, so depending on `activeTab` lets
  // us drop a parallel useEffect (which was double-firing on mount-and-focus
  // and ~doubling egress on this screen).
  useFocusEffect(
    useCallback(() => {
      if (activeTab === 'jobs') {
        loadJobs();
      } else if (activeTab === 'shifts') {
        loadShifts();
      } else {
        loadStaff();
      }
    }, [activeTab, loadJobs, loadShifts, loadStaff])
  );

  const handleRefreshJobs = async () => {
    setIsRefreshingJobs(true);
    await loadJobs();
    setIsRefreshingJobs(false);
  };

  const handleRefreshShifts = async () => {
    setIsRefreshingShifts(true);
    await loadShifts();
    setIsRefreshingShifts(false);
  };

  const handleRefreshStaff = async () => {
    setIsRefreshingStaff(true);
    await loadStaff();
    setIsRefreshingStaff(false);
  };

  const openReviewIfMissing = useCallback(async (employment: Employment) => {
    const existing = await ReviewService.getReviewByApplication(
      employment.applicationId,
      'business'
    );
    if (!existing) {
      setReviewTarget({ applicationId: employment.applicationId, rateeId: employment.baristaId });
    }
  }, []);

  const employmentActions = useEmploymentActions({
    side: 'business',
    userId: user?.id as UserId | undefined,
    onChanged: loadStaff,
    onEnded: openReviewIfMissing,
  });

  const handleStaffChat = useCallback(
    (applicationId: ApplicationId) => {
      navigation.getParent()?.navigate('Chats', { screen: 'Chat', params: { applicationId } });
    },
    [navigation]
  );

  const handleStaffOpenApplicants = useCallback(
    (jobId: string) => {
      navigation.navigate('Applicants', { jobId });
    },
    [navigation]
  );

  const filteredEmployments = useMemo(
    () =>
      employments.filter(e =>
        staffFilter === 'ended' ? e.status === 'ended' : e.status !== 'ended'
      ),
    [employments, staffFilter]
  );

  const staffCounts = useMemo(() => {
    let active = 0;
    let ended = 0;
    for (const e of employments) {
      if (e.status === 'ended') ended += 1;
      else active += 1;
    }
    return { active, ended };
  }, [employments]);

  const renderEmployment = useCallback(
    ({ item }: { item: Employment }) => (
      <EmploymentCard
        employment={item}
        isProcessing={employmentActions.processingIds.has(item.applicationId)}
        onChat={handleStaffChat}
        onOpenApplicants={handleStaffOpenApplicants}
        onConfirmStart={employmentActions.confirmStart}
        onRequestEnd={employmentActions.requestEnd}
        onConfirmEnd={employmentActions.confirmEnd}
        onCancelEndRequest={employmentActions.cancelEndRequest}
        onReopenJob={employmentActions.reopenJob}
      />
    ),
    [
      employmentActions.processingIds,
      employmentActions.confirmStart,
      employmentActions.requestEnd,
      employmentActions.confirmEnd,
      employmentActions.cancelEndRequest,
      employmentActions.reopenJob,
      handleStaffChat,
      handleStaffOpenApplicants,
    ]
  );

  const handleJobPress = useCallback(
    (jobId: string) => {
      navigation.navigate('JobDetails', { jobId });
    },
    [navigation]
  );

  const handleCreateJob = () => {
    navigation.navigate('CreateJob');
  };

  const handleShiftCardPressApplicants = useCallback(
    (jobId: string) => {
      navigation.navigate('Applicants', { jobId });
    },
    [navigation]
  );

  const handleShiftCardPressChat = useCallback(
    (application: Application) => {
      navigation
        .getParent()
        ?.navigate('Chats', { screen: 'Chat', params: { applicationId: application.id } });
    },
    [navigation]
  );

  const renderJob = useCallback(
    ({ item, index }: { item: Job; index: number }) =>
      index === 0 ? (
        <TutorialAnchor tutorialKey="business.firstJob">
          <JobCard job={item} onPress={handleJobPress} />
        </TutorialAnchor>
      ) : (
        <JobCard job={item} onPress={handleJobPress} />
      ),
    [handleJobPress]
  );

  const renderShift = useCallback(
    ({ item }: { item: ShiftEntry }) => (
      <ShiftCard
        job={item.job}
        applications={item.applications}
        lifecycle={item.lifecycle}
        onPressApplicants={handleShiftCardPressApplicants}
        onPressAcceptedChat={handleShiftCardPressChat}
      />
    ),
    [handleShiftCardPressApplicants, handleShiftCardPressChat]
  );

  const filteredJobs = useMemo(
    () => jobs.filter(job => job.status === selectedStatus),
    [jobs, selectedStatus]
  );

  const statusCounts = useMemo(() => {
    const counts: Record<JobStatus, number> = {
      open: 0,
      in_review: 0,
      filled: 0,
      expired: 0,
      cancelled: 0,
    };
    for (const job of jobs) counts[job.status] = (counts[job.status] ?? 0) + 1;
    return counts;
  }, [jobs]);

  const shiftEntries = useMemo<ShiftEntry[]>(() => {
    const appsByJobId = new Map<string, Application[]>();
    for (const app of shiftApplications) {
      const list = appsByJobId.get(app.jobId) ?? [];
      list.push(app);
      appsByJobId.set(app.jobId, list);
    }
    return jobs.map(job => {
      const apps = appsByJobId.get(job.id) ?? [];
      return { job, applications: apps, lifecycle: classifyShiftLifecycle(job, apps) };
    });
  }, [jobs, shiftApplications]);

  const lifecycleCounts = useMemo(() => {
    const counts: Record<LifecycleTabValue, number> = {
      all: 0,
      open: 0,
      under_review: 0,
      accepted: 0,
      in_progress: 0,
      completed: 0,
    };
    for (const entry of shiftEntries) {
      counts.all += 1;
      counts[entry.lifecycle] += 1;
    }
    return counts;
  }, [shiftEntries]);

  const filteredShiftEntries = useMemo(() => {
    return shiftEntries.filter(entry => {
      if (selectedLifecycle !== 'all' && entry.lifecycle !== selectedLifecycle) return false;
      // Archive toggle only hides completed when viewing "all" — picking the
      // Completed pill explicitly should always show completed shifts.
      if (
        selectedLifecycle === 'all' &&
        !shiftFilters.includeArchive &&
        entry.lifecycle === 'completed'
      ) {
        return false;
      }
      if (shiftFilters.jobType && entry.job.jobType !== shiftFilters.jobType) return false;
      if (shiftFilters.metroStations && shiftFilters.metroStations.length > 0) {
        const station = entry.job.metroStation ?? entry.job.location.metroStation;
        if (!station || !shiftFilters.metroStations.includes(station)) return false;
      }
      if (shiftFilters.equipment && shiftFilters.equipment.length > 0) {
        const overlap = shiftFilters.equipment.some(eq =>
          entry.job.requiredEquipmentExperience.includes(eq)
        );
        if (!overlap) return false;
      }
      return true;
    });
  }, [shiftEntries, selectedLifecycle, shiftFilters]);

  const ALL_STATUS_TABS: Array<{ label: string; value: JobStatus }> = [
    { label: t('business.jobs.status.open'), value: 'open' },
    { label: t('business.jobs.status.in_review'), value: 'in_review' },
    { label: t('business.jobs.status.filled'), value: 'filled' },
    { label: t('business.jobs.status.expired'), value: 'expired' },
    { label: t('business.jobs.status.cancelled'), value: 'cancelled' },
  ];
  const visibleStatusTabs = showArchived
    ? ALL_STATUS_TABS
    : ALL_STATUS_TABS.filter(tab => !ARCHIVED_STATUSES.includes(tab.value));

  const renderJobsTab = () => (
    <View style={styles.tabContent}>
      <View style={styles.archiveToggleRow}>
        <Text style={styles.archiveToggleText}>{t('business.jobs.showArchived')}</Text>
        <Switch
          value={showArchived}
          onValueChange={toggleShowArchived}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor="#fff"
        />
      </View>
      <View style={styles.statusTabsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToOffsets={snapOffsets}
          snapToAlignment="start"
          style={styles.statusTabs}
          contentContainerStyle={styles.statusTabsContent}>
          {visibleStatusTabs.map(item => (
            <TouchableOpacity
              key={item.value}
              style={[styles.statusTab, selectedStatus === item.value && styles.statusTabActive]}
              onPress={() => setSelectedStatus(item.value)}
              onLayout={e => {
                pillOffsetsRef.current[item.value] = e.nativeEvent.layout.x;
                const ordered = visibleStatusTabs
                  .map(s => pillOffsetsRef.current[s.value])
                  .filter((x): x is number => typeof x === 'number');
                if (ordered.length === visibleStatusTabs.length) {
                  setSnapOffsets(prev => {
                    if (prev.length === ordered.length && prev.every((v, i) => v === ordered[i])) {
                      return prev;
                    }
                    return ordered;
                  });
                }
              }}>
              <Text
                style={[
                  styles.statusTabText,
                  selectedStatus === item.value && styles.statusTabTextActive,
                ]}>
                {item.label}
              </Text>
              <View style={styles.countBadge}>
                <Text style={styles.countText}>{statusCounts[item.value]}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <View style={styles.statusTabsFade} pointerEvents="none">
          {[0, 0.15, 0.35, 0.6, 0.85, 1].map((opacity, i) => (
            <View
              key={i}
              style={[styles.statusTabsFadeStrip, { backgroundColor: colors.background, opacity }]}
            />
          ))}
        </View>
      </View>

      {isLoadingJobs ? (
        <View style={styles.skeletonList}>
          {Array.from({ length: 4 }).map((_, i) => (
            <View key={i} style={styles.skeletonCard}>
              <Skeleton width="70%" height={18} />
              <Skeleton width="50%" height={14} style={styles.skeletonGap} />
              <Skeleton width="35%" height={14} style={styles.skeletonGap} />
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          data={filteredJobs}
          keyExtractor={item => item.id}
          renderItem={renderJob}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefreshingJobs} onRefresh={handleRefreshJobs} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>
                {t('business.home.emptyJobs', {
                  status: t(`business.jobs.status.${selectedStatus}`).toLowerCase(),
                })}
              </Text>
            </View>
          }
        />
      )}

      <AddFab
        onPress={handleCreateJob}
        accessibilityLabel={t('manageJobs.create')}
        tutorialKey="business.addJob"
      />
    </View>
  );

  const activeFilterCount =
    (shiftFilters.jobType ? 1 : 0) +
    (shiftFilters.metroStations && shiftFilters.metroStations.length > 0 ? 1 : 0) +
    (shiftFilters.equipment && shiftFilters.equipment.length > 0 ? 1 : 0) +
    (shiftFilters.includeArchive ? 1 : 0);

  const renderShiftsTab = () => (
    <View style={styles.tabContent}>
      <View style={styles.shiftToolbar}>
        <TouchableOpacity
          style={styles.filterButton}
          onPress={() => setFilterSheetVisible(true)}
          accessibilityRole="button">
          <MaterialCommunityIcons name="filter-variant" size={18} color={colors.text} />
          <Text style={styles.filterButtonText}>{t('shifts.filter.title')}</Text>
          {activeFilterCount > 0 ? (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </View>

      <View style={styles.statusTabsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.statusTabs}
          contentContainerStyle={styles.statusTabsContent}>
          {LIFECYCLE_TAB_VALUES.map(value => (
            <TouchableOpacity
              key={value}
              style={[styles.statusTab, selectedLifecycle === value && styles.statusTabActive]}
              onPress={() => setSelectedLifecycle(value)}>
              <Text
                style={[
                  styles.statusTabText,
                  selectedLifecycle === value && styles.statusTabTextActive,
                ]}>
                {value === 'all' ? t('shifts.lifecycle.all') : t(`shifts.status.${value}`)}
              </Text>
              <View style={styles.countBadge}>
                <Text style={styles.countText}>{lifecycleCounts[value]}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <View style={styles.statusTabsFade} pointerEvents="none">
          {[0, 0.15, 0.35, 0.6, 0.85, 1].map((opacity, i) => (
            <View
              key={i}
              style={[styles.statusTabsFadeStrip, { backgroundColor: colors.background, opacity }]}
            />
          ))}
        </View>
      </View>

      {isLoadingShifts ? (
        <View style={styles.skeletonList}>
          {Array.from({ length: 4 }).map((_, i) => (
            <View key={i} style={styles.skeletonCard}>
              <Skeleton width="65%" height={17} />
              <Skeleton width="45%" height={14} style={styles.skeletonGap} />
              <Skeleton width="55%" height={14} style={styles.skeletonGap} />
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          data={filteredShiftEntries}
          keyExtractor={item => item.job.id}
          renderItem={renderShift}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefreshingShifts} onRefresh={handleRefreshShifts} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>{t('shifts.empty')}</Text>
            </View>
          }
        />
      )}

      <ShiftFilterSheet
        visible={filterSheetVisible}
        initialFilters={shiftFilters}
        onApply={setShiftFilters}
        onClose={() => setFilterSheetVisible(false)}
      />
    </View>
  );

  const STAFF_FILTERS: Array<{ value: StaffFilter; label: string; count: number }> = [
    { value: 'active', label: t('employment.staff.filterActive'), count: staffCounts.active },
    { value: 'ended', label: t('employment.staff.filterEnded'), count: staffCounts.ended },
  ];

  const renderStaffTab = () => (
    <View style={styles.tabContent}>
      <View style={styles.statusTabsWrap}>
        <View style={[styles.statusTabsContent, styles.staffFilterRow]}>
          {STAFF_FILTERS.map(item => (
            <TouchableOpacity
              key={item.value}
              style={[styles.statusTab, staffFilter === item.value && styles.statusTabActive]}
              onPress={() => setStaffFilter(item.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: staffFilter === item.value }}>
              <Text
                style={[
                  styles.statusTabText,
                  staffFilter === item.value && styles.statusTabTextActive,
                ]}>
                {item.label}
              </Text>
              <View style={styles.countBadge}>
                <Text style={styles.countText}>{item.count}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {isLoadingStaff ? (
        <View style={styles.skeletonList}>
          {Array.from({ length: 3 }).map((_, i) => (
            <View key={i} style={styles.skeletonCard}>
              <Skeleton width="55%" height={17} />
              <Skeleton width="70%" height={14} style={styles.skeletonGap} />
              <Skeleton width="40%" height={14} style={styles.skeletonGap} />
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          data={filteredEmployments}
          keyExtractor={item => item.id}
          renderItem={renderEmployment}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefreshingStaff} onRefresh={handleRefreshStaff} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>
                {t(
                  staffFilter === 'ended'
                    ? 'employment.staff.emptyEnded'
                    : 'employment.staff.emptyActive'
                )}
              </Text>
            </View>
          }
        />
      )}

      {employmentActions.endModal}

      {reviewTarget && (
        <ReviewModal
          visible
          applicationId={reviewTarget.applicationId}
          raterRole="business"
          rateeId={reviewTarget.rateeId}
          onSubmitted={() => setReviewTarget(null)}
          onSkip={() => setReviewTarget(null)}
        />
      )}
    </View>
  );

  if (isResolvingBusiness) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.gateContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!businessId) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.gateContainer}>
          <MaterialCommunityIcons
            name="storefront-outline"
            size={56}
            color={colors.textSecondary}
          />
          <Text style={styles.gateTitle}>{t('businessGate.title')}</Text>
          <Text style={styles.gateSubtitle}>{t('businessGate.subtitle')}</Text>
          <TouchableOpacity style={styles.gateCta} onPress={handleGoToProfile}>
            <TutorialAnchor
              tutorialKey="business.createCta"
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <Text style={styles.gateCtaText}>{t('businessGate.cta')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ResponsiveContainer maxWidth={720}>
        {/* Main Tab Bar */}
        <View style={styles.tabBar}>
          <TutorialAnchor
            tutorialKey="business.tabs"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <TouchableOpacity
            style={[styles.tab, activeTab === 'jobs' && styles.tabActive]}
            onPress={() => setActiveTab('jobs')}>
            <Text style={[styles.tabText, activeTab === 'jobs' && styles.tabTextActive]}>
              {t('business.tabs.jobs')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'shifts' && styles.tabActive]}
            onPress={() => setActiveTab('shifts')}>
            <Text style={[styles.tabText, activeTab === 'shifts' && styles.tabTextActive]}>
              {t('business.tabs.shifts')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'staff' && styles.tabActive]}
            onPress={() => setActiveTab('staff')}>
            <Text style={[styles.tabText, activeTab === 'staff' && styles.tabTextActive]}>
              {t('business.tabs.staff')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tab Content */}
        {activeTab === 'jobs'
          ? renderJobsTab()
          : activeTab === 'shifts'
            ? renderShiftsTab()
            : renderStaffTab()}
      </ResponsiveContainer>
    </SafeAreaView>
  );
};

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  tab: {
    flex: 1,
    paddingVertical: 16,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: colors.primary,
  },
  tabText: {
    fontSize: 16,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: colors.primary,
    fontWeight: '600',
  },
  tabContent: {
    flex: 1,
  },
  archiveToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: colors.background,
  },
  archiveToggleText: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  statusTabsWrap: {
    position: 'relative',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  statusTabs: {
    flexGrow: 0,
  },
  statusTabsFade: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 40,
    flexDirection: 'row',
  },
  statusTabsFadeStrip: {
    flex: 1,
  },
  statusTabsContent: {
    alignItems: 'center',
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 48,
    gap: 8,
  },
  staffFilterRow: {
    flexDirection: 'row',
    paddingRight: 12,
  },
  statusTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusTabActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  statusTabText: {
    fontSize: 14,
    color: colors.text,
    marginRight: 6,
  },
  statusTabTextActive: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
  countBadge: {
    backgroundColor: colors.border,
    borderRadius: RADII.pill,
    paddingHorizontal: 6,
    paddingVertical: 2,
    minWidth: 20,
    alignItems: 'center',
  },
  countText: {
    fontSize: 12,
    color: colors.text,
    fontWeight: '600',
  },
  loader: {
    marginTop: 32,
  },
  skeletonList: {
    padding: 16,
  },
  skeletonCard: {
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
  listContent: {
    padding: 16,
  },
  emptyState: {
    padding: 32,
    alignItems: 'center',
  },
  emptyStateText: {
    fontSize: 16,
    color: colors.textSecondary,
    marginBottom: 16,
  },
  gateContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  gateTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    marginTop: 8,
  },
  gateSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 12,
  },
  gateCta: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: RADII.pill,
  },
  gateCtaText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  shiftToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  filterButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  filterBadge: {
    backgroundColor: colors.primary,
    borderRadius: RADII.pill,
    paddingHorizontal: 6,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 4,
  },
  filterBadgeText: {
    color: colors.onPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
}));
