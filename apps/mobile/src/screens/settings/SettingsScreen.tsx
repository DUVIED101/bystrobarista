import React, { useLayoutEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { getCurrentLanguage } from '@bystrobarista/core/i18n';
import { makeStyles, useTheme, useThemeColors } from '../../theme/ThemeContext';
import type { SettingsStackParamList } from '../../navigation/SettingsStack';
import { getAppVersionLabel } from '../../config/version';
import { hasPasswordAuth } from '../../utils/authProvider';
import { useTutorialStore } from '@bystrobarista/core/stores/tutorialStore';
import { navigateToRoute } from '../../components/tutorial/tutorialBindings';

type Navigation = NativeStackNavigationProp<SettingsStackParamList, 'SettingsHome'>;

type RowProps = {
  label: string;
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
  showChevron?: boolean;
};

const SettingsRow: React.FC<RowProps> = ({ label, value, onPress, destructive, showChevron }) => {
  const styles = useStyles();
  const body = (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, destructive && styles.rowLabelDestructive]}>{label}</Text>
      <View style={styles.rowTrailing}>
        {value ? <Text style={styles.rowValue}>{value}</Text> : null}
        {showChevron ? <Text style={styles.chevron}>{'>'}</Text> : null}
      </View>
    </View>
  );
  if (!onPress) return body;
  return (
    <TouchableOpacity activeOpacity={0.6} onPress={onPress}>
      {body}
    </TouchableOpacity>
  );
};

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<Navigation>();
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const user = useAuthStore(s => s.user);
  const session = useAuthStore(s => s.session);
  const signOut = useAuthStore(s => s.signOut);

  const hasEmailLogin = hasPasswordAuth(session);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: t('settings.title'),
      headerLeft: () => (
        <TouchableOpacity
          onPress={() => navigation.getParent()?.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={styles.headerBackButton}>
          <MaterialCommunityIcons name="chevron-left" size={28} color={colors.primary} />
        </TouchableOpacity>
      ),
    });
  }, [navigation, t, styles, colors]);

  const { preference: themePreference } = useTheme();
  const currentLang = getCurrentLanguage();
  const langLabel =
    currentLang === 'ru' ? t('settings.language.russian') : t('settings.language.english');

  const handleReplayTutorial = () => {
    Alert.alert(t('tutorial.settings.confirmTitle'), t('tutorial.settings.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('tutorial.settings.confirm'),
        onPress: () => {
          const role = user?.accountType;
          void useTutorialStore.getState().restart();
          if (role) navigateToRoute('profile', role);
        },
      },
    ]);
  };

  const handleSignOut = () => {
    Alert.alert(t('settings.items.signOut'), '', [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.items.signOut'),
        style: 'destructive',
        onPress: async () => {
          try {
            await signOut();
          } catch (err) {
            console.error('Error in signOut:', err);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.sectionHeader}>{t('settings.sections.account').toUpperCase()}</Text>
        <View style={styles.card}>
          <SettingsRow label={t('settings.items.email')} value={user?.email ?? '—'} />
          <View style={styles.separator} />
          {hasEmailLogin && (
            <>
              <SettingsRow
                label={t('settings.items.changePassword')}
                onPress={() => navigation.navigate('ChangePassword')}
                showChevron
              />
              <View style={styles.separator} />
            </>
          )}
          <SettingsRow
            label={t('settings.items.verificationStatus')}
            value={user?.isVerified ? '🟢' : '—'}
          />
        </View>

        <Text style={styles.sectionHeader}>{t('settings.sections.preferences').toUpperCase()}</Text>
        <View style={styles.card}>
          <SettingsRow
            label={t('settings.items.language')}
            value={langLabel}
            onPress={() => navigation.navigate('Language')}
            showChevron
          />
          <View style={styles.separator} />
          <SettingsRow
            label={t('settings.items.theme')}
            value={t(`settings.theme.${themePreference}`)}
            onPress={() => navigation.navigate('Theme')}
            showChevron
          />
          <View style={styles.separator} />
          <SettingsRow
            label={t('settings.items.notifications')}
            onPress={() => navigation.navigate('Notifications')}
            showChevron
          />
          <View style={styles.separator} />
          <SettingsRow
            label={t('settings.items.tutorial')}
            value={t('tutorial.settings.replay')}
            onPress={handleReplayTutorial}
            showChevron
          />
        </View>

        <Text style={styles.sectionHeader}>{t('settings.sections.privacy').toUpperCase()}</Text>
        <View style={styles.card}>
          <SettingsRow
            label={t('settings.items.visibility')}
            onPress={() => navigation.navigate('Visibility')}
            showChevron
          />
          <View style={styles.separator} />
          <SettingsRow
            label={t('settings.items.blockedUsers')}
            onPress={() => navigation.navigate('BlockedUsers')}
            showChevron
          />
        </View>

        <Text style={styles.sectionHeader}>{t('settings.sections.about').toUpperCase()}</Text>
        <View style={styles.card}>
          <SettingsRow
            label={t('settings.items.documents')}
            onPress={() => navigation.navigate('Documents')}
            showChevron
          />
          <View style={styles.separator} />
          <SettingsRow
            label={t('settings.items.support')}
            onPress={() => navigation.navigate('Support')}
            showChevron
          />
          <View style={styles.separator} />
          <SettingsRow label={t('settings.items.appVersion')} value={getAppVersionLabel()} />
        </View>

        <Text style={styles.sectionHeader}>{t('settings.sections.activity').toUpperCase()}</Text>
        <View style={styles.card}>
          <SettingsRow
            label={t('settings.items.complaints')}
            onPress={() => navigation.navigate('Complaints')}
            showChevron
          />
        </View>

        <Text style={styles.sectionHeader}>{t('settings.sections.dangerZone').toUpperCase()}</Text>
        <View style={styles.card}>
          <SettingsRow label={t('settings.items.signOut')} destructive onPress={handleSignOut} />
          <View style={styles.separator} />
          <SettingsRow
            label={t('settings.items.deleteAccount')}
            destructive
            onPress={() => navigation.navigate('DeleteAccount')}
            showChevron
          />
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
  headerBackButton: {
    paddingHorizontal: 4,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingVertical: 16,
  },
  sectionHeader: {
    fontSize: 13,
    color: colors.textSecondary,
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
    letterSpacing: 0.5,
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
    paddingVertical: 14,
    minHeight: 44,
  },
  rowLabel: {
    fontSize: 16,
    color: colors.text,
    flex: 1,
  },
  rowLabelDestructive: {
    color: colors.error,
  },
  rowTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 12,
  },
  rowValue: {
    fontSize: 16,
    color: colors.textSecondary,
    marginRight: 6,
  },
  chevron: {
    fontSize: 18,
    color: colors.textSecondary,
    marginLeft: 4,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: 16,
  },
}));
