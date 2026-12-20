import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  Alert,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import FastImage from 'react-native-fast-image';
import { transformedImageUrl } from '../../utils/imageTransform';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { BaristaProfileService } from '@bystrobarista/core/services/BaristaProfileService';
import { JobService } from '@bystrobarista/core/services/JobService';
import { JobOfferService } from '@bystrobarista/core/services/JobOfferService';
import { WorkExperienceService } from '@bystrobarista/core/services/WorkExperienceService';
import { ReviewService } from '@bystrobarista/core/services/ReviewService';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { getInitials } from '../../utils/getInitials';
import { StarRow } from '../../components/StarRow';
import { FullscreenImageViewer } from '../../components/FullscreenImageViewer';
import { ReportButton } from '../../components/ReportButton';
import { EquipmentChipsDisplay } from '../../components/EquipmentChips';
import { isMetroAnySelection } from '../../components/MetroSelector';
import { computeMedicalBookStatus, type MedicalBookStatus } from '../../utils/medicalBook';
import {
  DAYS_OF_WEEK,
  type BaristaProfile,
  type ReliabilityScore,
  type ShiftTime,
} from '@bystrobarista/core/types/baristaProfile';
import type { BaristaProfileId, UserId } from '@bystrobarista/core/types/ids';
import type { UserReviewAggregate } from '@bystrobarista/core/types/review';
import type { BusinessStackParamList } from '../../navigation/BusinessStack';
import {
  computeDuration,
  computeTotalDuration,
  type WorkExperience,
} from '@bystrobarista/core/types/workExperience';
import { getCityLabel, isCityCode } from '@bystrobarista/core/types/city';
import { MetroService } from '@bystrobarista/core/utils/metro';
import { TutorialAnchor } from '../../components/tutorial/TutorialAnchor';
import { navigateBusinessFlow } from '../../navigation/businessFlow';
import { resolveOfferEntry, type OfferableJobsState } from '@bystrobarista/core/utils/offerRoute';
import type { ThemeColors } from '@bystrobarista/core/config/theme';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type Props = {
  navigation: NativeStackNavigationProp<BusinessStackParamList, 'ViewBaristaProfile'>;
  route: RouteProp<BusinessStackParamList, 'ViewBaristaProfile'>;
};

const SHIFT_TIME_VALUES: readonly ShiftTime[] = ['morning', 'afternoon', 'evening', 'night'];

const formatMonthYearShort = (year: number, month: number): string => {
  const d = new Date(year, month - 1, 1);
  const formatted = d.toLocaleDateString('ru-RU', { month: 'short', year: 'numeric' });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
};

const medBookBadgeStyle = (status: MedicalBookStatus, colors: ThemeColors) => {
  switch (status) {
    case 'valid':
      return { backgroundColor: 'rgba(39, 174, 96, 0.12)' };
    case 'expiringSoon':
      return { backgroundColor: 'rgba(243, 156, 18, 0.14)' };
    case 'expired':
      return { backgroundColor: 'rgba(231, 76, 60, 0.14)' };
    default:
      return { backgroundColor: colors.backgroundSecondary };
  }
};

const medBookBadgeTextStyle = (status: MedicalBookStatus, colors: ThemeColors) => {
  switch (status) {
    case 'valid':
      return { color: colors.success };
    case 'expiringSoon':
      return { color: colors.warning };
    case 'expired':
      return { color: colors.error };
    default:
      return { color: colors.textSecondary };
  }
};

