import React, { useLayoutEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { getAppVersionLabel } from '../../config/version';
import { makeStyles } from '../../theme/ThemeContext';

export const SupportScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const styles = useStyles();

  useLayoutEffect(() => {
    navigation.setOptions({ title: t('settings.legal.supportTitle') });
  }, [navigation, t]);

  const email = t('settings.legal.supportEmail');

  const openTelegram = async () => {
    try {
      await Linking.openURL(t('settings.legal.supportTelegramUrl'));
    } catch (err) {
      console.error('Error opening Telegram:', err);
    }
  };

  const openMail = async () => {
    try {
      await Linking.openURL(`mailto:${email}`);
    } catch (err) {
      console.error('Error opening mail client:', err);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.hint}>{t('settings.legal.supportContactHint')}</Text>
        <View style={styles.card}>
          <TouchableOpacity activeOpacity={0.6} style={styles.row} onPress={openMail}>
            <Text style={styles.rowLabel}>{email}</Text>
            <Text style={styles.chevron}>{'>'}</Text>
          </TouchableOpacity>
          <View style={styles.separator} />
          <TouchableOpacity activeOpacity={0.6} style={styles.row} onPress={openTelegram}>
            <Text style={styles.rowLabel}>{t('settings.legal.supportTelegramLabel')}</Text>
            <Text style={styles.chevron}>{'>'}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.versionRow}>
          <Text style={styles.versionLabel}>{t('settings.legal.appVersion')}</Text>
          <Text style={styles.versionValue}>{getAppVersionLabel()}</Text>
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
  scrollContent: {
    padding: 16,
  },
  hint: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 12,
  },
  card: {
    backgroundColor: colors.surface,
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
    color: colors.primary,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: 16,
  },
  chevron: {
    fontSize: 18,
    color: colors.textSecondary,
  },
  versionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 24,
    paddingHorizontal: 16,
  },
  versionLabel: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  versionValue: {
    fontSize: 14,
    color: colors.text,
  },
}));
