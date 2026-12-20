import React, { useState, useCallback } from 'react';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import {
  View,
  Text,
  SafeAreaView,
  FlatList,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { ReviewService } from '@bystrobarista/core/services/ReviewService';
import { StarRow } from '../../components/StarRow';
import { ReviewListRow } from '../../components/ReviewListRow';
import type { ApplicationReview, UserReviewAggregate } from '@bystrobarista/core/types/review';
import type { UserId } from '@bystrobarista/core/types/ids';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type UserReviewsRoute = RouteProp<{ UserReviews: { userId: string } }, 'UserReviews'>;

export const UserReviewsScreen: React.FC = () => {
  const route = useRoute<UserReviewsRoute>();
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const userId = route.params.userId as UserId;
  const [aggregate, setAggregate] = useState<UserReviewAggregate | null>(null);
  const [reviews, setReviews] = useState<ApplicationReview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [aggData, listData] = await Promise.all([
        ReviewService.getAggregateForUser(userId),
        ReviewService.getReviewsForUser(userId),
      ]);
      setAggregate(aggData);
      setReviews(listData);
    } catch (error) {
      console.error('Error loading user reviews:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await load();
  }, [load]);

  const renderRow = useCallback(
    ({ item }: { item: ApplicationReview }) => <ReviewListRow review={item} />,
    []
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
      <View style={styles.headerCard}>
        {aggregate && aggregate.reviewCount > 0 ? (
          <StarRow
            rating={aggregate.averageRating}
            count={aggregate.reviewCount}
            showValue
            size={22}
          />
        ) : (
          <Text style={styles.emptyHeader}>{t('reviews.noRatingsShort')}</Text>
        )}
      </View>

      <FlatList
        data={reviews}
        renderItem={renderRow}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={<Text style={styles.empty}>{t('reviews.empty')}</Text>}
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
  headerCard: {
    padding: 20,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    alignItems: 'center',
  },
  emptyHeader: {
    fontSize: 16,
    color: colors.textSecondary,
  },
  listContent: {
    padding: 16,
  },
  empty: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: 60,
  },
}));
