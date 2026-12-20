import React, { useState } from 'react';
import {
  View,
  TextInput,
  Pressable,
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { makeStyles, useThemeColors } from '../theme/ThemeContext';

type PasswordInputProps = Omit<TextInputProps, 'secureTextEntry'> & {
  hasError?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
};

export const PasswordInput: React.FC<PasswordInputProps> = ({
  hasError,
  containerStyle,
  style,
  ...textInputProps
}) => {
  const { t } = useTranslation();
  const [isVisible, setIsVisible] = useState(false);
  const styles = useStyles();
  const colors = useThemeColors();

  return (
    <View style={[styles.wrapper, hasError && styles.wrapperError, containerStyle]}>
      <TextInput
        {...textInputProps}
        style={[styles.input, style]}
        secureTextEntry={!isVisible}
        autoCapitalize="none"
        autoCorrect={false}
        placeholderTextColor={colors.textSecondary}
      />
      <Pressable
        onPress={() => setIsVisible(v => !v)}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={isVisible ? t('auth.password.hide') : t('auth.password.show')}
        style={styles.toggle}>
        <Icon
          name={isVisible ? 'eye-off-outline' : 'eye-outline'}
          size={22}
          color={colors.textSecondary}
        />
      </Pressable>
    </View>
  );
};

const useStyles = makeStyles(colors => ({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
  },
  wrapperError: {
    borderColor: colors.error,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.text,
  },
  toggle: {
    paddingLeft: 12,
    paddingVertical: 12,
  },
}));
