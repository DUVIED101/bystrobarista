import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import type { ChatsStackParamList } from './ChatsStack';
import { useThemeColors } from '../theme/ThemeContext';

const Stack = createNativeStackNavigator<ChatsStackParamList>();

export const ChatsStackTablet: React.FC = () => {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <Stack.Navigator
      initialRouteName="ConversationsList"
      screenOptions={{
        headerShown: true,
        headerBackTitleVisible: false,
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
      }}>
      <Stack.Screen
        name="ConversationsList"
        getComponent={() => require('../screens/_tablet/ChatsTabletScreen').ChatsTabletScreen}
        options={{ headerShown: false, title: t('nav.chat') }}
      />
      <Stack.Screen
        name="Chat"
        getComponent={() => require('../screens/chat/ChatScreen').ChatScreen}
        options={{ title: t('nav.chat') }}
      />
      <Stack.Screen
        name="NotificationFeed"
        getComponent={() =>
          require('../screens/notifications/NotificationFeedScreen').NotificationFeedScreen
        }
        options={{ title: t('notifications.feed.title'), headerShown: false }}
      />
      <Stack.Screen
        name="ViewBaristaProfile"
        getComponent={() =>
          require('../screens/business/ViewBaristaProfileScreen').ViewBaristaProfileScreen
        }
        options={{ title: t('nav.viewBaristaProfile') }}
      />
      <Stack.Screen
        name="BusinessPublicProfile"
        getComponent={() =>
          require('../screens/barista/BusinessPublicProfileScreen').BusinessPublicProfileScreen
        }
        options={{ title: t('nav.businessPublicProfile') }}
      />
      <Stack.Screen
        name="BusinessJobs"
        getComponent={() => require('../screens/barista/BusinessJobsScreen').BusinessJobsScreen}
        options={{ title: t('nav.businessJobs') }}
      />
      <Stack.Screen
        name="UserReviews"
        getComponent={() => require('../screens/shared/UserReviewsScreen').UserReviewsScreen}
        options={{ title: t('nav.userReviews') }}
      />
    </Stack.Navigator>
  );
};
