import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import FastImage from 'react-native-fast-image';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheatSheetService } from '@bystrobarista/core/services/CheatSheetService';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { pickPhotos, reportRejections } from '@bystrobarista/core/utils/pickPhotos';
import {
  TECH_CARDS_MAX,
  type BranchCheatSheetDraft,
  type TechCard,
} from '@bystrobarista/core/types/cheatSheet';
import type { BranchId, UserId } from '@bystrobarista/core/types/ids';
import type { BusinessProfileStackParamList } from '../../navigation/BusinessProfileStack';
import { showErrorToast, showSuccessToast } from '../../stores/errorToastStore';
import { handleApiError } from '../../utils/handleApiError';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type Props = NativeStackScreenProps<BusinessProfileStackParamList, 'BranchCheatSheet'>;

const EMPTY_DRAFT: BranchCheatSheetDraft = {
  registerPhotoPath: null,
  wifiName: null,
  wifiPassword: null,
  seniorContactName: null,
  seniorContactPhone: null,
  techCards: [],
  notes: null,
};

const EMPTY_TECH_CARD: TechCard = { name: '', details: '' };

export const CheatSheetEditScreen: React.FC<Props> = ({ route, navigation }) => {
  const branchId = route.params.branchId as BranchId;
  const { branchName } = route.params;
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const ownerId = useAuthStore(s => s.user?.id) as UserId | undefined;

  const [draft, setDraft] = useState<BranchCheatSheetDraft>(EMPTY_DRAFT);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  // Storage paths for orphan cleanup: the photo stored on the server, and
  // every photo uploaded in this session that hasn't been saved yet.
  const savedPhotoPathRef = useRef<string | null>(null);
  const unsavedUploadsRef = useRef<string[]>([]);

  useEffect(
    () => () => {
      const unsaved = unsavedUploadsRef.current;
      if (unsaved.length > 0) {
        CheatSheetService.removeRegisterPhotos(unsaved).catch(error =>
          console.warn('Cheat sheet photo cleanup failed:', error)
        );
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const sheet = await CheatSheetService.getForBranch(branchId);
        if (!sheet || cancelled) return;
        savedPhotoPathRef.current = sheet.registerPhotoPath;
        setDraft({
          registerPhotoPath: sheet.registerPhotoPath,
          wifiName: sheet.wifiName,
          wifiPassword: sheet.wifiPassword,
          seniorContactName: sheet.seniorContactName,
          seniorContactPhone: sheet.seniorContactPhone,
          techCards: sheet.techCards,
          notes: sheet.notes,
        });
        if (sheet.registerPhotoPath) {
          const url = await CheatSheetService.getRegisterPhotoUrl(sheet.registerPhotoPath);
          if (!cancelled) setPhotoPreview(url);
        }
      } catch (error) {
        console.error('Error loading cheat sheet:', error);
        showErrorToast(t('cheatSheet.loadFailed'));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [branchId, t]);

  const patch = useCallback(
    (changes: Partial<BranchCheatSheetDraft>) => setDraft(prev => ({ ...prev, ...changes })),
    []
  );

  const updateTechCard = useCallback((index: number, changes: Partial<TechCard>) => {
    setDraft(prev => ({
      ...prev,
      techCards: prev.techCards.map((card, i) => (i === index ? { ...card, ...changes } : card)),
    }));
  }, []);

  const addTechCard = useCallback(() => {
    setDraft(prev =>
      prev.techCards.length >= TECH_CARDS_MAX
        ? prev
        : { ...prev, techCards: [...prev.techCards, EMPTY_TECH_CARD] }
    );
  }, []);

  const removeTechCard = useCallback((index: number) => {
    setDraft(prev => ({ ...prev, techCards: prev.techCards.filter((_, i) => i !== index) }));
  }, []);

  const handlePickPhoto = useCallback(async () => {
    if (!ownerId) {
      showErrorToast(t('businessSetup.errors.notAuthenticated'));
      return;
    }
    const picked = await pickPhotos({ quality: 0.8, selectionLimit: 1 });
    if (!picked || !reportRejections(t, picked)) return;
    const uri = picked.accepted[0]?.uri;
    if (!uri) return;

    setIsUploading(true);
    try {
      const path = await CheatSheetService.uploadRegisterPhoto(ownerId, branchId, uri);
      unsavedUploadsRef.current.push(path);
      patch({ registerPhotoPath: path });
      setPhotoPreview(uri);
    } catch (error) {
      await handleApiError(error);
    } finally {
      setIsUploading(false);
    }
  }, [branchId, ownerId, patch, t]);

  const handleRemovePhoto = useCallback(() => {
    patch({ registerPhotoPath: null });
    setPhotoPreview(null);
  }, [patch]);

  const handleSave = useCallback(async () => {
    setIsSaving(true);
    try {
      await CheatSheetService.save(branchId, draft);
      const kept = draft.registerPhotoPath;
      const obsolete = [savedPhotoPathRef.current, ...unsavedUploadsRef.current].filter(
        (path): path is string => !!path && path !== kept
      );
      savedPhotoPathRef.current = kept;
      unsavedUploadsRef.current = [];
      CheatSheetService.removeRegisterPhotos(obsolete).catch(error =>
        console.warn('Cheat sheet photo cleanup failed:', error)
      );
      showSuccessToast(t('cheatSheet.saved'));
      navigation.goBack();
    } catch (error) {
      await handleApiError(error);
    } finally {
      setIsSaving(false);
    }
  }, [branchId, draft, navigation, t]);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.branchName}>{branchName}</Text>
          <Text style={styles.hint}>{t('cheatSheet.editorHint')}</Text>

          <Text style={styles.label}>{t('cheatSheet.registerPhoto')}</Text>
          <Text style={styles.fieldHint}>{t('cheatSheet.registerPhotoHint')}</Text>
          {photoPreview ? (
            <View>
              <FastImage source={{ uri: photoPreview }} style={styles.photo} resizeMode="cover" />
              <View style={styles.photoActions}>
                <TouchableOpacity onPress={handlePickPhoto} disabled={isUploading}>
                  <Text style={styles.linkButton}>{t('cheatSheet.replacePhoto')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleRemovePhoto} disabled={isUploading}>
                  <Text style={styles.destructiveButton}>{t('common.delete')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.photoPlaceholder}
              onPress={handlePickPhoto}
              disabled={isUploading}
              accessibilityRole="button">
              {isUploading ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <Text style={styles.linkButton}>{t('cheatSheet.addPhoto')}</Text>
              )}
            </TouchableOpacity>
          )}

          <Text style={styles.label}>{t('cheatSheet.wifi')}</Text>
          <TextInput
            style={styles.input}
            value={draft.wifiName ?? ''}
            onChangeText={text => patch({ wifiName: text })}
            placeholder={t('cheatSheet.wifiNamePlaceholder')}
            placeholderTextColor={colors.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={64}
          />
          <TextInput
            style={[styles.input, styles.inputSpaced]}
            value={draft.wifiPassword ?? ''}
            onChangeText={text => patch({ wifiPassword: text })}
            placeholder={t('cheatSheet.wifiPasswordPlaceholder')}
            placeholderTextColor={colors.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={128}
          />

          <Text style={styles.label}>{t('cheatSheet.seniorContact')}</Text>
          <TextInput
            style={styles.input}
            value={draft.seniorContactName ?? ''}
            onChangeText={text => patch({ seniorContactName: text })}
            placeholder={t('cheatSheet.seniorNamePlaceholder')}
            placeholderTextColor={colors.textSecondary}
            maxLength={100}
          />
          <TextInput
            style={[styles.input, styles.inputSpaced]}
            value={draft.seniorContactPhone ?? ''}
            onChangeText={text => patch({ seniorContactPhone: text })}
            placeholder={t('cheatSheet.seniorPhonePlaceholder')}
            placeholderTextColor={colors.textSecondary}
            keyboardType="phone-pad"
            maxLength={32}
          />

          <Text style={styles.label}>{t('cheatSheet.techCards')}</Text>
          <Text style={styles.fieldHint}>{t('cheatSheet.techCardsHint')}</Text>
          {draft.techCards.map((card, index) => (
            <View key={index} style={styles.techCard}>
              <View style={styles.techCardHeader}>
                <TextInput
                  style={[styles.input, styles.flex]}
                  value={card.name}
                  onChangeText={text => updateTechCard(index, { name: text })}
                  placeholder={t('cheatSheet.techCardNamePlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  maxLength={60}
                />
                <TouchableOpacity
                  onPress={() => removeTechCard(index)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('cheatSheet.removeTechCard')}>
                  <Text style={styles.removeIcon}>✕</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={[styles.input, styles.inputSpaced]}
                value={card.details}
                onChangeText={text => updateTechCard(index, { details: text })}
                placeholder={t('cheatSheet.techCardDetailsPlaceholder')}
                placeholderTextColor={colors.textSecondary}
                maxLength={200}
              />
            </View>
          ))}
          {draft.techCards.length < TECH_CARDS_MAX && (
            <TouchableOpacity onPress={addTechCard} accessibilityRole="button">
              <Text style={styles.linkButton}>{t('cheatSheet.addTechCard')}</Text>
            </TouchableOpacity>
          )}

          <Text style={styles.label}>{t('cheatSheet.notes')}</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={draft.notes ?? ''}
            onChangeText={text => patch({ notes: text })}
            placeholder={t('cheatSheet.notesPlaceholder')}
            placeholderTextColor={colors.textSecondary}
            multiline
            maxLength={2000}
          />

          <TouchableOpacity
            style={[styles.saveButton, (isSaving || isUploading) && styles.saveButtonDisabled]}
            onPress={handleSave}
            disabled={isSaving || isUploading}
            accessibilityRole="button">
            {isSaving ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={styles.saveButtonText}>{t('common.save')}</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  flex: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 48,
  },
  branchName: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.text,
  },
  hint: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
    marginTop: 6,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginTop: 24,
    marginBottom: 8,
  },
  fieldHint: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
    marginTop: -4,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  inputSpaced: {
    marginTop: 8,
  },
  multiline: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  photo: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 12,
    backgroundColor: colors.backgroundSecondary,
  },
  photoActions: {
    flexDirection: 'row',
    gap: 20,
    marginTop: 8,
  },
  photoPlaceholder: {
    height: 120,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.backgroundSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  linkButton: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 4,
  },
  destructiveButton: {
    color: colors.error,
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 4,
  },
  techCard: {
    marginBottom: 12,
  },
  techCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  removeIcon: {
    fontSize: 18,
    color: colors.textSecondary,
  },
  saveButton: {
    backgroundColor: colors.primary,
    padding: 16,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: 32,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
}));
