import React from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { RADII, SPACING } from '@bystrobarista/core/config/constants';
import { makeStyles } from '../theme/ThemeContext';

type Props = {
  visible: boolean;
  onUpdate: () => void;
  onDismiss: () => void;
};

export const AppUpdateBanner = React.memo<Props>(({ visible, onUpdate, onDismiss }) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View
          style={[styles.card, { marginBottom: Math.max(insets.bottom, SPACING.lg) }]}
          accessibilityViewIsModal
          testID="appUpdate.soft">
          <Text style={styles.title} accessibilityRole="header">
            {t('appUpdate.soft.title')}
          </Text>
          <Text style={styles.body}>{t('appUpdate.soft.body')}</Text>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={onUpdate}
            accessibilityRole="button"
            activeOpacity={0.8}
            testID="appUpdate.soft.cta">
            <Text style={styles.primaryText}>{t('appUpdate.soft.cta')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={onDismiss}
            accessibilityRole="button"
            activeOpacity={0.6}
            testID="appUpdate.soft.dismiss">
            <Text style={styles.secondaryText}>{t('appUpdate.soft.dismiss')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
});

AppUpdateBanner.displayName = 'AppUpdateBanner';

const useStyles = makeStyles(colors => ({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.35)',
    paddingHorizontal: SPACING.lg,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: RADII.card + 4,
    padding: SPACING.xl,
    gap: SPACING.sm,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.textSecondary,
    marginBottom: SPACING.sm,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: RADII.input,
    minHeight: 50,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.onPrimary,
    textAlign: 'center',
  },
  secondaryButton: {
    minHeight: 44,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    fontSize: 16,
    fontWeight: '500',
    color: colors.primary,
    textAlign: 'center',
  },
}));
