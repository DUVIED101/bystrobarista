import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import FastImage from 'react-native-fast-image';
import { useTranslation } from 'react-i18next';
import {
  CheatSheetService,
  isCheatSheetEmpty,
} from '@bystrobarista/core/services/CheatSheetService';
import type { ApplicationStatus } from '@bystrobarista/core/types/application';
import type { BranchCheatSheet } from '@bystrobarista/core/types/cheatSheet';
import type { BranchId } from '@bystrobarista/core/types/ids';
import { makeStyles, useThemeColors } from '../theme/ThemeContext';

type Props = {
  branchId: BranchId;
  status: ApplicationStatus;
};

const LOCKED_TEASER_STATUSES: ReadonlyArray<ApplicationStatus> = ['pending', 'under_review'];

export const CheatSheetCard: React.FC<Props> = ({ branchId, status }) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const isUnlocked = status === 'accepted';
  const [sheet, setSheet] = useState<BranchCheatSheet | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isPhotoOpen, setIsPhotoOpen] = useState(false);

  useEffect(() => {
    if (!isUnlocked) return;
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setHasError(false);
      try {
        const loaded = await CheatSheetService.getForBranch(branchId);
        const url = loaded?.registerPhotoPath
          ? await CheatSheetService.getRegisterPhotoUrl(loaded.registerPhotoPath)
          : null;
        if (cancelled) return;
        setSheet(loaded);
        setPhotoUrl(url);
      } catch (error) {
        console.error('Error loading cheat sheet:', error);
        if (!cancelled) setHasError(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [branchId, isUnlocked]);

  if (!isUnlocked && !LOCKED_TEASER_STATUSES.includes(status)) return null;

  return (
    <View style={styles.section}>
      <Text style={styles.title} accessibilityRole="header">
        {t('cheatSheet.title')}
      </Text>

      {!isUnlocked ? (
        <View style={styles.lockedBox}>
          <Text style={styles.lockedIcon}>🔒</Text>
          <Text style={styles.mutedText}>{t('cheatSheet.lockedHint')}</Text>
        </View>
      ) : isLoading ? (
        <ActivityIndicator color={colors.primary} />
      ) : hasError ? (
        <Text style={styles.mutedText}>{t('cheatSheet.loadFailed')}</Text>
      ) : !sheet || isCheatSheetEmpty(sheet) ? (
        <Text style={styles.mutedText}>{t('cheatSheet.notFilled')}</Text>
      ) : (
        <>
          {photoUrl && (
            <View style={styles.block}>
              <Text style={styles.label}>{t('cheatSheet.registerPhoto')}</Text>
              <TouchableOpacity
                onPress={() => setIsPhotoOpen(true)}
                accessibilityRole="imagebutton"
                accessibilityLabel={t('cheatSheet.registerPhotoOpen')}>
                <FastImage source={{ uri: photoUrl }} style={styles.photo} resizeMode="cover" />
              </TouchableOpacity>
            </View>
          )}

          {(sheet.wifiName || sheet.wifiPassword) && (
            <View style={styles.block}>
              <Text style={styles.label}>{t('cheatSheet.wifi')}</Text>
              {sheet.wifiName && (
                <Text style={styles.value} selectable>
                  {t('cheatSheet.wifiNameValue', { name: sheet.wifiName })}
                </Text>
              )}
              {sheet.wifiPassword && (
                <Text style={styles.value} selectable>
                  {t('cheatSheet.wifiPasswordValue', { password: sheet.wifiPassword })}
                </Text>
              )}
            </View>
          )}

          {(sheet.seniorContactName || sheet.seniorContactPhone) && (
            <View style={styles.block}>
              <Text style={styles.label}>{t('cheatSheet.seniorContact')}</Text>
              {sheet.seniorContactName && (
                <Text style={styles.value} selectable>
                  {sheet.seniorContactName}
                </Text>
              )}
              {sheet.seniorContactPhone && (
                <TouchableOpacity
                  onPress={() => Linking.openURL(`tel:${sheet.seniorContactPhone}`)}
                  accessibilityRole="link">
                  <Text style={[styles.value, styles.link]}>{sheet.seniorContactPhone}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {sheet.techCards.length > 0 && (
            <View style={styles.block}>
              <Text style={styles.label}>{t('cheatSheet.techCards')}</Text>
              {sheet.techCards.map((card, index) => (
                <View key={`${index}-${card.name}`} style={styles.techCardRow}>
                  {card.name !== '' && <Text style={styles.techCardName}>{card.name}</Text>}
                  {card.details !== '' && (
                    <Text style={styles.techCardDetails} selectable>
                      {card.details}
                    </Text>
                  )}
                </View>
              ))}
            </View>
          )}

          {sheet.notes && (
            <View style={styles.block}>
              <Text style={styles.label}>{t('cheatSheet.notes')}</Text>
              <Text style={styles.value} selectable>
                {sheet.notes}
              </Text>
            </View>
          )}
        </>
      )}

      {photoUrl && (
        <Modal
          visible={isPhotoOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setIsPhotoOpen(false)}>
          <Pressable
            style={styles.photoOverlay}
            onPress={() => setIsPhotoOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}>
            <FastImage source={{ uri: photoUrl }} style={styles.photoFull} resizeMode="contain" />
          </Pressable>
        </Modal>
      )}
    </View>
  );
};

const useStyles = makeStyles(colors => ({
  section: {
    backgroundColor: colors.surface,
    padding: 20,
    marginTop: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 12,
  },
  lockedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: colors.backgroundSecondary,
  },
  lockedIcon: {
    fontSize: 18,
  },
  mutedText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  block: {
    marginBottom: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  value: {
    fontSize: 16,
    color: colors.text,
    marginBottom: 2,
  },
  link: {
    color: colors.primary,
    fontWeight: '600',
  },
  photo: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 10,
    backgroundColor: colors.backgroundSecondary,
  },
  photoOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    justifyContent: 'center',
  },
  photoFull: {
    width: '100%',
    height: '80%',
  },
  techCardRow: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  techCardName: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  techCardDetails: {
    fontSize: 15,
    color: colors.text,
    marginTop: 2,
  },
}));
