import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  AppState,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect, type RouteProp } from '@react-navigation/native';
import { EmploymentStageActions } from '../../components/EmploymentStageActions';
import { ShiftCountdownBanner } from '../../components/ShiftCountdownBanner';
import { Skeleton } from '../../components/Skeleton';
import { useEmploymentActions } from '../../hooks/useEmploymentActions';
import { useStaleCallback } from '../../hooks/useStaleCallback';
import { employmentStageLine, formatEmploymentDate } from '../../utils/employmentPresentation';
import { showSuccessToast } from '../../stores/errorToastStore';
import { handleApiError } from '../../utils/handleApiError';
import { ApplicationService } from '@bystrobarista/core/services/ApplicationService';
import { ReviewService } from '@bystrobarista/core/services/ReviewService';
import { ReviewModal } from '../../components/ReviewModal';
import { CheatSheetCard } from '../../components/CheatSheetCard';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { queryKeys } from '../../lib/queryClient';
import {
  getShiftEnd,
  canBaristaCancelShift,
  getShiftStart,
} from '@bystrobarista/core/utils/shiftLifecycle';
import type { Application, DisputeSummary } from '@bystrobarista/core/types/application';
import type { ApplicationId, BranchId, UserId } from '@bystrobarista/core/types/ids';
import type { ApplicationReview } from '@bystrobarista/core/types/review';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type BaristaStackParamList = {
  JobFeed: undefined;
  JobDetails: { jobId: string; distance?: number };
  Applications: undefined;
  ApplicationDetails: { application: Application } | { applicationId: string };
  DisputeForm: { applicationId: string; role: 'barista' | 'business' };
  DisputeDetails: { applicationId?: string; disputeId?: string };
  BusinessPublicProfile: { businessOwnerId: string };
};

type Props = {
  navigation: NativeStackNavigationProp<BaristaStackParamList, 'ApplicationDetails'>;
  route: RouteProp<BaristaStackParamList, 'ApplicationDetails'>;
};

