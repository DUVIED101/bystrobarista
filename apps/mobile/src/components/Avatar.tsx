import React, { useMemo } from 'react';
import { View, Text } from 'react-native';
import FastImage from 'react-native-fast-image';
import { transformedImageUrl } from '../utils/imageTransform';
import { makeStyles } from '../theme/ThemeContext';

type AvatarProps = {
  size: number;
  uri?: string | null;
  /**
   * Used for the fallback bubble when `uri` is missing. Pass either the full
   * name ("Maria Ivanova") or the business name ("Coffee & Co.") — the first
   * letter (or two for personal names) renders inside the circle.
   */
  name?: string | null;
};

const computeInitials = (name?: string | null): string => {
  const trimmed = name?.trim();
  if (!trimmed) return '?';
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  }
  return parts[0].charAt(0).toUpperCase();
};

export const Avatar = React.memo<AvatarProps>(({ size, uri, name }) => {
  const styles = useStyles();
  const radius = size / 2;
  const containerStyle = useMemo(
    () => ({ width: size, height: size, borderRadius: radius }),
    [size, radius]
  );
  const fontSize = Math.max(11, Math.round(size * 0.4));

  // Request a server-side resized variant from Supabase Storage. Avatars
  // shown at 32–96 px don't need the full ~200 KB original — the @2x
  // transform is typically <10 KB.
  const transformedUri = useMemo(() => transformedImageUrl(uri, size), [uri, size]);

  if (transformedUri) {
    return <FastImage source={{ uri: transformedUri }} style={[styles.image, containerStyle]} />;
  }
  return (
    <View style={[styles.fallback, containerStyle]}>
      <Text style={[styles.initials, { fontSize }]}>{computeInitials(name)}</Text>
    </View>
  );
});
Avatar.displayName = 'Avatar';

const useStyles = makeStyles(colors => ({
  image: {
    backgroundColor: colors.backgroundSecondary,
  },
  fallback: {
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
}));
