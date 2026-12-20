import React, { memo, useCallback } from 'react';
import { ActivityIndicator, FlatList, Text, TouchableOpacity, View } from 'react-native';
import FastImage from 'react-native-fast-image';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { RADII } from '@bystrobarista/core/config/constants';
import { PHOTO_LIMIT } from '@bystrobarista/core/utils/storage';
import { transformedImageUrl } from '../utils/imageTransform';
import { makeStyles, useThemeColors } from '../theme/ThemeContext';

type BranchPhotoGalleryProps = {
  photos: string[];
  editable?: boolean;
  busyIndex?: number;
  onAdd?: () => void;
  onRemove?: (photoUrl: string, index: number) => void;
  onPhotoPress?: (index: number) => void;
};

const Thumbnail = memo(function Thumbnail({
  uri,
  index,
  editable,
  busy,
  onRemove,
  onPress,
  t,
}: {
  uri: string;
  index: number;
  editable: boolean;
  busy: boolean;
  onRemove?: (uri: string, index: number) => void;
  onPress?: (index: number) => void;
  t: TFunction;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const handleRemove = useCallback(() => onRemove?.(uri, index), [onRemove, uri, index]);
  const handlePress = useCallback(() => onPress?.(index), [onPress, index]);

  const content = (
    <>
      <FastImage
        source={{
          uri: transformedImageUrl(uri, THUMB_SIZE) ?? uri,
          priority: FastImage.priority.normal,
        }}
        style={styles.thumbnail}
        resizeMode={FastImage.resizeMode.cover}
      />
      {index === 0 && (
        <View style={styles.coverBadge}>
          <Text style={styles.coverBadgeText}>★</Text>
        </View>
      )}
      {editable && (
        <TouchableOpacity
          style={styles.removeButton}
          disabled={busy}
          onPress={handleRemove}
          accessibilityRole="button"
          accessibilityLabel={t('branchPhotoGallery.removeA11y', { defaultValue: 'Remove photo' })}>
          {busy ? (
            <ActivityIndicator color={colors.onAccent} size="small" />
          ) : (
            <Text style={styles.removeButtonText}>×</Text>
          )}
        </TouchableOpacity>
      )}
    </>
  );

  if (onPress && !editable) {
    return (
      <TouchableOpacity
        style={styles.thumbnailWrap}
        onPress={handlePress}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={t('branchPhotoGallery.viewA11y', {
          index: index + 1,
          defaultValue: `View photo ${index + 1}`,
        })}>
        {content}
      </TouchableOpacity>
    );
  }

  return <View style={styles.thumbnailWrap}>{content}</View>;
});

export const BranchPhotoGallery: React.FC<BranchPhotoGalleryProps> = ({
  photos,
  editable = false,
  busyIndex,
  onAdd,
  onRemove,
  onPhotoPress,
}) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const canAdd = editable && photos.length < PHOTO_LIMIT;

  const renderItem = useCallback(
    ({ item, index }: { item: string; index: number }) => (
      <Thumbnail
        uri={item}
        index={index}
        editable={editable}
        busy={busyIndex === index}
        onRemove={onRemove}
        onPress={onPhotoPress}
        t={t}
      />
    ),
    [editable, busyIndex, onRemove, onPhotoPress, t]
  );

  const keyExtractor = useCallback((url: string, idx: number) => `${idx}-${url}`, []);

  if (photos.length === 0 && !editable) {
    return null;
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={photos}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          editable ? <Text style={styles.emptyHint}>{t('branchPhotos.empty')}</Text> : null
        }
        ListFooterComponent={
          canAdd ? (
            <TouchableOpacity
              style={styles.addTile}
              onPress={onAdd}
              accessibilityRole="button"
              accessibilityLabel={t('branchPhotos.add')}>
              <Text style={styles.addTilePlus}>+</Text>
              <Text style={styles.addTileLabel}>{t('branchPhotos.add')}</Text>
            </TouchableOpacity>
          ) : null
        }
      />
      {editable && (
        <Text style={styles.counter}>
          {t('branchPhotos.counter', { count: photos.length, max: PHOTO_LIMIT })}
        </Text>
      )}
    </View>
  );
};

const THUMB_SIZE = 96;

const useStyles = makeStyles(colors => ({
  container: {
    paddingVertical: 8,
  },
  list: {
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  thumbnailWrap: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    marginHorizontal: 4,
    borderRadius: RADII.card,
    overflow: 'hidden',
    backgroundColor: colors.backgroundSecondary,
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  coverBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  coverBadgeText: {
    color: colors.onAccent,
    fontSize: 12,
    fontWeight: '700',
  },
  removeButton: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeButtonText: {
    color: colors.onAccent,
    fontSize: 16,
    lineHeight: 18,
    fontWeight: '700',
  },
  addTile: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    marginHorizontal: 4,
    borderRadius: RADII.card,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  addTilePlus: {
    fontSize: 28,
    color: colors.textSecondary,
    lineHeight: 30,
  },
  addTileLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  emptyHint: {
    paddingHorizontal: 12,
    color: colors.textSecondary,
    fontSize: 13,
  },
  counter: {
    paddingHorizontal: 12,
    paddingTop: 4,
    color: colors.textSecondary,
    fontSize: 12,
  },
}));
