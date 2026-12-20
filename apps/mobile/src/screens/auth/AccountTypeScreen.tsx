import React from 'react';
import { View, Text, TouchableOpacity, SafeAreaView } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ResponsiveContainer } from '../../components/ResponsiveContainer';
import type { AccountType } from '@bystrobarista/core/types';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type AuthStackParamList = {
  AccountType: undefined;
  Signup: { accountType: AccountType };
  Login: undefined;
  Diagnostic: undefined;
};

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, 'AccountType'>;
};

export const AccountTypeScreen: React.FC<Props> = ({ navigation }) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();

  const handleSelectType = (accountType: AccountType) => {
    navigation.navigate('Signup', { accountType });
  };

  return (
    <SafeAreaView style={styles.container}>
      <ResponsiveContainer maxWidth={520}>
        <View style={styles.content}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              activeOpacity={1}
              delayLongPress={1500}
              onLongPress={() => navigation.navigate('Diagnostic')}>
              <Text style={styles.title}>{t('auth.accountType.welcome')}</Text>
            </TouchableOpacity>
            <Text style={styles.subtitle}>{t('auth.accountType.subtitle')}</Text>
          </View>

          {/* Account Type Selection */}
          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={[styles.button, styles.baristaButton]}
              onPress={() => handleSelectType('barista')}
              activeOpacity={0.8}>
              <MaterialCommunityIcons name="coffee" size={48} color={colors.primary} />
              <Text style={styles.buttonTitle}>{t('auth.accountType.baristaTitle')}</Text>
              <Text style={styles.buttonDescription}>
                {t('auth.accountType.baristaDescription')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.businessButton]}
              onPress={() => handleSelectType('business')}
              activeOpacity={0.8}>
              <MaterialCommunityIcons name="storefront" size={48} color={colors.secondary} />
              <Text style={styles.buttonTitle}>{t('auth.accountType.businessTitle')}</Text>
              <Text style={styles.buttonDescription}>
                {t('auth.accountType.businessDescription')}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Login Link */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>{t('auth.accountType.haveAccount')}</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={styles.linkText}>{t('auth.accountType.loginLink')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ResponsiveContainer>
    </SafeAreaView>
  );
};

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 32,
  },
  header: {
    marginBottom: 60,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 12,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
  },
  buttonContainer: {
    gap: 16,
  },
  button: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 2,
    shadowColor: colors.shadow,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  baristaButton: {
    borderColor: colors.primary,
  },
  businessButton: {
    borderColor: colors.secondary,
  },
  buttonTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.text,
    marginTop: 12,
    marginBottom: 8,
  },
  buttonDescription: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 'auto',
  },
  footerText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  linkText: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '600',
  },
}));
