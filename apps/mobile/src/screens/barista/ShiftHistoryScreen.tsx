import React, { useState, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, SafeAreaView, FlatList, RefreshControl, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ApplicationService,
  type CompletedShiftEntry,
} from '@bystrobarista/core/services/ApplicationService';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { isPermanentApplication } from '@bystrobarista/core/utils/employment';
import { StarRow } from '../../components/StarRow';
import { ReviewModal } from '../../components/ReviewModal';
import { Skeleton } from '../../components/Skeleton';
import type { ApplicationId, UserId } from '@bystrobarista/core/types/ids';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type ShiftHistoryStackParamList = {
  ShiftHistory: undefined;
  ApplicationDetails: { application: CompletedShiftEntry };
};

type Props = {
  navigation: NativeStackNavigationProp<ShiftHistoryStackParamList, 'ShiftHistory'>;
};

const formatShortDate = (iso: string, locale: string): string =>
  new Date(iso).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: '2-digit' });

const formatRange = (
  startIso: string | undefined,
  endIso: string | undefined,
  locale: string
): string => {
  if (!startIso) return '';
  if (!endIso || endIso === startIso) return formatShortDate(startIso, locale);
  return `${formatShortDate(startIso, locale)} → ${formatShortDate(endIso, locale)}`;
};

const ShiftHistoryCard = React.memo<{
  entry: CompletedShiftEntry;
  onPress: (entry: CompletedShiftEntry) => void;
  onRateBusiness: (entry: CompletedShiftEntry) => void;
}>(({ entry, onPress, onRateBusiness }) => {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const locale = i18n.language === 'ru' ? 'ru-RU' : 'en-US';
  const handlePress = useCallback(() => onPress(entry), [onPress, entry]);
  const handleRate = useCallback(() => onRateBusiness(entry), [onRateBusiness, entry]);

  const businessName = entry.job?.businessName ?? '';
  const branchName = entry.job?.branchName;
  const metro = entry.job?.metroStation;
  const shiftDetails = entry.job?.shiftDetails;
  const isPermanent = isPermanentApplication(entry);
  const periodStart = entry.employment?.startDate ?? shiftDetails?.startDate;
  const periodEnd = entry.employment?.endedAt ?? entry.completedAt;
  const range = isPermanent
    ? t('employment.period', {
        start: periodStart ? formatShortDate(periodStart, locale) : '',
        end: formatShortDate(periodEnd, locale),
      })
    : shiftDetails?.kind === 'temporary'
      ? formatRange(shiftDetails.startDate, shiftDetails.endDate, locale)
      : '';

  const canRate = !entry.baristaReview && Boolean(entry.job?.businessOwnerId);

  return (
    <TouchableOpacity style={styles.card} onPress={handlePress} activeOpacity={0.7}>
      <View style={styles.headerRow}>
        <Text style={styles.businessName} numberOfLines={1}>
          {businessName}
        </Text>
        <Text style={styles.hours}>
          {isPermanent
            ? t('employment.historyLabel')
            : t('shiftHistory.hours', { hours: entry.hoursWorked })}
        </Text>
      </View>

      {(branchName || metro) && (
        <Text style={styles.subtitle}>
          {branchName}
          {branchName && metro ? ' · ' : ''}
          {metro}
        </Text>
      )}

      <Text style={styles.range}>{range}</Text>

      <View style={styles.reviewRow}>
        {entry.businessReview ? (
          <StarRow rating={entry.businessReview.rating} size={16} />
        ) : (
          <Text style={styles.noReview}>{t('shiftHistory.noReviewLeft')}</Text>
        )}
      </View>

      {entry.baristaReview ? (
        <View style={styles.ownReviewRow}>
          <Text style={styles.ownReviewLabel}>
            {t('shiftHistory.yourReview', { defaultValue: 'Ваш отзыв:' })}
          </Text>
          <StarRow rating={entry.baristaReview.rating} size={14} />
        </View>
      ) : canRate ? (
        <TouchableOpacity style={styles.rateButton} onPress={handleRate} activeOpacity={0.7}>
          <Text style={styles.rateButtonText}>
            {t('shiftHistory.rateBusiness', { defaultValue: 'Оценить бизнес' })}
          </Text>
        </TouchableOpacity>
      ) : null}
    </TouchableOpacity>
  );
});

export const ShiftHistoryScreen: React.FC<Props> = ({ navigation }) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const userId = useAuthStore(s => s.user?.id) as UserId | undefined;
  const [entries, setEntries] = useState<CompletedShiftEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{
    applicationId: ApplicationId;
    rateeId: UserId;
  } | null>(null);

  const loadEntries = useCallback(async () => {
    if (!userId) {
      setIsLoading(false);
      return;
    }
    try {
      const data = await ApplicationService.getCompletedApplicationsByBarista(userId);
      setEntries(data);
    } catch (error) {
      console.error('Error loading shift history:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      loadEntries();
    }, [loadEntries])
  );

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await loadEntries();
  }, [loadEntries]);

  const handleEntryPress = useCallback(
    (entry: CompletedShiftEntry) => {
      navigation.navigate('ApplicationDetails', { application: entry });
    },
    [navigation]
  );

  const handleRateBusiness = useCallback((entry: CompletedShiftEntry) => {
    const ownerId = entry.job?.businessOwnerId;
    if (!ownerId) return;
    setReviewTarget({
      applicationId: entry.id as ApplicationId,
      rateeId: ownerId as UserId,
    });
  }, []);

  const renderEntry = useCallback(
    ({ item }: { item: CompletedShiftEntry }) => (
      <ShiftHistoryCard
        entry={item}
        onPress={handleEntryPress}
        onRateBusiness={handleRateBusiness}
      />
    ),
    [handleEntryPress, handleRateBusiness]
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>{t('shiftHistory.empty')}</Text>
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.skeletonList}>
          {Array.from({ length: 4 }).map((_, i) => (
            <View key={i} style={styles.skeletonCard}>
              <Skeleton width="65%" height={16} />
              <Skeleton width="45%" height={13} style={styles.skeletonGap} />
              <Skeleton width="35%" height={13} style={styles.skeletonGap} />
            </View>
          ))}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={entries}
        keyExtractor={item => item.id}
        renderItem={renderEntry}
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

      {reviewTarget && (
        <ReviewModal
          visible
          applicationId={reviewTarget.applicationId}
          raterRole="barista"
          rateeId={reviewTarget.rateeId}
          onSubmitted={() => {
            setReviewTarget(null);
            loadEntries();
          }}
          onSkip={() => setReviewTarget(null)}
        />
      )}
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  businessName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    flex: 1,
    marginRight: 8,
  },
  hours: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  range: {
    fontSize: 14,
    color: colors.text,
    marginBottom: 8,
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  noReview: {
    fontSize: 14,
    color: colors.textSecondary,
    fontStyle: 'italic',
  },
  ownReviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  ownReviewLabel: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  rateButton: {
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
  },
  rateButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
}));