export const ViewBaristaProfileScreen: React.FC<Props> = ({ navigation, route }) => {
  const { baristaId } = route.params;
  const currentUser = useAuthStore(state => state.user);
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const scrollRef = useRef<ScrollView>(null);

  const [profile, setProfile] = useState<BaristaProfile | null>(null);
  const [aggregate, setAggregate] = useState<UserReviewAggregate | null>(null);
  const [reliability, setReliability] = useState<ReliabilityScore | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerPhotos, setViewerPhotos] = useState<string[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [offerableJobsState, setOfferableJobsState] = useState<OfferableJobsState>('loading');

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        loadProfile(),
        ReviewService.getAggregateForUser(baristaId as UserId).then(setAggregate),
      ]);
    } catch (error) {
      console.error('Error refreshing barista profile:', error);
    } finally {
      setIsRefreshing(false);
    }
  }, [baristaId]);

  const openViewer = useCallback((photos: string[], startIndex: number) => {
    setViewerPhotos(photos);
    setViewerIndex(startIndex);
    setViewerVisible(true);
  }, []);

  useEffect(() => {
    loadProfile();
    ReviewService.getAggregateForUser(baristaId as UserId)
      .then(setAggregate)
      .catch(err => console.error('Error loading review aggregate:', err));
    BaristaProfileService.getReliabilityScore(baristaId as UserId)
      .then(setReliability)
      .catch(() => {});
  }, [baristaId]);

  useEffect(() => {
    if (currentUser?.accountType !== 'business' || !currentUser.id) return;
    let cancelled = false;
    (async () => {
      try {
        const [openJobs, pendingOffers] = await Promise.all([
          JobService.getJobsByOwnerId(currentUser.id, true),
          JobOfferService.getPendingOffersFromOwnerToBarista(
            currentUser.id as UserId,
            baristaId as UserId
          ),
        ]);
        if (cancelled) return;
        const offered = new Set<string>(pendingOffers.map(o => o.jobId));
        setOfferableJobsState(openJobs.some(job => !offered.has(job.id)) ? 'has_jobs' : 'no_jobs');
      } catch (error) {
        console.error('Error checking offerable jobs:', error);
        if (!cancelled) setOfferableJobsState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [baristaId, currentUser?.accountType, currentUser?.id]);

  const handleOfferJob = useCallback(() => {
    if (!profile) return;
    if (resolveOfferEntry(offerableJobsState) === 'create_job') {
      navigateBusinessFlow(navigation, 'CreateJob', { offerToBaristaId: profile.userId });
      return;
    }
    navigateBusinessFlow(navigation, 'OfferJob', { baristaId: profile.userId });
  }, [navigation, profile, offerableJobsState]);

  const loadProfile = async () => {
    try {
      setIsLoading(true);
      const profileData = await BaristaProfileService.getProfileByUserId(baristaId);

      if (!profileData) {
        Alert.alert(t('viewBarista.errorTitle'), t('viewBarista.errorNotFound'), [
          { text: t('common.ok'), onPress: () => navigation.goBack() },
        ]);
        return;
      }

      const workExperiences = await WorkExperienceService.listForProfile(
        profileData.id as BaristaProfileId
      );
      setProfile({ ...profileData, workExperiences });
    } catch (error: unknown) {
      console.error('Error loading profile:', error);
      Alert.alert(t('viewBarista.errorTitle'), t('viewBarista.errorLoad'), [
        { text: t('common.ok'), onPress: () => navigation.goBack() },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!profile) {
    return null;
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        ref={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }>
        <View style={styles.header}>
          <View style={styles.avatarContainer}>
            {profile.avatarUrl ? (
              <TouchableOpacity
                onPress={() => openViewer([profile.avatarUrl as string], 0)}
                accessibilityLabel={t('viewBarista.viewAvatarA11y')}>
                <FastImage
                  source={{ uri: transformedImageUrl(profile.avatarUrl, 80) }}
                  style={styles.avatar}
                />
              </TouchableOpacity>
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitials}>
                  {getInitials(profile.firstName, profile.lastName)}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.headerInfo}>
            <Text style={styles.name}>
              {profile.firstName} {profile.lastName}
            </Text>
            <Text style={styles.city}>
              {isCityCode(profile.city) ? getCityLabel(profile.city, i18n.language) : profile.city}
            </Text>
            {profile.yearsOfExperience !== undefined && profile.yearsOfExperience > 0 && (
              <Text style={styles.experience}>
                {t('viewBarista.yearsExperience', { count: profile.yearsOfExperience })}
              </Text>
            )}
            {aggregate && aggregate.reviewCount > 0 && (
              <View style={styles.aggregateRow}>
                <StarRow
                  rating={aggregate.averageRating}
                  count={aggregate.reviewCount}
                  showValue
                  size={14}
                />
              </View>
            )}
            {reliability && (
              <View style={styles.reliabilityRow}>
                <Text style={styles.reliabilityText}>
                  {t('reliability.sectionTitle')}: {reliability.reliabilityScore.toFixed(1)}/5
                  {reliability.incidents30d > 0
                    ? ` · ${t('reliability.incidents', { count: reliability.incidents30d })}`
                    : ''}
                </Text>
              </View>
            )}
            <View style={styles.reportInlineSlot}>
              <ReportButton targetType="user" targetId={profile.userId} variant="icon" />
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={styles.reviewsLink}
          onPress={() => navigation.navigate('UserReviews', { userId: baristaId })}>
          <Text style={styles.reviewsLinkLabel}>{t('viewBarista.allReviews')}</Text>
          <Text style={styles.reviewsLinkChevron}>›</Text>
        </TouchableOpacity>

        {profile.bio && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('viewBarista.about')}</Text>
            <Text style={styles.bioText}>{profile.bio}</Text>
          </View>
        )}

        {(profile.workExperiences ?? []).length > 0 && (
          <View style={styles.section}>
            <View style={styles.workExpHeader}>
              <Text style={styles.sectionTitle}>{t('barista.workExperience.title')}</Text>
              {(() => {
                const total = computeTotalDuration(profile.workExperiences ?? []);
                return (
                  <Text style={styles.workExpTotal}>
                    {t('barista.workExperience.totalShort', {
                      years: total.years,
                      months: total.months,
                    })}
                  </Text>
                );
              })()}
            </View>
            {(profile.workExperiences ?? []).map((exp: WorkExperience) => {
              const start = formatMonthYearShort(exp.startYear, exp.startMonth);
              const rangeLabel =
                exp.isCurrent || exp.endYear === null || exp.endMonth === null
                  ? t('barista.workExperience.currentRange', { start })
                  : t('barista.workExperience.rangeWithEnd', {
                      start,
                      end: formatMonthYearShort(exp.endYear, exp.endMonth),
                    });
              const duration = computeDuration({
                startYear: exp.startYear,
                startMonth: exp.startMonth,
                endYear: exp.endYear,
                endMonth: exp.endMonth,
                isCurrent: exp.isCurrent,
              });
              return (
                <View key={exp.id} style={styles.workExpRow}>
                  <Text style={styles.workExpTitle}>
                    {exp.position} · {exp.employer}
                  </Text>
                  <Text style={styles.workExpRange}>
                    {rangeLabel} ·{' '}
                    {t('barista.workExperience.duration', {
                      years: duration.years,
                      months: duration.months,
                    })}
                  </Text>
                  {exp.description && (
                    <Text style={styles.workExpDescription}>{exp.description}</Text>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {profile.equipmentExperience.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('viewBarista.equipmentExperience')}</Text>
            <EquipmentChipsDisplay selected={profile.equipmentExperience} />
          </View>
        )}

        {profile.brewingMethods.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('baristaSetup.fieldBrewingMethods')}</Text>
            <View style={styles.chipsContainer}>
              {profile.brewingMethods.map(method => (
                <View key={method} style={styles.chip}>
                  <Text style={styles.chipText}>{t(`brewingMethod.${method}`)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {profile.certifications.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('viewBarista.certifications')}</Text>
            {profile.certifications.map((cert, index) => (
              <Text key={`${index}-${cert}`} style={styles.certificationItem}>
                {index + 1}. {cert}
              </Text>
            ))}
          </View>
        )}

        {(() => {
          const medStatus = computeMedicalBookStatus(profile.medicalBookExpiresOn);
          return (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t('medicalBook.label')}</Text>
              <View style={[styles.medBookBadge, medBookBadgeStyle(medStatus, colors)]}>
                <Text style={[styles.medBookBadgeText, medBookBadgeTextStyle(medStatus, colors)]}>
                  {t(`medicalBook.status.${medStatus}`, {
                    date: profile.medicalBookExpiresOn
                      ? new Date(profile.medicalBookExpiresOn).toLocaleDateString(
                          i18n.language === 'ru' ? 'ru-RU' : 'en-US',
                          { year: 'numeric', month: 'long', day: 'numeric' }
                        )
                      : '',
                  })}
                </Text>
              </View>
            </View>
          );
        })()}

        {isCityCode(profile.city) &&
          MetroService.hasMetro(profile.city) &&
          profile.preferredMetroStations.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t('viewBarista.preferredMetro')}</Text>
              {isMetroAnySelection(profile.preferredMetroStations) ? (
                <View style={styles.chipsContainer}>
                  <View style={styles.chip}>
                    <Text style={styles.chipText}>
                      {t('metro.anyOptionTitle', { defaultValue: 'Любая станция' })}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.chipsContainer}>
                  {profile.preferredMetroStations.map(station => (
                    <View key={station} style={styles.chip}>
                      <Text style={styles.chipText}>{station}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

        {profile.preferredShiftTimes.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('viewBarista.preferredShiftTimes')}</Text>
            <View style={styles.chipsContainer}>
              {profile.preferredShiftTimes.map(shift => (
                <View key={shift} style={styles.chip}>
                  <Text style={styles.chipText}>
                    {SHIFT_TIME_VALUES.includes(shift) ? t(`shiftTimes.${shift}`) : shift}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {(typeof profile.hourlyRateMin === 'number' ||
          typeof profile.hourlyRateMax === 'number') && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('viewBarista.hourlyRate')}</Text>
            <Text style={styles.infoText}>
              {(() => {
                const min =
                  typeof profile.hourlyRateMin === 'number' ? `${profile.hourlyRateMin} RUB` : null;
                const max =
                  typeof profile.hourlyRateMax === 'number' ? `${profile.hourlyRateMax} RUB` : null;
                if (min && max && profile.hourlyRateMin !== profile.hourlyRateMax)
                  return `${min} – ${max}`;
                return min ?? max;
              })()}
            </Text>
          </View>
        )}

        {profile.availableFromDate && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('baristaSetup.fieldAvailableFrom')}</Text>
            <Text style={styles.infoText}>
              {new Date(profile.availableFromDate).toLocaleDateString(
                i18n.language === 'ru' ? 'ru-RU' : 'en-US',
                { year: 'numeric', month: 'long', day: 'numeric' }
              )}
            </Text>
          </View>
        )}

        {profile.workloadTypes.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('baristaSetup.fieldWorkloadTypes')}</Text>
            <View style={styles.chipsContainer}>
              {profile.workloadTypes.map(workload => (
                <View key={workload} style={styles.chip}>
                  <Text style={styles.chipText}>{t(`workloadType.${workload}`)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {profile.availableDays.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('baristaSetup.fieldAvailableDays')}</Text>
            <View style={styles.dayRow}>
              {DAYS_OF_WEEK.map(day => {
                const selected = profile.availableDays.includes(day);
                return (
                  <View key={day} style={[styles.dayChip, selected && styles.dayChipSelected]}>
                    <Text style={[styles.dayChipText, selected && styles.dayChipTextSelected]}>
                      {t(`dayOfWeek.${day}`)}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {profile.preferredSchedulePatterns.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('baristaSetup.fieldSchedulePatterns')}</Text>
            <View style={styles.chipsContainer}>
              {profile.preferredSchedulePatterns.map(pattern => (
                <View key={pattern} style={styles.chip}>
                  <Text style={styles.chipText}>{pattern}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {profile.portfolioPhotos.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('viewBarista.portfolio')}</Text>
            <View style={styles.portfolioGrid}>
              {profile.portfolioPhotos.map((photo, index) => (
                <TouchableOpacity
                  key={index}
                  onPress={() => openViewer(profile.portfolioPhotos, index)}
                  accessibilityLabel={t('viewBarista.viewPortfolioPhotoA11y', {
                    index: index + 1,
                  })}>
                  <FastImage
                    source={{ uri: transformedImageUrl(photo, 100) }}
                    style={styles.portfolioPhoto}
                  />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {currentUser?.accountType === 'business' && profile.isActivelyLooking && (
          <View style={styles.messageButtonContainer}>
            <TouchableOpacity
              style={styles.messageButton}
              onPress={handleOfferJob}
              accessibilityRole="button"
              activeOpacity={0.7}>
              <TutorialAnchor
                tutorialKey="barista.offer"
                scrollRef={scrollRef}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
              <Text style={styles.messageButtonText}>{t('viewBarista.offerJob')}</Text>
            </TouchableOpacity>
            {offerableJobsState === 'no_jobs' && (
              <Text style={styles.offerJobHint}>{t('viewBarista.offerJobCreateFirst')}</Text>
            )}
          </View>
        )}
      </ScrollView>

      <FullscreenImageViewer
        visible={viewerVisible}
        photos={viewerPhotos}
        initialIndex={viewerIndex}
        onClose={() => setViewerVisible(false)}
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    padding: 20,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  avatarContainer: {
    marginRight: 16,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  avatarPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitials: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.onPrimary,
  },
  headerInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  name: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.text,
  },
  city: {
    fontSize: 16,
    color: colors.textSecondary,
    marginTop: 4,
  },
  experience: {
    fontSize: 14,
    color: colors.primary,
    marginTop: 8,
    fontWeight: '600',
  },
  aggregateRow: {
    marginTop: 8,
  },
  reviewsLink: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    marginTop: 12,
  },
  reviewsLinkLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  reviewsLinkChevron: {
    fontSize: 22,
    color: colors.textSecondary,
  },
  reportInlineSlot: {
    marginTop: 6,
    marginLeft: -8,
    alignSelf: 'flex-start',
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
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 12,
  },
  bioText: {
    fontSize: 16,
    color: colors.text,
    lineHeight: 24,
  },
  infoText: {
    fontSize: 16,
    color: colors.text,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  chipText: {
    fontSize: 14,
    color: colors.onPrimary,
    fontWeight: '500',
  },
  dayRow: {
    flexDirection: 'row',
    gap: 4,
  },
  dayChip: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 2,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  dayChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dayChipText: {
    fontSize: 13,
    color: colors.text,
  },
  dayChipTextSelected: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
  certificationItem: {
    fontSize: 15,
    color: colors.text,
    paddingVertical: 4,
  },
  medBookBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 4,
  },
  medBookBadgeText: {
    fontSize: 13,
    fontWeight: '600',
  },
  workExpHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  workExpTotal: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  workExpRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  workExpTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  workExpRange: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  workExpDescription: {
    fontSize: 14,
    color: colors.text,
    marginTop: 4,
  },
  portfolioGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  portfolioPhoto: {
    width: 100,
    height: 100,
    borderRadius: 12,
  },
  messageButtonContainer: {
    paddingHorizontal: 20,
    marginTop: 16,
  },
  messageButton: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.onPrimary,
  },
  offerJobHint: {
    marginTop: 8,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  reliabilityRow: {
    marginTop: 6,
  },
  reliabilityText: {
    fontSize: 13,
    color: colors.textSecondary,
  },
}));