export const ApplicationDetailsScreen: React.FC<Props> = ({ navigation, route }) => {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const locale = i18n.language === 'ru' ? 'ru-RU' : 'en-US';
  const queryClient = useQueryClient();
  const userId = useAuthStore(s => s.user?.id);

  const params = route.params;
  const initialApp = 'application' in params ? params.application : undefined;
  const idParam = 'applicationId' in params ? (params.applicationId as ApplicationId) : undefined;

  const [application, setApplication] = useState<Application | undefined>(initialApp);
  const [isLoadingApp, setIsLoadingApp] = useState(initialApp === undefined);
  const [isCancellingShift, setIsCancellingShift] = useState(false);
  const [isMarkingComplete, setIsMarkingComplete] = useState(false);
  const [currentStatus, setCurrentStatus] = useState(initialApp?.status ?? 'pending');
  const [completedByBarista, setCompletedByBarista] = useState(
    initialApp?.completedByBarista ?? false
  );
  const [completedByBusiness, setCompletedByBusiness] = useState(
    initialApp?.completedByBusiness ?? false
  );
  const [existingReview, setExistingReview] = useState<ApplicationReview | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [shiftConfirmationStatus, setShiftConfirmationStatus] = useState(
    initialApp?.shiftConfirmationStatus
  );
  const [disputeSummary, setDisputeSummary] = useState<DisputeSummary | null>(null);
  const hasPromptedThisSession = useRef(false);

  const persistentApplicationId = useMemo<ApplicationId | undefined>(
    () => (initialApp?.id ?? idParam) as ApplicationId | undefined,
    [initialApp, idParam]
  );

  const refreshApplication = useCallback(
    async (showSpinner: boolean): Promise<void> => {
      if (!persistentApplicationId) return;
      if (showSpinner) setIsLoadingApp(true);
      try {
        const app = await ApplicationService.getApplicationById(persistentApplicationId);
        if (!app) return;
        setApplication(app);
        setCurrentStatus(app.status);
        setCompletedByBarista(app.completedByBarista);
        setCompletedByBusiness(app.completedByBusiness);
        setShiftConfirmationStatus(app.shiftConfirmationStatus);
      } catch (err) {
        console.error('Error refreshing application:', err);
      } finally {
        if (showSpinner) setIsLoadingApp(false);
      }
    },
    [persistentApplicationId]
  );

  // Coalesce focus + AppState refreshes so rapid foreground/focus events don't
  // fire the same fetch twice within a short window.
  const refreshIfStale = useStaleCallback(() => {
    void refreshApplication(false);
  }, 30_000);

  useFocusEffect(
    useCallback(() => {
      if (application === undefined) {
        // First mount — always fetch with the spinner so the screen has data.
        void refreshApplication(true);
        refreshIfStale.reset();
      } else {
        refreshIfStale();
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshApplication, refreshIfStale])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') refreshIfStale();
    });
    return () => sub.remove();
  }, [refreshIfStale]);

  const job = application?.job;
  const businessOwnerId = job?.businessOwnerId as UserId | undefined;
  const applicationId = (application?.id ?? idParam) as ApplicationId;
  const employment = application?.employment;
  const isPermanent =
    employment !== undefined ||
    job?.jobType === 'permanent' ||
    job?.shiftDetails?.kind === 'permanent';

  // Permanent hires have no shift boundary (getShiftEnd returns start + 100
  // years); their lifecycle lives in the employment section instead.
  const shiftEnd = useMemo(
    () => (job?.shiftDetails && !isPermanent ? getShiftEnd(job.shiftDetails) : null),
    [job?.shiftDetails, isPermanent]
  );
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    if (!shiftEnd) return;
    const msUntilEnd = shiftEnd.getTime() - Date.now();
    if (msUntilEnd <= 0) return;
    const timeoutId = setTimeout(() => setNow(new Date()), msUntilEnd + 1000);
    return () => clearTimeout(timeoutId);
  }, [shiftEnd]);

  const cancelWindowClose = useMemo(
    () =>
      job?.shiftDetails && !isPermanent
        ? new Date(getShiftStart(job.shiftDetails).getTime() + 60 * 60 * 1000)
        : null,
    [job?.shiftDetails, isPermanent]
  );

  useEffect(() => {
    if (!cancelWindowClose) return;
    const msUntilClose = cancelWindowClose.getTime() - Date.now();
    if (msUntilClose <= 0) return;
    const timeoutId = setTimeout(() => setNow(new Date()), msUntilClose + 1000);
    return () => clearTimeout(timeoutId);
  }, [cancelWindowClose]);

  useEffect(() => {
    let cancelled = false;
    const checkReview = async () => {
      if (currentStatus !== 'completed') return;
      try {
        const review = await ReviewService.getReviewByApplication(applicationId, 'barista');
        if (!cancelled) setExistingReview(review);
      } catch (error) {
        console.error('Error loading existing review:', error);
      }
    };
    checkReview();
    return () => {
      cancelled = true;
    };
  }, [currentStatus, applicationId]);

  useFocusEffect(
    React.useCallback(() => {
      let cancelled = false;
      const fetchDispute = async () => {
        if (currentStatus !== 'accepted' && currentStatus !== 'completed') return;
        try {
          const d = await ApplicationService.getOwnDispute(applicationId);
          if (!cancelled) setDisputeSummary(d);
        } catch {
          // non-critical
        }
      };
      fetchDispute();
      return () => {
        cancelled = true;
      };
    }, [applicationId, currentStatus])
  );

  const getStatusColor = (status: string): string => {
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

  const getStatusText = (status: string): string => {
    switch (status) {
      case 'pending':
        return t('applications.status.pending');
      case 'under_review':
        return t('applications.status.underReview');
      case 'accepted':
        return t('applications.status.accepted');
      case 'rejected':
        return t('applications.status.rejected');
      case 'withdrawn':
        return t('applications.status.withdrawn');
      case 'completed':
        return t('applications.status.completed');
      case 'expired':
        return t('applications.status.expired');
      default:
        return status;
    }
  };

  const withdrawMutation = useMutation({
    mutationFn: (applicationId: string) => ApplicationService.withdrawApplication(applicationId),
    onMutate: async () => {
      if (!application || !userId) return { previousApplied: undefined };
      // Optimistic: drop this job from the barista's "applied" set so the
      // JobFeed badge clears the moment they tap Withdraw, before the
      // server round-trip finishes.
      const key = queryKeys.applications.appliedJobIds(userId);
      await queryClient.cancelQueries({ queryKey: key });
      const previousApplied = queryClient.getQueryData<Set<string>>(key);
      if (previousApplied) {
        const next = new Set(previousApplied);
        next.delete(application.jobId);
        queryClient.setQueryData(key, next);
      }
      return { previousApplied };
    },
    onError: (error, _appId, context) => {
      if (context?.previousApplied && userId) {
        queryClient.setQueryData(
          queryKeys.applications.appliedJobIds(userId),
          context.previousApplied
        );
      }
      console.error('Error withdrawing application:', error);
      void handleApiError(error);
    },
    onSettled: () => {
      if (!userId) return;
      void queryClient.invalidateQueries({
        queryKey: queryKeys.applications.appliedJobIds(userId),
      });
    },
  });

  const handleWithdraw = () => {
    Alert.alert(
      t('applications.details.withdrawConfirmTitle'),
      t('applications.details.withdrawConfirmBody'),
      [
        {
          text: t('common.cancel'),
          style: 'cancel',
        },
        {
          text: t('applications.details.withdrawAction'),
          style: 'destructive',
          onPress: () => {
            if (!application) return;
            // Optimistic UI: flip status and exit the screen immediately. The
            // mutation continues in the background; onError rolls back the
            // applied-jobs cache if it fails.
            setCurrentStatus('withdrawn');
            showSuccessToast(t('applications.details.withdrawSuccess'));
            withdrawMutation.mutate(application.id);
            navigation.goBack();
          },
        },
      ]
    );
  };

  const handleCancelShift = () => {
    const bodyKey =
      shiftConfirmationStatus === 'pending'
        ? 'applications.cancelShift.confirmBodyAfterRequest'
        : 'applications.cancelShift.confirmBody';
    Alert.alert(t('applications.cancelShift.confirmTitle'), t(bodyKey), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('applications.cancelShift.action'),
        style: 'destructive',
        onPress: async () => {
          try {
            setIsCancellingShift(true);
            await ApplicationService.withdrawApplication(application!.id);
            setCurrentStatus('withdrawn');
            showSuccessToast(t('applications.cancelShift.success'));
            navigation.goBack();
          } catch (error) {
            console.error('Error cancelling shift:', error);
            void handleApiError(error);
          } finally {
            setIsCancellingShift(false);
          }
        },
      },
    ]);
  };

  const handleMarkComplete = async () => {
    try {
      setIsMarkingComplete(true);
      await ApplicationService.markCompletedByBarista(application!.id);
      setCompletedByBarista(true);

      const refreshed = await ApplicationService.checkApplicationExists(
        application!.jobId,
        application!.baristaId
      );
      if (refreshed) {
        setCurrentStatus(refreshed.status);
        setCompletedByBusiness(refreshed.completedByBusiness);
      }
      const bothCompleted = refreshed?.status === 'completed';
      if (bothCompleted && !hasPromptedThisSession.current && !existingReview && businessOwnerId) {
        hasPromptedThisSession.current = true;
        setShowReviewModal(true);
      } else {
        showSuccessToast(t('applications.details.markCompleteSuccess'));
      }
    } catch (error) {
      console.error('Error marking work complete:', error);
      void handleApiError(error);
    } finally {
      setIsMarkingComplete(false);
    }
  };

  const showReviewBanner =
    currentStatus === 'completed' && !existingReview && !showReviewModal && !!businessOwnerId;

  const openReviewAfterEmploymentEnd = useCallback(async () => {
    if (hasPromptedThisSession.current || !businessOwnerId) return;
    const review = await ReviewService.getReviewByApplication(applicationId, 'barista');
    if (review) {
      setExistingReview(review);
      return;
    }
    hasPromptedThisSession.current = true;
    setShowReviewModal(true);
  }, [applicationId, businessOwnerId]);

  const employmentActions = useEmploymentActions({
    side: 'barista',
    onChanged: () => refreshApplication(false),
    onEnded: openReviewAfterEmploymentEnd,
  });

  const formatJobDate = (iso: string): string => {
    return new Date(iso).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const formatRecurringDays = (days: string[]): string => {
    const dayMap: Record<string, string> =
      locale === 'ru-RU'
        ? {
            monday: 'Пн',
            tuesday: 'Вт',
            wednesday: 'Ср',
            thursday: 'Чт',
            friday: 'Пт',
            saturday: 'Сб',
            sunday: 'Вс',
          }
        : {
            monday: 'Mon',
            tuesday: 'Tue',
            wednesday: 'Wed',
            thursday: 'Thu',
            friday: 'Fri',
            saturday: 'Sat',
            sunday: 'Sun',
          };
    return days.map(d => dayMap[d] ?? d).join(', ');
  };

  const canWithdraw = currentStatus === 'pending' || currentStatus === 'under_review';
  const shiftEndReached = !shiftEnd || now.getTime() >= shiftEnd.getTime();
  const showMarkCompleteSection =
    !isPermanent && currentStatus === 'accepted' && !completedByBarista;
  const canMarkComplete = showMarkCompleteSection && shiftEndReached;
  const isWaitingForShiftEnd = showMarkCompleteSection && !shiftEndReached;
  const shiftEndLabel = shiftEnd
    ? shiftEnd.toLocaleString(locale, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';
  const canCancelShift = isPermanent
    ? false
    : job?.shiftDetails
      ? canBaristaCancelShift(
          { status: currentStatus, shiftConfirmationStatus },
          job.shiftDetails,
          now
        )
      : currentStatus === 'accepted';
  const showCompletionStatus =
    !isPermanent && (currentStatus === 'accepted' || currentStatus === 'completed');
  const showDisputeEntry = currentStatus === 'accepted' || currentStatus === 'completed';

  if (isLoadingApp || !application) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.skeletonStatus}>
          <Skeleton width={120} height={14} />
          <Skeleton width={140} height={32} borderRadius={999} style={styles.skeletonGap} />
          <Skeleton width={180} height={13} style={styles.skeletonGap} />
        </View>
        <View style={styles.skeletonSection}>
          <Skeleton width="40%" height={18} />
          <Skeleton width="80%" height={20} style={styles.skeletonGap} />
          <Skeleton width="55%" height={15} style={styles.skeletonGap} />
        </View>
        <View style={styles.skeletonSection}>
          <Skeleton width="35%" height={18} />
          <Skeleton width="90%" height={15} style={styles.skeletonGap} />
          <Skeleton width="70%" height={15} style={styles.skeletonGap} />
        </View>
      </SafeAreaView>
    );
  }

  const shiftStartDate =
    currentStatus === 'accepted' && job?.shiftDetails && job.shiftDetails.kind === 'temporary'
      ? getShiftStart(job.shiftDetails)
      : null;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        {shiftStartDate && job?.title ? (
          <ShiftCountdownBanner shiftStart={shiftStartDate} jobTitle={job.title} />
        ) : null}
        {/* Status Badge */}
        <View style={styles.statusContainer}>
          <Text style={styles.statusLabel}>{t('applications.details.applicationStatus')}</Text>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(currentStatus) }]}>
            <Text style={styles.statusText}>{getStatusText(currentStatus)}</Text>
          </View>
          <Text style={styles.appliedDate}>
            {t('applications.details.appliedOn', {
              date: new Date(application.createdAt).toLocaleDateString(locale),
            })}
          </Text>
        </View>

        {employment && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('employment.sectionTitle')}</Text>
            <Text style={styles.employmentStage}>{employmentStageLine(employment, t, locale)}</Text>
            <Text style={styles.employmentMeta}>
              {t('employment.startDate', {
                date: formatEmploymentDate(employment.startDate, locale),
              })}
            </Text>
            <View style={styles.employmentActions}>
              <EmploymentStageActions
                employment={employment}
                side="barista"
                isProcessing={employmentActions.processingIds.has(employment.applicationId)}
                onConfirmStart={employmentActions.confirmStart}
                onRequestEnd={employmentActions.requestEnd}
                onConfirmEnd={employmentActions.confirmEnd}
                onCancelEndRequest={employmentActions.cancelEndRequest}
              />
            </View>
          </View>
        )}

        {/* Job Information */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('applications.details.jobDetails')}</Text>
          <Text style={styles.jobTitle}>{job?.title || ''}</Text>
          {job?.businessName ? (
            businessOwnerId ? (
              <TouchableOpacity
                onPress={() => navigation.navigate('BusinessPublicProfile', { businessOwnerId })}
                accessibilityRole="button">
                <Text style={[styles.businessName, styles.businessNameLink]}>
                  {job.businessName}
                </Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.businessName}>{job.businessName}</Text>
            )
          ) : null}
          {job?.branchName && <Text style={styles.branchName}>{job.branchName}</Text>}
        </View>

        {job?.branchId && (
          <CheatSheetCard branchId={job.branchId as BranchId} status={currentStatus} />
        )}

        {/* Location */}
        {(job?.location?.address || job?.metroStation) && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('applications.details.location')}</Text>
            {job?.location?.address && <Text style={styles.address}>{job.location.address}</Text>}
            {job?.metroStation && (
              <Text style={styles.metroStation}>
                {t('applications.details.metroPrefix', { station: job.metroStation })}
              </Text>
            )}
          </View>
        )}

        {/* Shift Details */}
        {job?.shiftDetails && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('applications.details.shiftDetails')}</Text>
            {job.shiftDetails.kind === 'permanent' ? (
              <>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>
                    {t('applications.details.shiftStartDatePermanent')}
                  </Text>
                  <Text style={styles.detailValue}>
                    {job.shiftDetails.startDate
                      ? formatJobDate(job.shiftDetails.startDate)
                      : t('jobDetails.startDateUnspecified')}
                  </Text>
                </View>
                {typeof job.shiftDetails.hoursPerWeek === 'number' && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>
                      {t('applications.details.shiftHoursPerWeek')}
                    </Text>
                    <Text style={styles.detailValue}>{job.shiftDetails.hoursPerWeek}</Text>
                  </View>
                )}
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>
                    {t('applications.details.shiftPreferredDays')}
                  </Text>
                  <Text style={styles.detailValue}>
                    {job.shiftDetails.preferredDays && job.shiftDetails.preferredDays.length > 0
                      ? job.shiftDetails.preferredDays
                          .map(d => t(`createJob.weekdays.${d}`))
                          .join(', ')
                      : t('applications.details.shiftAnyDay')}
                  </Text>
                </View>
                {job.shiftDetails.scheduleStartTime && job.shiftDetails.scheduleEndTime && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>{t('jobDetails.scheduleTimes')}</Text>
                    <Text style={styles.detailValue}>
                      {job.shiftDetails.scheduleStartTime} — {job.shiftDetails.scheduleEndTime}
                    </Text>
                  </View>
                )}
              </>
            ) : (
              <>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>{t('applications.details.shiftDate')}</Text>
                  <Text style={styles.detailValue}>
                    {job.shiftDetails.startDate ? formatJobDate(job.shiftDetails.startDate) : '—'}
                  </Text>
                </View>
                {job.shiftDetails.endDate && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>{t('applications.details.shiftEndDate')}</Text>
                    <Text style={styles.detailValue}>
                      {formatJobDate(job.shiftDetails.endDate)}
                    </Text>
                  </View>
                )}
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>{t('applications.details.shiftTime')}</Text>
                  <Text style={styles.detailValue}>
                    {job.shiftDetails.startTime} – {job.shiftDetails.endTime}
                  </Text>
                </View>
                {job.shiftDetails.isRecurring && job.shiftDetails.recurringDays && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>
                      {t('applications.details.shiftRecurring')}
                    </Text>
                    <Text style={styles.detailValue}>
                      {formatRecurringDays(job.shiftDetails.recurringDays)}
                    </Text>
                  </View>
                )}
              </>
            )}
          </View>
        )}

        {/* Compensation */}
        {job?.compensation && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('applications.details.compensation')}</Text>
            <Text style={styles.compensation}>
              {job.compensation.amount.toLocaleString(locale)} ₽{' · '}
              {job.compensation.type === 'hourly'
                ? t('applications.details.perHour')
                : job.compensation.type === 'daily'
                  ? t('applications.details.perDay')
                  : t('applications.details.fixed')}
            </Text>
          </View>
        )}

        {/* Equipment */}
        {job?.requiredEquipmentExperience && job.requiredEquipmentExperience.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('applications.details.equipment')}</Text>
            {job.requiredEquipmentExperience.map((eq, idx) => (
              <Text key={idx} style={styles.requirementItem}>
                • {eq}
              </Text>
            ))}
          </View>
        )}

        {/* Description */}
        {job?.description && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('applications.details.description')}</Text>
            <Text style={styles.coverLetter}>{job.description}</Text>
          </View>
        )}

        {/* Requirements */}
        {job?.requirements && job.requirements.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('applications.details.requirements')}</Text>
            {job.requirements.map((req, idx) => (
              <Text key={idx} style={styles.requirementItem}>
                • {req}
              </Text>
            ))}
          </View>
        )}

        {/* Meta (job type, posted date) */}
        {job && (
          <View style={styles.section}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{t('applications.details.jobType')}</Text>
              <Text style={styles.detailValue}>
                {job.jobType === 'temporary'
                  ? t('applications.details.jobTypeTemporary')
                  : t('applications.details.jobTypePermanent')}
              </Text>
            </View>
            {job.postedAt && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>{t('applications.details.postedOn')}</Text>
                <Text style={styles.detailValue}>{formatJobDate(job.postedAt)}</Text>
              </View>
            )}
          </View>
        )}

        {/* Cover Letter */}
        {application.coverLetter && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('applications.details.yourCoverLetter')}</Text>
            <Text style={styles.coverLetter}>{application.coverLetter}</Text>
          </View>
        )}

        {showReviewBanner && (
          <TouchableOpacity
            style={styles.reviewBanner}
            onPress={() => setShowReviewModal(true)}
            accessibilityRole="button">
            <Text style={styles.reviewBannerText}>{t('reviews.banner.prompt')}</Text>
          </TouchableOpacity>
        )}

        {/* Work Completion Status */}
        {showCompletionStatus && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('applications.details.workCompletion')}</Text>
            {completedByBarista && completedByBusiness && (
              <View style={styles.completionBanner}>
                <Text style={styles.completionText}>{t('applications.details.completedBoth')}</Text>
              </View>
            )}
            {completedByBarista && !completedByBusiness && (
              <View style={[styles.completionBanner, { backgroundColor: colors.warningSurface }]}>
                <Text style={[styles.completionText, { color: colors.onWarningSurface }]}>
                  {t('applications.details.completedAwaitingBusiness')}
                </Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {employmentActions.endModal}

      {businessOwnerId && (
        <ReviewModal
          visible={showReviewModal}
          applicationId={applicationId}
          raterRole="barista"
          rateeId={businessOwnerId}
          onSubmitted={review => {
            setExistingReview(review);
            setShowReviewModal(false);
          }}
          onSkip={() => setShowReviewModal(false)}
        />
      )}

      {/* Action Buttons */}
      {(canWithdraw || showMarkCompleteSection || canCancelShift || showDisputeEntry) && (
        <View style={styles.footer}>
          {showMarkCompleteSection && (
            <>
              <TouchableOpacity
                style={[styles.completeButton, !canMarkComplete && styles.completeButtonDisabled]}
                onPress={handleMarkComplete}
                disabled={isMarkingComplete || !canMarkComplete}>
                {isMarkingComplete ? (
                  <ActivityIndicator size="small" color={colors.onAccent} />
                ) : (
                  <Text style={styles.completeButtonText}>
                    {t('applications.details.markCompleteAction')}
                  </Text>
                )}
              </TouchableOpacity>
              {isWaitingForShiftEnd && (
                <Text style={styles.availableAfterText}>
                  {t('applications.details.availableAfter', {
                    time: shiftEndLabel,
                    defaultValue: 'Available after {{time}}',
                  })}
                </Text>
              )}
            </>
          )}
          {shiftConfirmationStatus === 'confirmed' && currentStatus === 'accepted' && (
            <Text style={styles.cancelLockedHint}>{t('shifts.confirmation.cancelLockedHint')}</Text>
          )}
          {canCancelShift && (
            <TouchableOpacity
              style={[styles.cancelShiftButton, showMarkCompleteSection && { marginTop: 12 }]}
              onPress={handleCancelShift}
              disabled={isCancellingShift}>
              {isCancellingShift ? (
                <ActivityIndicator size="small" color="#EF4444" />
              ) : (
                <Text style={styles.cancelShiftButtonText}>
                  {t('applications.cancelShift.action')}
                </Text>
              )}
            </TouchableOpacity>
          )}
          {canWithdraw && (
            <TouchableOpacity
              style={[styles.withdrawButton, canMarkComplete && { marginTop: 12 }]}
              onPress={handleWithdraw}
              disabled={withdrawMutation.isPending}>
              <Text style={styles.withdrawButtonText}>
                {t('applications.details.withdrawAction')}
              </Text>
            </TouchableOpacity>
          )}
          {showDisputeEntry &&
            (disputeSummary ? (
              <TouchableOpacity
                style={styles.disputeStatusBox}
                onPress={() =>
                  navigation.navigate('DisputeDetails', { disputeId: disputeSummary.id })
                }
                accessibilityRole="button"
                accessibilityLabel={t('disputes.openDetails', { defaultValue: 'Открыть жалобу' })}
                activeOpacity={0.7}>
                <Text style={styles.disputeStatusLabel}>{t('disputes.filedLabel')}</Text>
                <Text style={styles.disputeStatusValue}>
                  {t(`disputes.status.${disputeSummary.status}`)}
                </Text>
                {disputeSummary.resolutionNote ? (
                  <Text style={styles.disputeResolutionNote}>
                    {t('disputes.resolutionNote')} {disputeSummary.resolutionNote}
                  </Text>
                ) : null}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.disputeButton}
                onPress={() =>
                  navigation.navigate('DisputeForm', {
                    applicationId: application.id,
                    role: 'barista',
                  })
                }
                accessibilityLabel={t('disputes.openAction')}>
                <Text style={styles.disputeButtonText}>{t('disputes.openAction')}</Text>
              </TouchableOpacity>
            ))}
        </View>
      )}
    </SafeAreaView>
  );
};

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  skeletonStatus: {
    backgroundColor: colors.surface,
    padding: 20,
    marginTop: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  skeletonSection: {
    backgroundColor: colors.surface,
    padding: 20,
    marginTop: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  skeletonGap: {
    marginTop: 8,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  statusContainer: {
    backgroundColor: colors.surface,
    padding: 20,
    marginTop: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  statusLabel: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  statusBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    marginBottom: 8,
  },
  statusText: {
    color: colors.onAccent,
    fontSize: 16,
    fontWeight: '600',
  },
  appliedDate: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  section: {
    backgroundColor: colors.surface,
    padding: 20,
    marginTop: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 12,
  },
  jobTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 8,
  },
  businessName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 4,
  },
  businessNameLink: {
    color: colors.primary,
  },
  branchName: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  metroStation: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '600',
    marginTop: 8,
  },
  compensation: {
    fontSize: 16,
    color: colors.primary,
    fontWeight: '600',
    marginTop: 12,
  },
  coverLetter: {
    fontSize: 15,
    color: colors.text,
    lineHeight: 22,
  },
  requirementItem: {
    fontSize: 15,
    color: colors.text,
    lineHeight: 22,
    marginBottom: 4,
  },
  address: {
    fontSize: 15,
    color: colors.text,
    lineHeight: 22,
    marginBottom: 4,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  detailLabel: {
    fontSize: 15,
    color: colors.textSecondary,
  },
  detailValue: {
    fontSize: 15,
    color: colors.text,
    fontWeight: '500',
    textAlign: 'right',
    flexShrink: 1,
    marginLeft: 12,
  },
  footer: {
    backgroundColor: colors.surface,
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  withdrawButton: {
    backgroundColor: '#EF4444',
    paddingVertical: 16,
    borderRadius: 999,
    alignItems: 'center',
  },
  withdrawButtonText: {
    color: colors.onAccent,
    fontSize: 16,
    fontWeight: '600',
  },
  completeButton: {
    backgroundColor: '#10B981',
    paddingVertical: 16,
    borderRadius: 999,
    alignItems: 'center',
  },
  completeButtonDisabled: {
    backgroundColor: colors.textSecondary,
  },
  completeButtonText: {
    color: colors.onAccent,
    fontSize: 16,
    fontWeight: '600',
  },
  availableAfterText: {
    marginTop: 8,
    textAlign: 'center',
    fontSize: 13,
    color: colors.textSecondary,
  },
  cancelLockedHint: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 8,
    fontStyle: 'italic',
  },
  cancelShiftButton: {
    paddingVertical: 16,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#EF4444',
    alignItems: 'center',
  },
  cancelShiftButtonText: {
    color: '#EF4444',
    fontSize: 16,
    fontWeight: '600',
  },
  disputeButton: {
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.textSecondary,
    alignItems: 'center',
  },
  disputeButtonText: {
    color: colors.textSecondary,
    fontSize: 15,
    fontWeight: '500',
  },
  disputeStatusBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: colors.backgroundSecondary,
  },
  disputeStatusLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  disputeStatusValue: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  disputeResolutionNote: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 4,
    lineHeight: 16,
  },
  employmentStage: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  employmentMeta: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 4,
  },
  employmentActions: {
    marginTop: 12,
  },
  completionBanner: {
    backgroundColor: colors.successSurface,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  completionText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.onSuccessSurface,
  },
  reviewBanner: {
    backgroundColor: colors.warningSurface,
    paddingVertical: 14,
    paddingHorizontal: 20,
    marginTop: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.warning,
  },
  reviewBannerText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.onWarningSurface,
  },
}));
