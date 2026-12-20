import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { StarRow } from './StarRow';
import { BranchPhotoGallery } from './BranchPhotoGallery';
import { ReportButton } from './ReportButton';
import type { Job, WeekdayKey } from '@bystrobarista/core/types/job';
import type { UserReviewAggregate } from '@bystrobarista/core/types/review';
import { makeStyles, useThemeColors } from '../theme/ThemeContext';

type Props = {
  job: Job;
  ownerAggregate?: UserReviewAggregate | null;
  businessReliability?: { disputes30d: number; reliabilityScore: number } | null;
  distance?: number | null;
  onPhotoPress?: (index: number) => void;
  onBusinessPress?: () => void;
  // Hide the "Пожаловаться" link when the viewer is the job's owner. Default
  // false — only the business-side detail screen sets it true.
  isOwnJob?: boolean;
};

const formatWeekdayKeys = (days: readonly WeekdayKey[], t: TFunction): string =>
  days.map(d => t(`createJob.weekdays.${d}`)).join(', ');

const formatRecurringDays = (days: string[], locale: 'ru-RU' | 'en-US'): string => {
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
  return days.map(day => dayMap[day] || day).join(', ');
};

export const JobDetailsContent: React.FC<Props> = ({
  job,
  ownerAggregate,
  businessReliability,
  distance,
  onPhotoPress,
  onBusinessPress,
  isOwnJob = false,
}) => {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const locale = i18n.language === 'ru' ? 'ru-RU' : 'en-US';

  const formatDistance = (meters: number | null | undefined): string => {
    if (!meters) return '';
    if (meters < 1000) {
      return t('jobDetails.metersAway', {
        m: Math.round(meters),
        defaultValue: '{{m}} м',
      });
    }
    return t('jobDetails.kilometersAway', {
      km: (meters / 1000).toFixed(1),
      defaultValue: '{{km}} км',
    });
  };

  const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    return date.toLocaleDateString(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.title}>{job.title}</Text>
        <View style={styles.businessInfo}>
          {onBusinessPress ? (
            <TouchableOpacity
              style={styles.businessNameRow}
              onPress={onBusinessPress}
              activeOpacity={0.7}
              accessibilityRole="link"
              accessibilityLabel={t('jobDetails.viewBusinessProfile', {
                defaultValue: 'Открыть профиль бизнеса',
              })}>
              <Text style={styles.businessNameLink}>{job.businessName}</Text>
              <MaterialCommunityIcons
                name="chevron-right"
                size={18}
                color={colors.primary}
                style={styles.businessNameChevron}
              />
            </TouchableOpacity>
          ) : (
            <Text style={styles.businessName}>{job.businessName}</Text>
          )}
          {job.branchName && <Text style={styles.branchName}>{job.branchName}</Text>}
          {ownerAggregate && ownerAggregate.reviewCount > 0 && (
            <StarRow
              rating={ownerAggregate.averageRating}
              count={ownerAggregate.reviewCount}
              showValue
              size={13}
            />
          )}
          {businessReliability && (
            <Text style={styles.reliabilityText}>
              {t('reliability.sectionTitle')}: {businessReliability.reliabilityScore.toFixed(1)}/5
              {businessReliability.disputes30d > 0
                ? ` · ${t('reliability.incidents', { count: businessReliability.disputes30d })}`
                : ''}
            </Text>
          )}
          {job.tags && job.tags.length > 0 && (
            <View style={styles.tagBadgeRow}>
              {job.tags.map(tag => {
                const isUrgent = tag === 'urgent';
                return (
                  <View key={tag} style={[styles.tagBadge, isUrgent && styles.tagBadgeUrgent]}>
                    <Text style={[styles.tagBadgeText, isUrgent && styles.tagBadgeTextUrgent]}>
                      {t(`createJob.tags.${tag}`, { defaultValue: tag })}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </View>

      {job.branchPhotos && job.branchPhotos.length > 0 && (
        <View style={styles.section}>
          <BranchPhotoGallery photos={job.branchPhotos} onPhotoPress={onPhotoPress} />
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          {t('jobDetails.location', { defaultValue: 'Расположение' })}
        </Text>
        <Text style={styles.address}>{job.location.address}</Text>
        {job.metroStation && (
          <View style={styles.metroContainer}>
            <Text style={styles.metroLabel}>
              {t('jobDetails.metroLabel', { defaultValue: 'Метро:' })}
            </Text>
            <Text style={styles.metroStation}>{job.metroStation}</Text>
          </View>
        )}
        {distance != null && (
          <Text style={styles.distance}>
            {t('jobDetails.distanceFromYou', {
              distance: formatDistance(distance),
              defaultValue: '{{distance}} от вас',
            })}
          </Text>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          {t('jobDetails.shiftDetails', { defaultValue: 'Детали смены' })}
        </Text>
        {job.shiftDetails.kind === 'permanent' ? (
          <>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{t('jobDetails.startDatePermanent')}</Text>
              <Text style={styles.detailValue}>
                {job.shiftDetails.startDate
                  ? formatDate(job.shiftDetails.startDate)
                  : t('jobDetails.startDateUnspecified')}
              </Text>
            </View>
            {typeof job.shiftDetails.hoursPerWeek === 'number' && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>{t('jobDetails.hoursPerWeek')}</Text>
                <Text style={styles.detailValue}>{job.shiftDetails.hoursPerWeek}</Text>
              </View>
            )}
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{t('jobDetails.preferredDays')}</Text>
              <Text style={styles.detailValue}>
                {job.shiftDetails.preferredDays && job.shiftDetails.preferredDays.length > 0
                  ? formatWeekdayKeys(job.shiftDetails.preferredDays, t)
                  : t('jobDetails.anyDay')}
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
              <Text style={styles.detailLabel}>
                {t('jobDetails.date', { defaultValue: 'Дата:' })}
              </Text>
              <Text style={styles.detailValue}>
                {job.shiftDetails.startDate ? formatDate(job.shiftDetails.startDate) : '—'}
              </Text>
            </View>
            {job.shiftDetails.endDate && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>
                  {t('jobDetails.endDate', { defaultValue: 'Дата окончания:' })}
                </Text>
                <Text style={styles.detailValue}>{formatDate(job.shiftDetails.endDate)}</Text>
              </View>
            )}
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                {t('jobDetails.time', { defaultValue: 'Время:' })}
              </Text>
              <Text style={styles.detailValue}>
                {job.shiftDetails.startTime} - {job.shiftDetails.endTime}
              </Text>
            </View>
            {job.shiftDetails.isRecurring && job.shiftDetails.recurringDays && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>
                  {t('jobDetails.recurring', { defaultValue: 'Повторяется:' })}
                </Text>
                <Text style={styles.detailValue}>
                  {formatRecurringDays(job.shiftDetails.recurringDays, locale)}
                </Text>
              </View>
            )}
          </>
        )}
        {job.shiftDetails.customSchedulePatterns &&
          job.shiftDetails.customSchedulePatterns.length > 0 && (
            <View style={styles.scheduleChipsBlock}>
              <Text style={styles.detailLabel}>
                {t('jobDetails.customSchedule', { defaultValue: 'Варианты графика:' })}
              </Text>
              <View style={styles.scheduleChipsRow}>
                {job.shiftDetails.customSchedulePatterns.map((pattern, idx) => (
                  <View key={`${pattern}-${idx}`} style={styles.scheduleChip}>
                    <Text style={styles.scheduleChipText}>{pattern}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          {t('jobDetails.compensation', { defaultValue: 'Оплата' })}
        </Text>
        <Text style={styles.compensationAmount}>
          {job.compensation.amount.toLocaleString(locale)} ₽
        </Text>
        <Text style={styles.compensationType}>
          {job.compensation.type === 'hourly'
            ? t('jobDetails.perHour', { defaultValue: 'за час' })
            : job.compensation.type === 'daily'
              ? t('jobDetails.perDay', { defaultValue: 'за день' })
              : t('jobDetails.fixed', { defaultValue: 'фиксированная оплата' })}
        </Text>
        {typeof job.compensation.salesBonusPercent === 'number' && (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{t('jobDetails.salesBonus')}</Text>
            <Text style={styles.detailValue}>
              {t('jobDetails.salesBonusValue', {
                percent: job.compensation.salesBonusPercent,
              })}
            </Text>
          </View>
        )}
      </View>

      {job.description && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {t('jobDetails.description', { defaultValue: 'Описание' })}
          </Text>
          <Text style={styles.description}>{job.description}</Text>
        </View>
      )}

      {job.requirements && job.requirements.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {t('jobDetails.requirements', { defaultValue: 'Требования' })}
          </Text>
          {job.requirements.map((req, index) => (
            <Text key={index} style={styles.bulletItem}>
              • {req}
            </Text>
          ))}
        </View>
      )}

      {job.requiredEquipmentExperience && job.requiredEquipmentExperience.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {t('jobDetails.requiredEquipment', {
              defaultValue: 'Требуемый опыт работы с оборудованием',
            })}
          </Text>
          {job.requiredEquipmentExperience.map((equipment, index) => (
            <Text key={index} style={styles.bulletItem}>
              • {equipment}
            </Text>
          ))}
        </View>
      )}

      <View style={styles.section}>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>
            {t('jobDetails.jobType', { defaultValue: 'Тип занятости:' })}
          </Text>
          <Text style={styles.detailValue}>
            {job.jobType === 'temporary'
              ? t('jobDetails.jobTypeTemporary', { defaultValue: 'Временная' })
              : t('jobDetails.jobTypePermanent', { defaultValue: 'Постоянная' })}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>
            {t('jobDetails.applications', { defaultValue: 'Откликов:' })}
          </Text>
          <Text style={styles.detailValue}>{job.applicationCount}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>
            {t('jobDetails.posted', { defaultValue: 'Опубликовано:' })}
          </Text>
          <Text style={styles.detailValue}>{formatDate(job.postedAt)}</Text>
        </View>
      </View>

      {!isOwnJob && (
        <View style={styles.reportSection}>
          <ReportButton targetType="job" targetId={job.id} variant="icon" />
        </View>
      )}
    </View>
  );
};

const useStyles = makeStyles(colors => ({
  header: {
    backgroundColor: colors.surface,
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 12,
  },
  businessInfo: {
    gap: 4,
  },
  businessName: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
  },
  businessNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  businessNameLink: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.primary,
  },
  businessNameChevron: {
    marginLeft: 2,
  },
  branchName: {
    fontSize: 16,
    color: colors.textSecondary,
  },
  reliabilityText: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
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
  address: {
    fontSize: 16,
    color: colors.text,
    marginBottom: 8,
  },
  metroContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  metroLabel: {
    fontSize: 14,
    color: colors.textSecondary,
    marginRight: 8,
  },
  metroStation: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '600',
  },
  distance: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 8,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  detailLabel: {
    fontSize: 16,
    color: colors.textSecondary,
  },
  detailValue: {
    fontSize: 16,
    color: colors.text,
    fontWeight: '500',
  },
  compensationAmount: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.primary,
    marginBottom: 4,
  },
  compensationType: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  description: {
    fontSize: 16,
    color: colors.text,
    lineHeight: 24,
  },
  reportSection: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  bulletItem: {
    fontSize: 16,
    color: colors.text,
    marginBottom: 8,
    lineHeight: 24,
  },
  tagBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  tagBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tagBadgeUrgent: {
    backgroundColor: colors.error,
    borderColor: colors.error,
  },
  tagBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text,
  },
  tagBadgeTextUrgent: {
    color: colors.onAccent,
  },
  scheduleChipsBlock: {
    marginTop: 8,
  },
  scheduleChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  scheduleChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  scheduleChipText: {
    fontSize: 14,
    color: colors.text,
    fontWeight: '500',
  },
}));
