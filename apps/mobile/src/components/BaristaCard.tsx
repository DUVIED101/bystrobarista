import React, { useCallback } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import FastImage from 'react-native-fast-image';
import { useTranslation } from 'react-i18next';
import { transformedImageUrl } from '../utils/imageTransform';
import type { TFunction } from 'i18next';
import type { BaristaProfile } from '@bystrobarista/core/types/baristaProfile';
import type { UserReviewAggregate } from '@bystrobarista/core/types/review';
import { getInitials } from '../utils/getInitials';
import { getCityLabel, isCityCode } from '@bystrobarista/core/types/city';
import {
  summarizeBaristaPreferences,
  type BaristaCardSchedule,
} from '@bystrobarista/core/utils/baristaCardSummary';
import { StarRow } from './StarRow';
import { makeStyles } from '../theme/ThemeContext';

type BaristaCardProps = {
  profile: BaristaProfile;
  onPress?: (userId: string) => void;
  reviewAggregate?: UserReviewAggregate;
};

const formatRate = (amount: number, locale: string): string => `₽${amount.toLocaleString(locale)}`;

const getHourlyRateText = (
  min: number | null | undefined,
  max: number | null | undefined,
  t: TFunction,
  locale: string
): string | undefined => {
  if (min != null && max != null && min !== max) {
    return t('barista.hourlyRange', {
      min: formatRate(min, locale),
      max: formatRate(max, locale),
    });
  }
  const single = min ?? max;
  if (single != null) {
    return t('barista.hourlySingle', {
      amount: formatRate(single, locale),
      defaultValue: '{{amount}}/час',
    });
  }
  return undefined;
};

const getScheduleText = (schedule: BaristaCardSchedule, t: TFunction): string =>
  schedule.kind === 'pattern'
    ? t('barista.schedulePattern', { pattern: schedule.pattern })
    : t('barista.daysPerWeek', { count: schedule.count });

export const BaristaCard = React.memo<BaristaCardProps>(({ profile, onPress, reviewAggregate }) => {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const locale = i18n.language === 'ru' ? 'ru-RU' : 'en-US';
  const {
    userId,
    firstName,
    lastName,
    city,
    avatarUrl,
    yearsOfExperience,
    equipmentExperience,
    hourlyRateMin,
    hourlyRateMax,
    profileCompleteness,
  } = profile;

  const visibleEquipment = equipmentExperience.slice(0, 3);
  const remainingEquipmentCount = equipmentExperience.length - 3;
  const hourlyRateText = getHourlyRateText(hourlyRateMin, hourlyRateMax, t, locale);
  const preferences = summarizeBaristaPreferences(profile);
  const scheduleText = preferences.schedule && getScheduleText(preferences.schedule, t);
  const clampedCompleteness = Math.max(0, Math.min(100, profileCompleteness));

  const handlePress = useCallback(() => {
    if (onPress) onPress(userId);
  }, [onPress, userId]);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={handlePress}
      activeOpacity={0.7}
      disabled={!onPress}>
      <View style={styles.headerRow}>
        {avatarUrl ? (
          <FastImage source={{ uri: transformedImageUrl(avatarUrl, 80) }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarInitials}>{getInitials(firstName, lastName)}</Text>
          </View>
        )}
        <View style={styles.headerText}>
          <Text style={styles.title}>
            {firstName} {lastName}
          </Text>
          <Text style={styles.subtitle}>
            {isCityCode(city) ? getCityLabel(city, i18n.language) : city}
          </Text>
          <View style={styles.ratingRow}>
            {reviewAggregate && reviewAggregate.reviewCount > 0 ? (
              <StarRow
                rating={reviewAggregate.averageRating}
                count={reviewAggregate.reviewCount}
                showValue
                size={13}
              />
            ) : (
              <Text style={styles.noRating}>{t('reviews.noRatingsShort')}</Text>
            )}
          </View>
        </View>
      </View>

      {typeof yearsOfExperience === 'number' && (
        <View style={styles.experienceRow}>
          <Text style={styles.experienceText}>
            {t('barista.experienceYears', { count: yearsOfExperience })}
          </Text>
        </View>
      )}

      {equipmentExperience.length > 0 && (
        <View style={styles.equipmentRow}>
          {visibleEquipment.map((equipment, index) => (
            <View key={index} style={styles.equipmentChip}>
              <Text style={styles.equipmentText}>{equipment}</Text>
            </View>
          ))}
          {remainingEquipmentCount > 0 && (
            <View style={styles.equipmentChip}>
              <Text style={styles.equipmentText}>+{remainingEquipmentCount}</Text>
            </View>
          )}
        </View>
      )}

      {(hourlyRateText || preferences.workload || scheduleText) && (
        <View style={styles.rateRow}>
          {hourlyRateText && <Text style={styles.rateText}>{hourlyRateText}</Text>}
          {preferences.workload && (
            <View style={styles.preferenceChip}>
              <Text style={styles.preferenceText}>
                {t(`workloadType.${preferences.workload}`)}
                {preferences.extraWorkloadCount > 0 && ` +${preferences.extraWorkloadCount}`}
              </Text>
            </View>
          )}
          {scheduleText && (
            <View style={styles.preferenceChip}>
              <Text style={styles.preferenceText}>{scheduleText}</Text>
            </View>
          )}
        </View>
      )}

      <View style={styles.completenessContainer}>
        <View style={styles.completenessTrack}>
          <View style={[styles.completenessFill, { width: `${clampedCompleteness}%` }]} />
        </View>
        <Text style={styles.completenessLabel}>
          {t('barista.profileCompleteness', { percent: clampedCompleteness })}
        </Text>
      </View>
    </TouchableOpacity>
  );
});

const useStyles = makeStyles(colors => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginRight: 12,
  },
  avatarFallback: {
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.onPrimary,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  ratingRow: {
    marginTop: 6,
  },
  noRating: {
    fontSize: 12,
    color: colors.textSecondary,
    fontStyle: 'italic',
  },
  experienceRow: {
    marginBottom: 8,
  },
  experienceText: {
    fontSize: 14,
    color: colors.text,
  },
  equipmentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 8,
  },
  equipmentChip: {
    backgroundColor: colors.backgroundSecondary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginRight: 6,
    marginBottom: 4,
  },
  equipmentText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  rateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  preferenceChip: {
    borderWidth: 1,
    borderColor: colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  preferenceText: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.primary,
  },
  rateText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.primary,
  },
  completenessContainer: {
    marginTop: 4,
  },
  completenessTrack: {
    height: 4,
    backgroundColor: colors.backgroundSecondary,
    borderRadius: 2,
    overflow: 'hidden',
  },
  completenessFill: {
    height: '100%',
    backgroundColor: colors.primary,
  },
  completenessLabel: {
    marginTop: 4,
    fontSize: 12,
    color: colors.textSecondary,
  },
}));
