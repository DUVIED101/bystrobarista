import React, { useLayoutEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { THEME_PREFERENCES } from '@bystrobarista/core/config/theme';
import type { SettingsStackParamList } from '../../navigation/SettingsStack';
import { makeStyles, useTheme } from '../../theme/ThemeContext';

type Navigation = NativeStackNavigationProp<SettingsStackParamList, 'Theme'>;

export const ThemeScreen: React.FC = () => {
  const navigation = useNavigation<Navigation>();
  const { t } = useTranslation();
  const { preference, setPreference } = useTheme();
  const styles = useStyles();

  useLayoutEffect(() => {
    navigation.setOptions({ title: t('settings.theme.title') });
  }, [navigation, t]);

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.card}>
          {THEME_PREFERENCES.map((option, idx) => {
            const isSelected = option === preference;
            return (
              <React.Fragment key={option}>
                <TouchableOpacity
                  activeOpacity={0.6}
                  style={styles.row}
                  onPress={() => void setPreference(option)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isSelected }}>
                  <Text style={styles.rowLabel}>{t(`settings.theme.${option}`)}</Text>
                  {isSelected ? <Text style={styles.checkmark}>{'✓'}</Text> : null}
                </TouchableOpacity>
                {idx < THEME_PREFERENCES.length - 1 ? <View style={styles.separator} /> : null}
              </React.Fragment>
            );
          })}
        </View>
        <Text style={styles.footnote}>{t('settings.theme.systemHint')}</Text>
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
    paddingVertical: 14,
    minHeight: 44,
  },
  rowLabel: {
    fontSize: 16,
    color: colors.text,
  },
  checkmark: {
    fontSize: 18,
    color: colors.primary,
    fontWeight: '600',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: 16,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
    marginHorizontal: 32,
    marginTop: 8,
  },
}));
