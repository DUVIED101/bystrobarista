import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { EquipmentChips } from '../../components/EquipmentChips';
import {
  BusinessService,
  BranchHasActiveJobsError,
  BranchPhotoLimitError,
} from '@bystrobarista/core/services/BusinessService';
import { MetroSelector } from '../../components/MetroSelector';
import { CityPicker } from '../../components/CityPicker';
import { MetroService } from '@bystrobarista/core/utils/metro';
import { BranchPhotoGallery } from '../../components/BranchPhotoGallery';
import { AddFab } from '../../components/AddFab';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import type { Branch, Equipment, GeoPoint, CityCode } from '@bystrobarista/core/types';
import { DEFAULT_CITY, toCityCode } from '@bystrobarista/core/types/city';
import { PHOTO_LIMIT } from '@bystrobarista/core/utils/storage';
import { pickPhotos, reportRejections } from '@bystrobarista/core/utils/pickPhotos';
import { geocodeAddress } from '../../utils/geocode';
import { SHORT_TEXT_MAX_LENGTH, ADDRESS_MAX_LENGTH } from '../../utils/validation';
import { showErrorToast, showSuccessToast } from '../../stores/errorToastStore';
import { handleApiError } from '../../utils/handleApiError';
import { isAccountBlocked } from '@bystrobarista/core/utils/errorHandler';
import { useTutorialStore } from '@bystrobarista/core/stores/tutorialStore';
import { makeStyles, useThemeColors } from '../../theme/ThemeContext';

type BusinessStackParamList = {
  BusinessProfileSetup: undefined;
  BranchManagement: { businessId: string };
  BranchCheatSheet: { branchId: string; branchName: string };
};

type Props = {
  navigation: NativeStackNavigationProp<BusinessStackParamList, 'BranchManagement'>;
  route: RouteProp<BusinessStackParamList, 'BranchManagement'>;
};

type BranchRowProps = {
  branch: Branch;
  onEdit: (branch: Branch) => void;
  onDelete: (branchId: string, branchName: string) => void;
  onAddPhoto: (branchId: string) => void;
  onRemovePhoto: (branchId: string, photoUrl: string) => void;
  onOpenCheatSheet: (branch: Branch) => void;
};

const BranchRow = React.memo<BranchRowProps>(
  ({ branch, onEdit, onDelete, onAddPhoto, onRemovePhoto, onOpenCheatSheet }) => {
    const { t } = useTranslation();
    const styles = useStyles();
    const handleAdd = useCallback(() => onAddPhoto(branch.id), [branch.id, onAddPhoto]);
    const handleRemove = useCallback(
      (photoUrl: string) => onRemovePhoto(branch.id, photoUrl),
      [branch.id, onRemovePhoto]
    );

    return (
      <View style={styles.branchCard}>
        <View style={styles.branchHeader}>
          <Text style={styles.branchName}>{branch.name}</Text>
          <View style={styles.branchActions}>
            <TouchableOpacity onPress={() => onEdit(branch)}>
              <Text style={styles.editButton}>{t('common.edit')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => onDelete(branch.id, branch.name)}>
              <Text style={styles.deleteButton}>{t('common.delete')}</Text>
            </TouchableOpacity>
          </View>
        </View>
        <Text style={styles.branchAddress}>{branch.address}</Text>
        {branch.metroStation && (
          <View style={styles.metroRow}>
            <Text style={styles.metroIcon}>Ⓜ</Text>
            <Text style={styles.branchMetro}>{branch.metroStation}</Text>
          </View>
        )}
        {branch.equipment.length > 0 && (
          <View style={styles.equipmentContainer}>
            {branch.equipment.map(eq => (
              <View key={eq} style={styles.equipmentBadge}>
                <Text style={styles.equipmentText}>{eq}</Text>
              </View>
            ))}
          </View>
        )}
        <BranchPhotoGallery
          photos={branch.photos}
          editable
          onAdd={handleAdd}
          onRemove={handleRemove}
        />
        <TouchableOpacity
          style={styles.cheatSheetButton}
          onPress={() => onOpenCheatSheet(branch)}
          accessibilityRole="button">
          <Text style={styles.cheatSheetButtonText}>{t('cheatSheet.openEditor')}</Text>
          <Text style={styles.cheatSheetChevron}>›</Text>
        </TouchableOpacity>
      </View>
    );
  }
);

