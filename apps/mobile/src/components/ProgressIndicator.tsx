import React from 'react';
import { Text, View } from 'react-native';
import { makeStyles } from '../theme/ThemeContext';

type ProgressIndicatorProps = {
  steps: ReadonlyArray<string>;
  currentStep: number;
};

export const ProgressIndicator: React.FC<ProgressIndicatorProps> = ({ steps, currentStep }) => {
  const styles = useStyles();
  return (
    <View style={styles.container}>
      {steps.map((step, index) => (
        <View key={step} style={styles.step}>
          <View
            style={[
              styles.dot,
              index <= currentStep && styles.dotActive,
              index < currentStep && styles.dotCompleted,
            ]}>
            <Text style={[styles.dotText, index <= currentStep && styles.dotTextActive]}>
              {index + 1}
            </Text>
          </View>
          {index < steps.length - 1 && (
            <View style={[styles.line, index < currentStep && styles.lineActive]} />
          )}
        </View>
      ))}
    </View>
  );
};

const useStyles = makeStyles(colors => ({
  container: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 2,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dotActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  dotCompleted: {
    backgroundColor: colors.success,
    borderColor: colors.success,
  },
  dotText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  dotTextActive: {
    color: colors.onPrimary,
  },
  line: {
    width: 40,
    height: 2,
    backgroundColor: colors.border,
    marginHorizontal: 4,
  },
  lineActive: {
    backgroundColor: colors.success,
  },
}));
