import React, { useEffect, useLayoutEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Switch, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { NotificationPreferencesService } from '@bystrobarista/core/services/NotificationPreferencesService';
import type { UserId } from '@bystrobarista/core/types/ids';
import type { UpdateNotificationPreferences } from '@bystrobarista/core/types/notificationPreferences';
import { showErrorToast } from '../../stores/errorToastStore';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type PrefKey = keyof UpdateNotificationPreferences;

type PrefsState = {
  newMessage: boolean;
  applicationAccepted: boolean;
  applicationRejected: boolean;
  newApplication: boolean;
  applicationWithdrawn: boolean;
  shiftCancelled: boolean;
  newReview: boolean;
  conversationStarted: boolean;
  jobOfferReceived: boolean;
  jobOfferAccepted: boolean;
  jobOfferDeclined: boolean;
  workCompletionRequested: boolean;
  workCompletionConfirmed: boolean;
  employmentStarted: boolean;
  employmentEnded: boolean;
  newJobNearby: boolean;
  responseReminders: boolean;
  weeklyDigest: boolean;
  productNews: boolean;
};

const DEFAULT_PREFS: PrefsState = {
  newMessage: true,
  applicationAccepted: true,
  applicationRejected: true,
  newApplication: true,
  applicationWithdrawn: true,
  shiftCancelled: true,
  newReview: true,
  conversationStarted: true,
  jobOfferReceived: true,
  jobOfferAccepted: true,
  jobOfferDeclined: true,
  workCompletionRequested: true,
  workCompletionConfirmed: true,
  employmentStarted: true,
  employmentEnded: true,
  newJobNearby: true,
  responseReminders: true,
  weeklyDigest: true,
  productNews: true,
};

type PrefRow = { key: PrefKey; labelKey: string };

const BARISTA_PREF_ROWS: ReadonlyArray<PrefRow> = [
  { key: 'newMessage', labelKey: 'settings.notifications.newMessage' },
  { key: 'conversationStarted', labelKey: 'settings.notifications.conversationStarted' },
  { key: 'jobOfferReceived', labelKey: 'settings.notifications.jobOfferReceived' },
  { key: 'applicationAccepted', labelKey: 'settings.notifications.applicationAccepted' },
  { key: 'applicationRejected', labelKey: 'settings.notifications.applicationRejected' },
  { key: 'workCompletionConfirmed', labelKey: 'settings.notifications.workCompletionConfirmed' },
  { key: 'employmentStarted', labelKey: 'settings.notifications.employmentStarted' },
  { key: 'employmentEnded', labelKey: 'settings.notifications.employmentEnded' },
  { key: 'shiftCancelled', labelKey: 'settings.notifications.shiftCancelled' },
  { key: 'newReview', labelKey: 'settings.notifications.newReview' },
  { key: 'newJobNearby', labelKey: 'settings.notifications.newJobNearby' },
  { key: 'responseReminders', labelKey: 'settings.notifications.responseRemindersBarista' },
  { key: 'weeklyDigest', labelKey: 'settings.notifications.weeklyDigest' },
  { key: 'productNews', labelKey: 'settings.notifications.productNews' },
];

const BUSINESS_PREF_ROWS: ReadonlyArray<PrefRow> = [
  { key: 'newMessage', labelKey: 'settings.notifications.newMessage' },
  { key: 'conversationStarted', labelKey: 'settings.notifications.conversationStarted' },
  { key: 'newApplication', labelKey: 'settings.notifications.newApplication' },
  { key: 'applicationWithdrawn', labelKey: 'settings.notifications.applicationWithdrawn' },
  { key: 'jobOfferAccepted', labelKey: 'settings.notifications.jobOfferAccepted' },
  { key: 'jobOfferDeclined', labelKey: 'settings.notifications.jobOfferDeclined' },
  { key: 'workCompletionRequested', labelKey: 'settings.notifications.workCompletionRequested' },
  { key: 'employmentEnded', labelKey: 'settings.notifications.employmentEnded' },
  { key: 'shiftCancelled', labelKey: 'settings.notifications.shiftCancelled' },
  { key: 'newReview', labelKey: 'settings.notifications.newReview' },
  { key: 'responseReminders', labelKey: 'settings.notifications.responseRemindersBusiness' },
  { key: 'weeklyDigest', labelKey: 'settings.notifications.weeklyDigest' },
  { key: 'productNews', labelKey: 'settings.notifications.productNews' },
];

export const NotificationsScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const userId = useAuthStore(s => s.user?.id);
  const accountType = useAuthStore(s => s.user?.accountType);
  const prefRows = accountType === 'business' ? BUSINESS_PREF_ROWS : BARISTA_PREF_ROWS;

  const [prefs, setPrefs] = useState<PrefsState>(DEFAULT_PREFS);
  const [isLoading, setIsLoading] = useState(true);

  useLayoutEffect(() => {
    navigation.setOptions({ title: t('settings.notifications.title') });
  }, [navigation, t]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!userId) {
        setIsLoading(false);
        return;
      }
      try {
        const loaded = await NotificationPreferencesService.getPreferences(userId as UserId);
        if (cancelled) return;
        if (loaded) {
          setPrefs({
            newMessage: loaded.newMessage,
            applicationAccepted: loaded.applicationAccepted,
            applicationRejected: loaded.applicationRejected,
            newApplication: loaded.newApplication,
            applicationWithdrawn: loaded.applicationWithdrawn,
            shiftCancelled: loaded.shiftCancelled,
            newReview: loaded.newReview,
            conversationStarted: loaded.conversationStarted,
            jobOfferReceived: loaded.jobOfferReceived,
            jobOfferAccepted: loaded.jobOfferAccepted,
            jobOfferDeclined: loaded.jobOfferDeclined,
            workCompletionRequested: loaded.workCompletionRequested,
            workCompletionConfirmed: loaded.workCompletionConfirmed,
            employmentStarted: loaded.employmentStarted,
            employmentEnded: loaded.employmentEnded,
            newJobNearby: loaded.newJobNearby,
            responseReminders: loaded.responseReminders,
            weeklyDigest: loaded.weeklyDigest,
            productNews: loaded.productNews,
          });
        }
      } catch (err) {
        console.error('Error in NotificationsScreen.load:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const handleToggle = async (key: PrefKey, value: boolean) => {
    if (!userId) return;
    const previous = prefs[key];
    setPrefs(s => ({ ...s, [key]: value }));
    try {
      await NotificationPreferencesService.upsertPreferences(userId as UserId, { [key]: value });
    } catch (err) {
      console.error('Error in upsertPreferences:', err);
      setPrefs(s => ({ ...s, [key]: previous }));
      showErrorToast(t('common.retry'));
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={[]}>
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.card}>
          {prefRows.map((row, index) => (
            <React.Fragment key={row.key}>
              {index > 0 && <View style={styles.separator} />}
              <View style={styles.row}>
                <Text style={styles.rowLabel}>{t(row.labelKey)}</Text>
                <Switch
                  value={prefs[row.key]}
                  onValueChange={v => handleToggle(row.key, v)}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#fff"
                />
              </View>
            </React.Fragment>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  loading: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: 16,
  },
  card: {
    backgroundColor: colors.surface,
    marginHorizontal: 16,
    borderRadius: 12,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 44,
  },
  rowLabel: {
    fontSize: 16,
    color: colors.text,
    flex: 1,
    marginRight: 12,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: 16,
  },
}));