export const BranchManagementScreen: React.FC<Props> = ({ route, navigation }) => {
  const { businessId } = route.params;
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useThemeColors();
  const ownerId = useAuthStore(s => s.user?.id);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAddingBranch, setIsAddingBranch] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState<CityCode>(DEFAULT_CITY);
  const [metroStation, setMetroStation] = useState('');
  const [selectedEquipment, setSelectedEquipment] = useState<Equipment[]>([]);

  const [nameError, setNameError] = useState<string | null>(null);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [metroError, setMetroError] = useState<string | null>(null);

  const [addressCoords, setAddressCoords] = useState<GeoPoint | null>(null);
  const [addressLookupStatus, setAddressLookupStatus] = useState<
    'idle' | 'searching' | 'found' | 'notFound' | 'rateLimited'
  >('idle');
  const geocodedKeyRef = useRef<string | null>(null);

  const loadBranches = useCallback(async () => {
    try {
      const data = await BusinessService.getBranches(businessId);
      setBranches(data);
    } catch (error) {
      console.error('Error loading branches:', error);
      showErrorToast(t('branches.errors.loadFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [businessId, t]);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await loadBranches();
    } finally {
      setIsRefreshing(false);
    }
  }, [loadBranches]);

  const resetForm = useCallback(() => {
    setName('');
    setAddress('');
    setCity(DEFAULT_CITY);
    setMetroStation('');
    setSelectedEquipment([]);
    setNameError(null);
    setAddressError(null);
    setMetroError(null);
    setAddressCoords(null);
    setAddressLookupStatus('idle');
    geocodedKeyRef.current = null;
  }, []);

  const closeForm = useCallback(() => {
    setIsAddingBranch(false);
    setEditingBranch(null);
    resetForm();
  }, [resetForm]);

  const openCreateForm = useCallback(() => {
    setEditingBranch(null);
    resetForm();
    setIsAddingBranch(true);
  }, [resetForm]);

  const openEditForm = useCallback((branch: Branch) => {
    setEditingBranch(branch);
    setName(branch.name);
    setAddress(branch.address);
    const editCity = toCityCode(branch.city);
    setCity(editCity);
    setMetroStation(branch.metroStation ?? '');
    setSelectedEquipment(branch.equipment);
    setNameError(null);
    setAddressError(null);
    setMetroError(null);
    setAddressCoords(branch.coordinates);
    setAddressLookupStatus('found');
    geocodedKeyRef.current = `${branch.address.trim()}|${editCity}`;
    setIsAddingBranch(true);
  }, []);

  const toggleHeaderForm = useCallback(() => {
    if (isAddingBranch) {
      closeForm();
    } else {
      openCreateForm();
    }
  }, [isAddingBranch, closeForm, openCreateForm]);

  const validateForm = (): boolean => {
    let isValid = true;

    if (!name.trim()) {
      setNameError(t('branches.form.nameRequired'));
      isValid = false;
    } else {
      setNameError(null);
    }

    if (!address.trim()) {
      setAddressError(t('branches.form.addressRequired'));
      isValid = false;
    } else {
      setAddressError(null);
    }

    if (MetroService.hasMetro(city) && !metroStation.trim()) {
      setMetroError(t('branches.form.metroRequired'));
      isValid = false;
    } else {
      setMetroError(null);
    }

    return isValid;
  };

  useEffect(() => {
    if (!isAddingBranch) return;
    const trimmedAddress = address.trim();
    if (!trimmedAddress) {
      setAddressCoords(null);
      setAddressLookupStatus('idle');
      geocodedKeyRef.current = null;
      return;
    }
    const key = `${trimmedAddress}|${city}`;
    if (geocodedKeyRef.current === key) return;

    // Input no longer matches the last confirmation — invalidate coords and
    // show "searching" immediately so the Save button disables instantly
    // (instead of staying enabled with stale coords for the debounce window).
    setAddressCoords(null);
    setAddressLookupStatus('searching');

    const controller = new AbortController();
    const timeoutId = setTimeout(async () => {
      const outcome = await geocodeAddress(trimmedAddress, city, controller.signal);
      if (controller.signal.aborted) return;
      if (outcome === 'rate_limited') {
        setAddressLookupStatus('rateLimited');
        return;
      }
      geocodedKeyRef.current = key;
      setAddressCoords(outcome);
      setAddressLookupStatus(outcome ? 'found' : 'notFound');
      if (outcome?.formattedAddress && outcome.formattedAddress !== trimmedAddress) {
        geocodedKeyRef.current = `${outcome.formattedAddress}|${city}`;
        setAddress(outcome.formattedAddress);
      }
    }, 1500);

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [address, city, isAddingBranch]);

  const handleSaveBranch = async () => {
    if (!validateForm()) {
      return;
    }

    const trimmedAddress = address.trim();
    const key = `${trimmedAddress}|${city}`;

    // Coords MUST come from the debounced lookup (or unchanged edit). Refuse
    // to fall back to a synchronous geocode here — Yandex may extract a valid
    // address out of a string with trailing garbage, and we'd persist the
    // garbage as the branch address.
    let coordinates: GeoPoint | null = null;
    if (addressCoords && geocodedKeyRef.current === key) {
      coordinates = addressCoords;
    } else if (
      editingBranch &&
      trimmedAddress === editingBranch.address &&
      city === editingBranch.city
    ) {
      coordinates = editingBranch.coordinates;
    }

    if (!coordinates) {
      Alert.alert(
        t('branches.errors.addressNotFoundTitle'),
        t('branches.errors.addressNotConfirmed')
      );
      return;
    }

    setIsSaving(true);

    try {
      if (editingBranch) {
        await BusinessService.updateBranch(editingBranch.id, {
          name: name.trim(),
          address: trimmedAddress,
          city,
          coordinates,
          metroStation: MetroService.hasMetro(city) ? metroStation.trim() : null,
          equipment: selectedEquipment,
        });

        showSuccessToast(t('branches.save.updateSuccess'));
      } else {
        await BusinessService.createBranch({
          businessId,
          name: name.trim(),
          address: trimmedAddress,
          city,
          coordinates,
          metroStation: MetroService.hasMetro(city) ? metroStation.trim() : undefined,
          equipment: selectedEquipment,
        });

        showSuccessToast(t('branches.save.success'));
        void useTutorialStore.getState().refreshFacts();
      }

      closeForm();
      loadBranches();
    } catch (error) {
      console.error('Error saving branch:', error);
      if (isAccountBlocked(error)) {
        void handleApiError(error);
      } else {
        showErrorToast(t('branches.errors.saveFailed'));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteBranch = useCallback(
    (branchId: string, branchName: string) => {
      Alert.alert(t('branches.delete.title'), t('branches.delete.confirm', { name: branchName }), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await BusinessService.deleteBranch(branchId);
              showSuccessToast(t('branches.delete.success'));
              loadBranches();
            } catch (error) {
              if (error instanceof BranchHasActiveJobsError) {
                showErrorToast(t('branches.errors.hasActiveJobs', { count: error.count }));
                return;
              }
              console.error('Error deleting branch:', error);
              showErrorToast(t('branches.errors.deleteFailed'));
            }
          },
        },
      ]);
    },
    [loadBranches, t]
  );

  const toggleEquipment = (equipment: Equipment) => {
    setSelectedEquipment(prev =>
      prev.includes(equipment) ? prev.filter(e => e !== equipment) : [...prev, equipment]
    );
  };

  const handleAddPhoto = useCallback(
    async (branchId: string) => {
      if (!ownerId) {
        showErrorToast(t('businessSetup.errors.notAuthenticated'));
        return;
      }
      const branch = branches.find(b => b.id === branchId);
      const remaining = PHOTO_LIMIT - (branch?.photos.length ?? 0);
      if (remaining <= 0) {
        showErrorToast(t('branchPhotos.limitReached', { max: PHOTO_LIMIT }));
        return;
      }

      const picked = await pickPhotos({
        quality: 0.8,
        selectionLimit: remaining,
      });
      if (!picked) return;
      const shouldProceed = reportRejections(t, picked);
      if (!shouldProceed) return;

      let uploadedCount = 0;
      let lastError: unknown = null;
      for (const asset of picked.accepted) {
        if (!asset.uri) continue;
        try {
          await BusinessService.addBranchPhoto(branchId, ownerId, asset.uri);
          uploadedCount += 1;
        } catch (error) {
          if (error instanceof BranchPhotoLimitError) {
            showErrorToast(t('branchPhotos.limitReached', { max: PHOTO_LIMIT }));
            break;
          }
          console.error('Error adding branch photo:', error);
          lastError = error;
        }
      }

      if (uploadedCount > 0) await loadBranches();

      if (uploadedCount < picked.accepted.length) {
        const detail =
          (lastError as { message?: string } | null)?.message ?? String(lastError ?? '');
        Alert.alert(
          t('photoErrors.uploadFailedTitle'),
          `${t('photoErrors.uploadFailedBody')}${detail ? `\n\n${detail}` : ''}`
        );
      }
    },
    [ownerId, branches, loadBranches, t]
  );

  const handleRemovePhoto = useCallback(
    async (branchId: string, photoUrl: string) => {
      try {
        await BusinessService.removeBranchPhoto(branchId, photoUrl);
        await loadBranches();
      } catch (error) {
        console.error('Error removing branch photo:', error);
        showErrorToast(t('branchPhotos.removeFailed'));
      }
    },
    [loadBranches, t]
  );

  const handleOpenCheatSheet = useCallback(
    (branch: Branch) =>
      navigation.navigate('BranchCheatSheet', { branchId: branch.id, branchName: branch.name }),
    [navigation]
  );

  const renderBranch = useCallback(
    ({ item }: { item: Branch }) => (
      <BranchRow
        branch={item}
        onEdit={openEditForm}
        onDelete={handleDeleteBranch}
        onAddPhoto={handleAddPhoto}
        onRemovePhoto={handleRemovePhoto}
        onOpenCheatSheet={handleOpenCheatSheet}
      />
    ),
    [openEditForm, handleDeleteBranch, handleAddPhoto, handleRemovePhoto, handleOpenCheatSheet]
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const isEditing = editingBranch !== null;
  const formTitle = isEditing ? t('branches.form.editTitle') : t('branches.form.addTitle');
  const saveLabel = isEditing ? t('branches.form.update') : t('branches.form.save');

  // Save is only allowed when the typed address is confirmed by the geocoder
  // OR the user is editing without changing the address. Otherwise we'd risk
  // persisting whatever extra text the user typed past the matched address.
  const trimmedAddressForGate = address.trim();
  const currentAddressKey = `${trimmedAddressForGate}|${city}`;
  const isAddressConfirmed =
    (addressLookupStatus === 'found' &&
      addressCoords !== null &&
      geocodedKeyRef.current === currentAddressKey) ||
    (editingBranch !== null &&
      trimmedAddressForGate === editingBranch.address &&
      city === editingBranch.city);
  const isSaveDisabled = isSaving || !isAddressConfirmed;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('branches.title')}</Text>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }>
          {isAddingBranch && (
            <View style={styles.formContainer}>
              <Text style={styles.formTitle}>{formTitle}</Text>

              <View style={styles.inputContainer}>
                <Text style={styles.label}>
                  {t('branches.form.name')} <Text style={styles.required}>*</Text>
                </Text>
                <TextInput
                  style={[styles.input, nameError ? styles.inputError : null]}
                  placeholder={t('branches.form.namePlaceholder')}
                  value={name}
                  onChangeText={text => {
                    setName(text);
                    setNameError(null);
                  }}
                  maxLength={SHORT_TEXT_MAX_LENGTH}
                  editable={!isSaving}
                  returnKeyType="done"
                />
                {nameError && <Text style={styles.errorText}>{nameError}</Text>}
              </View>

              <View style={styles.inputContainer}>
                <Text style={styles.label}>
                  {t('branches.form.address')} <Text style={styles.required}>*</Text>
                </Text>
                <TextInput
                  style={[styles.input, addressError ? styles.inputError : null]}
                  placeholder={t('branches.form.addressPlaceholder')}
                  value={address}
                  onChangeText={text => {
                    setAddress(text);
                    setAddressError(null);
                  }}
                  maxLength={ADDRESS_MAX_LENGTH}
                  editable={!isSaving}
                  returnKeyType="done"
                />
                {addressError && <Text style={styles.errorText}>{addressError}</Text>}
                {addressLookupStatus === 'searching' && (
                  <Text style={styles.addressHintMuted}>
                    {t('branches.form.addressLookup.searching', { defaultValue: 'Ищем адрес…' })}
                  </Text>
                )}
                {addressLookupStatus === 'found' && (
                  <Text style={styles.addressHintFound}>
                    {t('branches.form.addressLookup.found', {
                      defaultValue: 'Адрес найден — внизу подсказки по метро',
                    })}
                  </Text>
                )}
                {addressLookupStatus === 'notFound' && (
                  <Text style={styles.addressHintNotFound}>
                    {t('branches.form.addressLookup.notFound', {
                      defaultValue: 'Адрес не найден — уточните формулировку',
                    })}
                  </Text>
                )}
                {addressLookupStatus === 'rateLimited' && (
                  <Text style={styles.addressHintNotFound}>
                    {t('branches.form.addressLookup.rateLimited', {
                      defaultValue: 'Геокодер перегружен — попробуйте через несколько секунд',
                    })}
                  </Text>
                )}
              </View>

              <View style={styles.inputContainer}>
                <Text style={styles.label}>
                  {t('branches.form.city')} <Text style={styles.required}>*</Text>
                </Text>
                <CityPicker
                  value={city}
                  onChange={nextCity => {
                    setCity(nextCity);
                    setMetroStation('');
                  }}
                />
              </View>

              <View style={styles.inputContainer}>
                <Text style={styles.label}>
                  {t('branches.form.metro')}
                  {MetroService.hasMetro(city) && <Text style={styles.required}> *</Text>}
                </Text>
                <MetroSelector
                  city={city}
                  value={metroStation || null}
                  onChange={value => {
                    setMetroStation(value ?? '');
                    if (value) setMetroError(null);
                  }}
                  userLocation={addressCoords ?? undefined}
                  hideAnyOption
                />
                {metroError && <Text style={styles.errorText}>{metroError}</Text>}
              </View>

              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('branches.form.equipment')}</Text>
                <EquipmentChips
                  selected={selectedEquipment}
                  onToggle={brand => toggleEquipment(brand as Equipment)}
                  disabled={isSaving}
                />
              </View>

              <TouchableOpacity
                style={[styles.saveButton, isSaveDisabled && styles.saveButtonDisabled]}
                onPress={handleSaveBranch}
                disabled={isSaveDisabled}>
                {isSaving ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <Text style={styles.saveButtonText}>{saveLabel}</Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.branchesSection}>
            <Text style={styles.sectionTitle}>
              {t('branches.sectionTitle', { count: branches.length })}
            </Text>
            {branches.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>{t('branches.empty')}</Text>
                <Text style={styles.emptySubtext}>{t('branches.addFirst')}</Text>
                <TouchableOpacity style={styles.emptyCta} onPress={openCreateForm}>
                  <Text style={styles.emptyCtaText}>{t('branches.add')}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <FlatList
                data={branches}
                renderItem={renderBranch}
                keyExtractor={item => item.id}
                scrollEnabled={false}
              />
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <AddFab
        onPress={toggleHeaderForm}
        accessibilityLabel={isAddingBranch ? t('common.cancel') : t('branches.add')}
        iconName={isAddingBranch ? 'close' : 'plus'}
        tutorialKey="branches.add"
      />
    </SafeAreaView>
  );
};

const useStyles = makeStyles(colors => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
  },
  flex: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 96,
  },
  formContainer: {
    padding: 20,
    backgroundColor: colors.surface,
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  formTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 20,
  },
  inputContainer: {
    marginBottom: 16,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 8,
  },
  required: {
    color: colors.error,
  },
  input: {
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    backgroundColor: colors.surface,
  },
  inputError: {
    borderColor: colors.error,
  },
  errorText: {
    color: colors.error,
    fontSize: 12,
    marginTop: 4,
  },
  addressHintMuted: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 4,
  },
  addressHintFound: {
    color: colors.success,
    fontSize: 12,
    marginTop: 4,
  },
  addressHintNotFound: {
    color: colors.warning,
    fontSize: 12,
    marginTop: 4,
  },
  hint: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 4,
  },
  coordinatesRow: {
    flexDirection: 'row',
    gap: 12,
  },
  coordinateInput: {
    flex: 1,
  },
  equipmentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  equipmentChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  equipmentChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  equipmentChipText: {
    fontSize: 14,
    color: colors.text,
  },
  equipmentChipTextSelected: {
    color: colors.onPrimary,
  },
  saveButton: {
    backgroundColor: colors.primary,
    padding: 16,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: 8,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  branchesSection: {
    padding: 20,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 16,
  },
  emptyContainer: {
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 16,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
  },
  emptyCta: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
  },
  emptyCtaText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  branchCard: {
    backgroundColor: colors.surface,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  branchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  branchName: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    flex: 1,
  },
  cheatSheetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  cheatSheetButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.primary,
  },
  cheatSheetChevron: {
    fontSize: 20,
    color: colors.textSecondary,
  },
  branchActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  editButton: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  deleteButton: {
    color: colors.error,
    fontSize: 14,
  },
  branchAddress: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  metroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  metroIcon: {
    fontSize: 16,
    marginRight: 4,
    color: colors.primary,
  },
  branchMetro: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  equipmentContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  equipmentBadge: {
    backgroundColor: colors.backgroundSecondary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  equipmentText: {
    fontSize: 12,
    color: colors.text,
  },
}));
