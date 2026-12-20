import React, { useState } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { useHeaderHeight } from '@react-navigation/elements';
import { ApplicationService } from '@bystrobarista/core/services/ApplicationService';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { getErrorMessage } from '../../utils/getErrorMessage';
import { clampToEffectiveLength, effectiveTextLength } from '../../utils/textLength';
import type { Job } from '@bystrobarista/core/types/job';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type BaristaStackParamList = {
  JobFeed: undefined;
  JobDetails: { jobId: string; distance?: number };
  Apply: { job: Job };
  Applications: undefined;
};

type Props = {
  navigation: NativeStackNavigationProp<BaristaStackParamList, 'Apply'>;
  route: RouteProp<BaristaStackParamList, 'Apply'>;
};

export const ApplyScreen: React.FC<Props> = ({ navigation, route }) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const { job } = route.params;
  const user = useAuthStore(state => state.user);
  const headerHeight = useHeaderHeight();

  const [coverLetter, setCoverLetter] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!user?.id) {
      Alert.alert(
        t('apply.errorTitle', { defaultValue: 'Ошибка' }),
        t('apply.errorNotAuthenticated', { defaultValue: 'Пользователь не авторизован' })
      );
      return;
    }

    try {
      setIsSubmitting(true);

      await ApplicationService.createApplication({
        jobId: job.id,
        baristaId: user.id,
        coverLetter: coverLetter.trim() || undefined,
      });

      Alert.alert(
        t('apply.successTitle', { defaultValue: 'Готово' }),
        t('apply.success', { defaultValue: 'Отклик отправлен!' }),
        [
          {
            text: t('common.ok', { defaultValue: 'ОК' }),
            onPress: () => {
              navigation.goBack();
            },
          },
        ]
      );
    } catch (error: unknown) {
      console.error('Error submitting application:', error);

      const msg = getErrorMessage(error);
      if (msg.startsWith('COOLDOWN:')) {
        const until = new Date(msg.slice('COOLDOWN:'.length));
        const formatted = until.toLocaleString('ru-RU', {
          day: 'numeric',
          month: 'long',
          hour: '2-digit',
          minute: '2-digit',
        });
        Alert.alert(
          t('apply.cooldownTitle', { defaultValue: 'Временная блокировка' }),
          t('apply.cooldown', {
            date: formatted,
            defaultValue: 'Из-за недавних отказов от смен вы не можете откликаться до {{date}}.',
          })
        );
      } else if (msg === 'You have already applied to this job') {
        Alert.alert(
          t('apply.duplicateTitle', { defaultValue: 'Отклик уже отправлен' }),
          t('apply.duplicate', { defaultValue: 'Вы уже откликнулись на эту вакансию' })
        );
      } else {
        Alert.alert(
          t('apply.errorTitle', { defaultValue: 'Ошибка' }),
          t('apply.errorFailed', {
            defaultValue: 'Не удалось отправить отклик. Попробуйте ещё раз.',
          })
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled">
          <View style={styles.jobSummary}>
            <Text style={styles.sectionTitle}>
              {t('apply.jobSummary', { defaultValue: 'О вакансии' })}
            </Text>
            <Text style={styles.jobTitle}>{job.title}</Text>
            <Text style={styles.businessName}>{job.businessName}</Text>
            {job.branchName && <Text style={styles.branchName}>{job.branchName}</Text>}
            <View style={styles.compensationContainer}>
              <Text style={styles.compensationAmount}>
                {job.compensation.amount.toLocaleString('ru-RU')} ₽
              </Text>
              <Text style={styles.compensationType}>
                {job.compensation.type === 'hourly'
                  ? t('apply.perHour', { defaultValue: 'за час' })
                  : job.compensation.type === 'daily'
                    ? t('apply.perDay', { defaultValue: 'за день' })
                    : t('apply.fixed', { defaultValue: 'фиксированная оплата' })}
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {t('apply.coverLetter', { defaultValue: 'Сопроводительное письмо (опционально)' })}
            </Text>
            <TextInput
              style={styles.textInput}
              placeholder={t('apply.coverLetterPlaceholder', {
                defaultValue: 'Расскажите работодателю, почему вы подходите для этой вакансии…',
              })}
              placeholderTextColor={colors.textSecondary}
              value={coverLetter}
              onChangeText={text => setCoverLetter(clampToEffectiveLength(text, 1000))}
              multiline
              numberOfLines={6}
              textAlignVertical="top"
            />
            <Text style={styles.characterCount}>
              {t('apply.charCounter', {
                count: effectiveTextLength(coverLetter),
                defaultValue: '{{count}}/1000',
              })}
            </Text>
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={isSubmitting}>
            {isSubmitting ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={styles.submitButtonText}>
                {t('apply.submitCta', { defaultValue: 'Отправить отклик' })}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: { flex: 1 },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  jobSummary: {
    backgroundColor: colors.surface,
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  section: {
    backgroundColor: colors.surface,
    padding: 20,
    marginTop: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 12,
  },
  jobTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 8,
  },
  businessName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 4,
  },
  branchName: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 12,
  },
  compensationContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  compensationAmount: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.primary,
  },
  compensationType: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  textInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    color: colors.text,
    minHeight: 120,
    maxHeight: 240,
    textAlignVertical: 'top',
  },
  characterCount: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'right',
    marginTop: 4,
  },
  footer: {
    backgroundColor: colors.surface,
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  submitButton: {
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: 999,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: colors.onPrimary,
    fontSize: 18,
    fontWeight: '600',
  },
}));
