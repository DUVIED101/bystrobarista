import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, FlatList, RefreshControl, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  BaristaSearchService,
  BARISTA_SEARCH_PAGE_SIZE,
} from '@bystrobarista/core/services/BaristaSearchService';
import { BusinessService } from '@bystrobarista/core/services/BusinessService';
import { ReviewService } from '@bystrobarista/core/services/ReviewService';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { useNotificationFeedStore } from '../../stores/notificationFeedStore';
import { BaristaCard } from '../../components/BaristaCard';
import { BaristaFilterBar } from '../../components/BaristaFilterBar';
import { ScreenHeaderWithActions } from '../../components/ScreenHeaderWithActions';
import { ResponsiveContainer } from '../../components/ResponsiveContainer';
import { Skeleton } from '../../components/Skeleton';
import type { BaristaProfile, BaristaFilters } from '@bystrobarista/core/types/baristaProfile';
import type { CityCode } from '@bystrobarista/core/types/city';
import type { UserId } from '@bystrobarista/core/types/ids';
import type { UserReviewAggregate } from '@bystrobarista/core/types/review';
import type { BusinessSearchStackParamList } from '../../navigation/BusinessSearchStack';
import { TutorialAnchor } from '../../components/tutorial/TutorialAnchor';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type Props = {
  navigation: NativeStackNavigationProp<BusinessSearchStackParamList, 'BaristaFeed'>;
};

const BaristaCardItem = React.memo<{
  profile: BaristaProfile;
  onPressUserId: (userId: string) => void;
  reviewAggregate?: UserReviewAggregate;
}>(({ profile, onPressUserId, reviewAggregate }) => (
  <BaristaCard profile={profile} onPress={onPressUserId} reviewAggregate={reviewAggregate} />
));

export const BaristaFeedScreen: React.FC<Props> = ({ navigation }) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const userId = useAuthStore(s => s.user?.id);
  const unreadCount = useNotificationFeedStore(s => s.unreadCount);
  const [baristas, setBaristas] = useState<BaristaProfile[]>([]);
  const [aggregates, setAggregates] = useState<Map<UserId, UserReviewAggregate>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [filters, setFilters] = useState<BaristaFilters>({});
  const [branchMetroStations, setBranchMetroStations] = useState<string[]>([]);
  const [branchCities, setBranchCities] = useState<CityCode[]>([]);
  const pageRef = useRef(0);
  const inFlightRef = useRef(false);

  useEffect(() => {
    loadBranchMetroStations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    loadBaristas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const loadBranchMetroStations = async () => {
    const currentUserId = useAuthStore.getState().user?.id;
    if (!currentUserId) return;

    try {
      const business = await BusinessService.getBusinessByOwnerId(currentUserId);
      if (!business) return;

      const branches = await BusinessService.getBranches(business.id);
      const stations = branches
        .map(b => b.metroStation)
        .filter((s): s is string => typeof s === 'string' && s.length > 0);
      setBranchMetroStations(Array.from(new Set(stations)));
      const cities = branches.map(b => b.city).filter((c): c is CityCode => !!c);
      setBranchCities(Array.from(new Set(cities)));
    } catch (error) {
      console.error('Error loading branch metro stations:', error);
    }
  };

  const loadBaristas = async (reset = true) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    const page = reset ? 0 : pageRef.current + 1;
    try {
      const results = await BaristaSearchService.searchBaristas(filters, page);
      pageRef.current = page;
      setHasMore(results.length === BARISTA_SEARCH_PAGE_SIZE);
      setBaristas(prev => (reset ? results : [...prev, ...results]));
      const userIds = results.map(p => p.userId as UserId);
      if (userIds.length > 0) {
        const aggMap = await ReviewService.getAggregatesForUsers(userIds);
        setAggregates(prev => (reset ? aggMap : new Map([...prev, ...aggMap])));
      } else if (reset) {
        setAggregates(new Map());
      }
    } catch (error) {
      console.error('Error loading baristas:', error);
      Alert.alert(t('baristaFeed.loadFailedTitle'), t('baristaFeed.loadFailedBody'));
    } finally {
      inFlightRef.current = false;
      setIsLoading(false);
      setIsRefreshing(false);
      setIsLoadingMore(false);
    }
  };

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await loadBaristas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const handleLoadMore = useCallback(() => {
    if (!hasMore || inFlightRef.current || isLoading || isRefreshing) return;
    setIsLoadingMore(true);
    loadBaristas(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMore, isLoading, isRefreshing, filters]);

  const handleFilterChange = useCallback((newFilters: BaristaFilters) => {
    setFilters(newFilters);
  }, []);

  const handleBaristaPress = useCallback(
    (baristaUserId: string) => {
      navigation.navigate('ViewBaristaProfile', { baristaId: baristaUserId });
    },
    [navigation]
  );

  const renderBarista = useCallback(
    ({ item, index }: { item: BaristaProfile; index: number }) => {
      const card = (
        <BaristaCardItem
          profile={item}
          onPressUserId={handleBaristaPress}
          reviewAggregate={aggregates.get(item.userId as UserId)}
        />
      );
      return index === 0 ? (
        <TutorialAnchor tutorialKey="baristas.firstCard">{card}</TutorialAnchor>
      ) : (
        card
      );
    },
    [handleBaristaPress, aggregates]
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>{t('baristaFeed.empty')}</Text>
      <Text style={styles.emptySubtext}>{t('baristaFeed.emptyHint')}</Text>
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <ResponsiveContainer maxWidth={720}>
          <View style={styles.listContent}>
            {Array.from({ length: 4 }).map((_, i) => (
              <View key={i} style={styles.skeletonCard}>
                <View style={styles.skeletonRow}>
                  <Skeleton width={56} height={56} borderRadius={28} />
                  <View style={styles.skeletonRowText}>
                    <Skeleton width="65%" height={16} />
                    <Skeleton width="45%" height={13} style={styles.skeletonGap} />
                  </View>
                </View>
                <Skeleton width="80%" height={13} style={styles.skeletonGap} />
              </View>
            ))}
          </View>
        </ResponsiveContainer>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ResponsiveContainer maxWidth={720}>
        <ScreenHeaderWithActions
          title={t('baristaFeed.title')}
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

        <TutorialAnchor tutorialKey="baristas.filters">
          <BaristaFilterBar
            onFilterChange={handleFilterChange}
            currentFilters={filters}
            branchMetroStations={branchMetroStations}
            branchCities={branchCities}
          />
        </TutorialAnchor>

        <FlatList
          data={baristas}
          renderItem={renderBarista}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={renderEmpty}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            isLoadingMore ? (
              <ActivityIndicator style={styles.footerLoader} color={colors.primary} />
            ) : null
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }
        />
      </ResponsiveContainer>
    </SafeAreaView>
  );
};

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  skeletonCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 12,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  skeletonRowText: {
    flex: 1,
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
  footerLoader: {
    paddingVertical: 16,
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
}));
