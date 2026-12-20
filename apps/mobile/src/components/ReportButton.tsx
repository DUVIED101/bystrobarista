import React, { memo } from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useReportSheet } from '../hooks/useReportSheet';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import type { ReportTargetType } from '@bystrobarista/core/types';
import { makeStyles } from '../theme/ThemeContext';

type Props = {
  targetType: ReportTargetType;
  targetId: string;
  variant?: 'inline' | 'icon';
};

export const ReportButton: React.FC<Props> = memo(
  ({ targetType, targetId, variant = 'inline' }) => {
    const { t } = useTranslation();
    const styles = useStyles();
    const { open, sheet } = useReportSheet();
    const user = useAuthStore(s => s.user);

    if (user?.bannedAt) return null;
    if (user?.suspendedUntil && new Date(user.suspendedUntil).getTime() > Date.now()) {
      return null;
    }

    return (
      <>
        <TouchableOpacity
          onPress={() => open({ type: targetType, id: targetId })}
          style={variant === 'icon' ? styles.iconButton : styles.inlineButton}
          accessibilityRole="button"
          accessibilityLabel={t('report.buttonLabel')}>
          <Text style={variant === 'icon' ? styles.iconButtonText : styles.inlineButtonText}>
            {t('report.buttonLabel')}
          </Text>
        </TouchableOpacity>
        {sheet}
      </>
    );
  }
);

ReportButton.displayName = 'ReportButton';

const useStyles = makeStyles(colors => ({
  inlineButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  inlineButtonText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  iconButton: {
    padding: 8,
  },
  iconButtonText: {
    color: colors.textSecondary,
    fontSize: 13,
    textDecorationLine: 'underline',
  },
}));
