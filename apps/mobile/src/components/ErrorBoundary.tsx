import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import i18next from 'i18next';
import { makeStyles } from '../theme/ThemeContext';

interface Props {
  children: React.ReactNode;
  fallbackLabel?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

type ErrorFallbackProps = {
  error: Error | null;
  fallbackLabel?: string;
  onReset: () => void;
};

const ErrorFallback: React.FC<ErrorFallbackProps> = ({ error, fallbackLabel, onReset }) => {
  const styles = useStyles();
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{i18next.t('common.somethingWentWrong')}</Text>
      <Text style={styles.message}>{error?.message ?? i18next.t('common.unknownError')}</Text>
      <TouchableOpacity style={styles.button} onPress={onReset}>
        <Text style={styles.buttonText}>{fallbackLabel ?? i18next.t('common.reloadScreen')}</Text>
      </TouchableOpacity>
    </View>
  );
};

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, info.componentStack);
  }

  reset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <ErrorFallback
          error={this.state.error}
          fallbackLabel={this.props.fallbackLabel}
          onReset={this.reset}
        />
      );
    }
    return this.props.children;
  }
}

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: colors.background,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 16,
    textAlign: 'center',
  },
  button: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  buttonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
}));
