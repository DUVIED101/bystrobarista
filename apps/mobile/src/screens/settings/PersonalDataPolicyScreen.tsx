import React, { useLayoutEffect } from 'react';
import { Text, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { getCurrentLanguage } from '@bystrobarista/core/i18n';
import { makeStyles } from '../../theme/ThemeContext';

import { PERSONAL_DATA_POLICY_BODY } from '@bystrobarista/core/legal/personalDataPolicy';

const BODY_RU = PERSONAL_DATA_POLICY_BODY.ru;

const BODY_EN = PERSONAL_DATA_POLICY_BODY.en;

export const PersonalDataPolicyScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const styles = useStyles();

  useLayoutEffect(() => {
    navigation.setOptions({ title: t('settings.legal.personalDataPolicyTitle') });
  }, [navigation, t]);

  const body = getCurrentLanguage() === 'ru' ? BODY_RU : BODY_EN;

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.title}>{t('settings.legal.personalDataPolicyTitle')}</Text>
        <Text style={styles.body}>{body}</Text>
      </ScrollView>
    </SafeAreaView>
  );
};

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    padding: 20,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 16,
  },
  body: {
    fontSize: 15,
    color: colors.text,
    lineHeight: 22,
  },
}));
