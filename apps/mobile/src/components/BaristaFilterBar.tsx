import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Modal, Platform, Pressable } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import type {
  BaristaFilters,
  ShiftTime,
  DayOfWeek,
  WorkloadType,
  BrewingMethod,
} from '@bystrobarista/core/types/baristaProfile';
import {
  BREWING_METHODS,
  DAYS_OF_WEEK,
  WORKLOAD_TYPES,
} from '@bystrobarista/core/types/baristaProfile';
import type { Equipment } from '@bystrobarista/core/types/business';
import { DEFAULT_CITY, getCityLabel, type CityCode } from '@bystrobarista/core/types/city';
import { EQUIPMENT_TYPES } from '@bystrobarista/core/config/constants';
import { MetroSelector, METRO_ANY } from './MetroSelector';
import { CityPickerModal } from './CityPicker';
import { makeStyles, useTheme } from '../theme/ThemeContext';

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(s: string | undefined): Date {
  if (!s) return new Date();
  const parsed = new Date(s);
  return isNaN(parsed.getTime()) ? new Date() : parsed;
}

type BaristaFilterBarProps = {
  onFilterChange: (filters: BaristaFilters) => void;
  currentFilters: BaristaFilters;
  branchMetroStations?: string[];
  branchCities?: CityCode[];
};

const EQUIPMENT_OPTIONS: readonly Equipment[] = EQUIPMENT_TYPES;

const SHIFT_OPTIONS: { value: ShiftTime; labelKey: string }[] = [
  { value: 'morning', labelKey: 'shiftTimes.morning' },
  { value: 'afternoon', labelKey: 'shiftTimes.afternoon' },
  { value: 'evening', labelKey: 'shiftTimes.evening' },
  { value: 'night', labelKey: 'shiftTimes.night' },
];

const EXPERIENCE_OPTIONS: { value: number; label?: string }[] = [
  { value: 0 },
  { value: 1, label: '1+' },
  { value: 3, label: '3+' },
  { value: 5, label: '5+' },
  { value: 10, label: '10+' },
];

const HOURLY_CAP_OPTIONS = [
  { value: 300, amount: '300' },
  { value: 500, amount: '500' },
  { value: 800, amount: '800' },
  { value: 1000, amount: '1000' },
  { value: 1500, amount: '1500' },
];

const arraysEqualAsSet = (a?: string[], b?: string[]): boolean => {
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every(v => setB.has(v));
};

const dedupe = (values: string[]): string[] => Array.from(new Set(values));

export const BaristaFilterBar = React.memo<BaristaFilterBarProps>(
  ({ onFilterChange, currentFilters, branchMetroStations, branchCities }) => {
    const { t, i18n } = useTranslation();
    const styles = useStyles();
    const { theme } = useTheme();
    const [showEquipmentModal, setShowEquipmentModal] = useState(false);
    const [showShiftModal, setShowShiftModal] = useState(false);
    const [showExperienceModal, setShowExperienceModal] = useState(false);
    const [showHourlyCapModal, setShowHourlyCapModal] = useState(false);
    const [showCityModal, setShowCityModal] = useState(false);
    const [showAvailableFromModal, setShowAvailableFromModal] = useState(false);
    const [showWorkloadModal, setShowWorkloadModal] = useState(false);
    const [showBrewingModal, setShowBrewingModal] = useState(false);
    const [showDaysModal, setShowDaysModal] = useState(false);
    const [pendingAvailableFrom, setPendingAvailableFrom] = useState<Date>(() =>
      parseIsoDate(currentFilters.availableFromDateMax)
    );

    const branchPresetActive = useMemo(
      () =>
        !!branchMetroStations &&
        branchMetroStations.length > 0 &&
        arraysEqualAsSet(currentFilters.metroStations, dedupe(branchMetroStations)),
      [branchMetroStations, currentFilters.metroStations]
    );

    const handleBranchPresetToggle = useCallback(() => {
      if (!branchMetroStations || branchMetroStations.length === 0) return;
      if (branchPresetActive) {
        onFilterChange({
          ...currentFilters,
          metroStations: undefined,
          branchCitiesAny: undefined,
        });
      } else {
        onFilterChange({
          ...currentFilters,
          metroStations: dedupe(branchMetroStations),
          branchCitiesAny:
            branchCities && branchCities.length > 0 ? Array.from(new Set(branchCities)) : undefined,
        });
      }
    }, [branchMetroStations, branchCities, branchPresetActive, currentFilters, onFilterChange]);

    const handleEquipmentToggle = useCallback(
      (equipment: Equipment) => {
        const current = currentFilters.equipment || [];
        const next = current.includes(equipment)
          ? current.filter(e => e !== equipment)
          : [...current, equipment];
        onFilterChange({
          ...currentFilters,
          equipment: next.length > 0 ? next : undefined,
        });
      },
      [currentFilters, onFilterChange]
    );

    const handleClearEquipment = useCallback(() => {
      onFilterChange({ ...currentFilters, equipment: undefined });
      setShowEquipmentModal(false);
    }, [currentFilters, onFilterChange]);

    const handleMetroChange = useCallback(
      (stationNames: string[]) => {
        const real = stationNames.filter(s => s !== METRO_ANY);
        onFilterChange({
          ...currentFilters,
          metroStations: real.length > 0 ? real : undefined,
        });
      },
      [currentFilters, onFilterChange]
    );

    const handleShiftToggle = useCallback(
      (shift: ShiftTime) => {
        const current = currentFilters.shiftTimes || [];
        const next = current.includes(shift)
          ? current.filter(s => s !== shift)
          : [...current, shift];
        onFilterChange({
          ...currentFilters,
          shiftTimes: next.length > 0 ? next : undefined,
        });
      },
      [currentFilters, onFilterChange]
    );

    const handleClearShifts = useCallback(() => {
      onFilterChange({ ...currentFilters, shiftTimes: undefined });
      setShowShiftModal(false);
    }, [currentFilters, onFilterChange]);

    const handleExperienceSelect = useCallback(
      (years: number) => {
        onFilterChange({
          ...currentFilters,
          minYearsExperience: years === 0 ? undefined : years,
        });
        setShowExperienceModal(false);
      },
      [currentFilters, onFilterChange]
    );

    const handleHourlyCapSelect = useCallback(
      (cap?: number) => {
        onFilterChange({ ...currentFilters, hourlyRateMax: cap });
        setShowHourlyCapModal(false);
      },
      [currentFilters, onFilterChange]
    );

    const handleCitySelect = useCallback(
      (nextCity: CityCode | undefined) => {
        onFilterChange({ ...currentFilters, city: nextCity, metroStations: undefined });
        setShowCityModal(false);
      },
      [currentFilters, onFilterChange]
    );

    const handleAvailableFromApply = useCallback(() => {
      onFilterChange({
        ...currentFilters,
        availableFromDateMax: toIsoDate(pendingAvailableFrom),
      });
      setShowAvailableFromModal(false);
    }, [currentFilters, onFilterChange, pendingAvailableFrom]);

    const handleAvailableFromReset = useCallback(() => {
      onFilterChange({ ...currentFilters, availableFromDateMax: undefined });
      setShowAvailableFromModal(false);
    }, [currentFilters, onFilterChange]);

    const handleWorkloadToggle = useCallback(
      (workload: WorkloadType) => {
        const current = currentFilters.workloadTypesAny || [];
        const next = current.includes(workload)
          ? current.filter(w => w !== workload)
          : [...current, workload];
        onFilterChange({
          ...currentFilters,
          workloadTypesAny: next.length > 0 ? next : undefined,
        });
      },
      [currentFilters, onFilterChange]
    );

    const handleClearWorkload = useCallback(() => {
      onFilterChange({ ...currentFilters, workloadTypesAny: undefined });
      setShowWorkloadModal(false);
    }, [currentFilters, onFilterChange]);

    const handleBrewingToggle = useCallback(
      (method: BrewingMethod) => {
        const current = currentFilters.brewingMethodsAny || [];
        const next = current.includes(method)
          ? current.filter(m => m !== method)
          : [...current, method];
        onFilterChange({
          ...currentFilters,
          brewingMethodsAny: next.length > 0 ? next : undefined,
        });
      },
      [currentFilters, onFilterChange]
    );

    const handleClearBrewing = useCallback(() => {
      onFilterChange({ ...currentFilters, brewingMethodsAny: undefined });
      setShowBrewingModal(false);
    }, [currentFilters, onFilterChange]);

    const handleDayToggle = useCallback(
      (day: DayOfWeek) => {
        const current = currentFilters.availableDaysAny || [];
        const next = current.includes(day) ? current.filter(d => d !== day) : [...current, day];
        onFilterChange({
          ...currentFilters,
          availableDaysAny: next.length > 0 ? next : undefined,
        });
      },
      [currentFilters, onFilterChange]
    );

    const handleClearDays = useCallback(() => {
      onFilterChange({ ...currentFilters, availableDaysAny: undefined });
      setShowDaysModal(false);
    }, [currentFilters, onFilterChange]);

    const selectedEquipmentCount = currentFilters.equipment?.length || 0;
    const selectedShiftCount = currentFilters.shiftTimes?.length || 0;
    const hasMinExperience = currentFilters.minYearsExperience !== undefined;
    const hasHourlyCap = currentFilters.hourlyRateMax !== undefined;
    const activeCity: CityCode = currentFilters.city ?? DEFAULT_CITY;
    const hasCity = currentFilters.city !== undefined;

    const experienceLabel = hasMinExperience
      ? t('baristaFilterBar.experienceWithValue', {
          value: currentFilters.minYearsExperience,
          defaultValue: `Опыт ${currentFilters.minYearsExperience}+`,
        })
      : t('baristaFilterBar.experience', { defaultValue: 'Опыт' });
    const hourlyCapLabel = hasHourlyCap
      ? t('baristaFilterBar.hourlyCap', {
          amount: currentFilters.hourlyRateMax?.toLocaleString('ru-RU'),
          defaultValue: `до ₽${currentFilters.hourlyRateMax?.toLocaleString('ru-RU')}/час`,
        })
      : t('baristaFilterBar.hourlyCapPlaceholder', { defaultValue: 'До ₽/час' });
    const cityLabel = hasCity
      ? t('baristaFilterBar.city', {
          name: getCityLabel(activeCity, i18n.language),
          defaultValue: `Город: ${getCityLabel(activeCity, i18n.language)}`,
        })
      : t('baristaFilterBar.cityPlaceholder', { defaultValue: 'Город' });

    const showBranchPreset = !!branchMetroStations && branchMetroStations.length > 0;

    return (
      <View style={styles.container}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}>
          {showBranchPreset && (
            <TouchableOpacity
              style={[styles.filterChip, branchPresetActive && styles.filterChipActive]}
              onPress={handleBranchPresetToggle}>
              <Text
                style={[styles.filterChipText, branchPresetActive && styles.filterChipTextActive]}>
                {t('baristaFilterBar.branchPreset', { defaultValue: 'У моих точек' })}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.filterChip, selectedEquipmentCount > 0 && styles.filterChipActive]}
            onPress={() => setShowEquipmentModal(true)}>
            <Text
              style={[
                styles.filterChipText,
                selectedEquipmentCount > 0 && styles.filterChipTextActive,
              ]}>
              {t('baristaFilterBar.equipment', { defaultValue: 'Оборудование' })}
              {selectedEquipmentCount > 0 && ` (${selectedEquipmentCount})`}
            </Text>
          </TouchableOpacity>

          <View style={styles.metroSelectorContainer}>
            <MetroSelector
              multiSelect
              city={activeCity}
              value={currentFilters.metroStations ?? []}
              onChange={handleMetroChange}
              placeholder={t('baristaFilterBar.metroPlaceholder', { defaultValue: 'Метро' })}
            />
          </View>

          <TouchableOpacity
            style={[styles.filterChip, selectedShiftCount > 0 && styles.filterChipActive]}
            onPress={() => setShowShiftModal(true)}>
            <Text
              style={[
                styles.filterChipText,
                selectedShiftCount > 0 && styles.filterChipTextActive,
              ]}>
              {t('baristaFilterBar.shift', { defaultValue: 'Смена' })}
              {selectedShiftCount > 0 && ` (${selectedShiftCount})`}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, hasMinExperience && styles.filterChipActive]}
            onPress={() => setShowExperienceModal(true)}>
            <Text style={[styles.filterChipText, hasMinExperience && styles.filterChipTextActive]}>
              {experienceLabel}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, hasHourlyCap && styles.filterChipActive]}
            onPress={() => setShowHourlyCapModal(true)}>
            <Text style={[styles.filterChipText, hasHourlyCap && styles.filterChipTextActive]}>
              {hourlyCapLabel}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, hasCity && styles.filterChipActive]}
            onPress={() => setShowCityModal(true)}>
            <Text style={[styles.filterChipText, hasCity && styles.filterChipTextActive]}>
              {cityLabel}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterChip,
              currentFilters.availableFromDateMax ? styles.filterChipActiveRow : null,
              currentFilters.availableFromDateMax ? styles.filterChipActive : null,
            ]}
            onPress={() => {
              setPendingAvailableFrom(parseIsoDate(currentFilters.availableFromDateMax));
              setShowAvailableFromModal(true);
            }}>
            <Text
              style={[
                styles.filterChipText,
                currentFilters.availableFromDateMax ? styles.filterChipTextActive : null,
              ]}>
              {currentFilters.availableFromDateMax
                ? t('baristaFilterBar.availableFromFormat', {
                    date: new Date(currentFilters.availableFromDateMax).toLocaleDateString('ru-RU'),
                  })
                : t('baristaFilterBar.availableFrom')}
            </Text>
            {currentFilters.availableFromDateMax && (
              <TouchableOpacity
                style={styles.filterChipClear}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel={t('baristaFilterBar.reset')}
                onPress={handleAvailableFromReset}>
                <Text style={styles.filterChipClearText}>✕</Text>
              </TouchableOpacity>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterChip,
              (currentFilters.workloadTypesAny?.length ?? 0) > 0 && styles.filterChipActive,
            ]}
            onPress={() => setShowWorkloadModal(true)}>
            <Text
              style={[
                styles.filterChipText,
                (currentFilters.workloadTypesAny?.length ?? 0) > 0 && styles.filterChipTextActive,
              ]}>
              {t('baristaFilterBar.workload')}
              {(currentFilters.workloadTypesAny?.length ?? 0) > 0 &&
                ` (${currentFilters.workloadTypesAny?.length})`}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterChip,
              (currentFilters.brewingMethodsAny?.length ?? 0) > 0 && styles.filterChipActive,
            ]}
            onPress={() => setShowBrewingModal(true)}>
            <Text
              style={[
                styles.filterChipText,
                (currentFilters.brewingMethodsAny?.length ?? 0) > 0 && styles.filterChipTextActive,
              ]}>
              {t('baristaFilterBar.brewing')}
              {(currentFilters.brewingMethodsAny?.length ?? 0) > 0 &&
                ` (${currentFilters.brewingMethodsAny?.length})`}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterChip,
              (currentFilters.availableDaysAny?.length ?? 0) > 0 && styles.filterChipActive,
            ]}
            onPress={() => setShowDaysModal(true)}>
            <Text
              style={[
                styles.filterChipText,
                (currentFilters.availableDaysAny?.length ?? 0) > 0 && styles.filterChipTextActive,
              ]}>
              {t('baristaFilterBar.days')}
              {(currentFilters.availableDaysAny?.length ?? 0) > 0 &&
                ` (${currentFilters.availableDaysAny?.length})`}
            </Text>
          </TouchableOpacity>
        </ScrollView>

        <Modal
          visible={showEquipmentModal}
          animationType="slide"
          transparent
          onRequestClose={() => setShowEquipmentModal(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setShowEquipmentModal(false)}>
            <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {t('baristaFilterBar.chooseEquipment', { defaultValue: 'Выберите оборудование' })}
                </Text>
                <TouchableOpacity onPress={() => setShowEquipmentModal(false)}>
                  <Text style={styles.closeButton}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.optionScroll}
                contentContainerStyle={styles.optionList}
                showsVerticalScrollIndicator={false}>
                {EQUIPMENT_OPTIONS.map(equipment => {
                  const isSelected = currentFilters.equipment?.includes(equipment) || false;
                  return (
                    <TouchableOpacity
                      key={equipment}
                      style={[styles.optionItem, isSelected && styles.optionItemSelected]}
                      onPress={() => handleEquipmentToggle(equipment)}>
                      <Text
                        style={[
                          styles.optionItemText,
                          isSelected && styles.optionItemTextSelected,
                        ]}>
                        {equipment}
                      </Text>
                      {isSelected && <Text style={styles.checkmark}>✓</Text>}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.modalButtonsRow}>
                {selectedEquipmentCount > 0 && (
                  <TouchableOpacity
                    style={[styles.doneButton, styles.clearButton]}
                    onPress={handleClearEquipment}>
                    <Text style={[styles.doneButtonText, styles.clearButtonText]}>
                      {t('baristaFilterBar.clear', { defaultValue: 'Очистить' })}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.doneButton, selectedEquipmentCount > 0 && styles.doneButtonHalf]}
                  onPress={() => setShowEquipmentModal(false)}>
                  <Text style={styles.doneButtonText}>
                    {t('baristaFilterBar.done', { defaultValue: 'Готово' })}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </Pressable>
        </Modal>

        <Modal
          visible={showShiftModal}
          animationType="slide"
          transparent
          onRequestClose={() => setShowShiftModal(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setShowShiftModal(false)}>
            <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {t('baristaFilterBar.chooseShift', { defaultValue: 'Выберите смену' })}
                </Text>
                <TouchableOpacity onPress={() => setShowShiftModal(false)}>
                  <Text style={styles.closeButton}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.optionList}>
                {SHIFT_OPTIONS.map(option => {
                  const isSelected = currentFilters.shiftTimes?.includes(option.value) || false;
                  return (
                    <TouchableOpacity
                      key={option.value}
                      style={[styles.optionItem, isSelected && styles.optionItemSelected]}
                      onPress={() => handleShiftToggle(option.value)}>
                      <Text
                        style={[
                          styles.optionItemText,
                          isSelected && styles.optionItemTextSelected,
                        ]}>
                        {t(option.labelKey)}
                      </Text>
                      {isSelected && <Text style={styles.checkmark}>✓</Text>}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.modalButtonsRow}>
                {selectedShiftCount > 0 && (
                  <TouchableOpacity
                    style={[styles.doneButton, styles.clearButton]}
                    onPress={handleClearShifts}>
                    <Text style={[styles.doneButtonText, styles.clearButtonText]}>
                      {t('baristaFilterBar.clear', { defaultValue: 'Очистить' })}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.doneButton, selectedShiftCount > 0 && styles.doneButtonHalf]}
                  onPress={() => setShowShiftModal(false)}>
                  <Text style={styles.doneButtonText}>
                    {t('baristaFilterBar.done', { defaultValue: 'Готово' })}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </Pressable>
        </Modal>

        <Modal
          visible={showExperienceModal}
          animationType="slide"
          transparent
          onRequestClose={() => setShowExperienceModal(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setShowExperienceModal(false)}>
            <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {t('baristaFilterBar.chooseExperience', { defaultValue: 'Минимальный опыт' })}
                </Text>
                <TouchableOpacity onPress={() => setShowExperienceModal(false)}>
                  <Text style={styles.closeButton}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.optionList}>
                {EXPERIENCE_OPTIONS.map(option => {
                  const isSelected =
                    option.value === 0
                      ? currentFilters.minYearsExperience === undefined
                      : currentFilters.minYearsExperience === option.value;
                  const label =
                    option.value === 0
                      ? t('baristaFilterBar.experienceAny', { defaultValue: 'Любой' })
                      : (option.label ?? `${option.value}+`);
                  return (
                    <TouchableOpacity
                      key={option.value}
                      style={[styles.optionItem, isSelected && styles.optionItemSelected]}
                      onPress={() => handleExperienceSelect(option.value)}>
                      <Text
                        style={[
                          styles.optionItemText,
                          isSelected && styles.optionItemTextSelected,
                        ]}>
                        {label}
                      </Text>
                      {isSelected && <Text style={styles.checkmark}>✓</Text>}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </Pressable>
        </Modal>

        <Modal
          visible={showHourlyCapModal}
          animationType="slide"
          transparent
          onRequestClose={() => setShowHourlyCapModal(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setShowHourlyCapModal(false)}>
            <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {t('baristaFilterBar.chooseHourlyCap', { defaultValue: 'Максимальная ставка' })}
                </Text>
                <TouchableOpacity onPress={() => setShowHourlyCapModal(false)}>
                  <Text style={styles.closeButton}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.optionList}>
                {HOURLY_CAP_OPTIONS.map(option => {
                  const isSelected = currentFilters.hourlyRateMax === option.value;
                  return (
                    <TouchableOpacity
                      key={option.value}
                      style={[styles.optionItem, isSelected && styles.optionItemSelected]}
                      onPress={() => handleHourlyCapSelect(option.value)}>
                      <Text
                        style={[
                          styles.optionItemText,
                          isSelected && styles.optionItemTextSelected,
                        ]}>
                        {t('baristaFilterBar.hourlyCapOption', {
                          amount: option.amount,
                          defaultValue: `до ₽${option.amount}`,
                        })}
                      </Text>
                      {isSelected && <Text style={styles.checkmark}>✓</Text>}
                    </TouchableOpacity>
                  );
                })}
              </View>

              {hasHourlyCap && (
                <TouchableOpacity
                  style={styles.resetButton}
                  onPress={() => handleHourlyCapSelect(undefined)}>
                  <Text style={styles.resetButtonText}>
                    {t('baristaFilterBar.reset', { defaultValue: 'Сбросить' })}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </Pressable>
        </Modal>

        <CityPickerModal
          visible={showCityModal}
          value={currentFilters.city}
          onSelect={handleCitySelect}
          onClose={() => setShowCityModal(false)}
          allowAny
        />

        <Modal
          visible={showAvailableFromModal}
          animationType="slide"
          transparent
          onRequestClose={() => setShowAvailableFromModal(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setShowAvailableFromModal(false)}>
            <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{t('baristaFilterBar.chooseAvailableFrom')}</Text>
                <TouchableOpacity onPress={() => setShowAvailableFromModal(false)}>
                  <Text style={styles.closeButton}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.datePickerWrap}>
                <DateTimePicker
                  value={pendingAvailableFrom}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'inline' : 'default'}
                  themeVariant={theme}
                  minimumDate={new Date()}
                  onChange={(_event, selected) => {
                    if (selected) setPendingAvailableFrom(selected);
                  }}
                />
              </View>

              <TouchableOpacity style={styles.doneButton} onPress={handleAvailableFromApply}>
                <Text style={styles.doneButtonText}>
                  {t('baristaFilterBar.apply', { defaultValue: 'Применить' })}
                </Text>
              </TouchableOpacity>
              {currentFilters.availableFromDateMax && (
                <TouchableOpacity style={styles.resetButton} onPress={handleAvailableFromReset}>
                  <Text style={styles.resetButtonText}>
                    {t('baristaFilterBar.reset', { defaultValue: 'Сбросить' })}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </Pressable>
        </Modal>

        <Modal
          visible={showWorkloadModal}
          animationType="slide"
          transparent
          onRequestClose={() => setShowWorkloadModal(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setShowWorkloadModal(false)}>
            <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{t('baristaFilterBar.chooseWorkload')}</Text>
                <TouchableOpacity onPress={() => setShowWorkloadModal(false)}>
                  <Text style={styles.closeButton}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.optionList}>
                {WORKLOAD_TYPES.map(workload => {
                  const isSelected = currentFilters.workloadTypesAny?.includes(workload) || false;
                  return (
                    <TouchableOpacity
                      key={workload}
                      style={[styles.optionItem, isSelected && styles.optionItemSelected]}
                      onPress={() => handleWorkloadToggle(workload)}>
                      <Text
                        style={[
                          styles.optionItemText,
                          isSelected && styles.optionItemTextSelected,
                        ]}>
                        {t(`workloadType.${workload}`)}
                      </Text>
                      {isSelected && <Text style={styles.checkmark}>✓</Text>}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.modalButtonsRow}>
                {(currentFilters.workloadTypesAny?.length ?? 0) > 0 && (
                  <TouchableOpacity
                    style={[styles.doneButton, styles.clearButton]}
                    onPress={handleClearWorkload}>
                    <Text style={[styles.doneButtonText, styles.clearButtonText]}>
                      {t('baristaFilterBar.clear', { defaultValue: 'Очистить' })}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[
                    styles.doneButton,
                    (currentFilters.workloadTypesAny?.length ?? 0) > 0 && styles.doneButtonHalf,
                  ]}
                  onPress={() => setShowWorkloadModal(false)}>
                  <Text style={styles.doneButtonText}>
                    {t('baristaFilterBar.done', { defaultValue: 'Готово' })}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </Pressable>
        </Modal>

        <Modal
          visible={showBrewingModal}
          animationType="slide"
          transparent
          onRequestClose={() => setShowBrewingModal(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setShowBrewingModal(false)}>
            <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{t('baristaFilterBar.chooseBrewing')}</Text>
                <TouchableOpacity onPress={() => setShowBrewingModal(false)}>
                  <Text style={styles.closeButton}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.optionList}>
                {BREWING_METHODS.map(method => {
                  const isSelected = currentFilters.brewingMethodsAny?.includes(method) || false;
                  return (
                    <TouchableOpacity
                      key={method}
                      style={[styles.optionItem, isSelected && styles.optionItemSelected]}
                      onPress={() => handleBrewingToggle(method)}>
                      <Text
                        style={[
                          styles.optionItemText,
                          isSelected && styles.optionItemTextSelected,
                        ]}>
                        {t(`brewingMethod.${method}`)}
                      </Text>
                      {isSelected && <Text style={styles.checkmark}>✓</Text>}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.modalButtonsRow}>
                {(currentFilters.brewingMethodsAny?.length ?? 0) > 0 && (
                  <TouchableOpacity
                    style={[styles.doneButton, styles.clearButton]}
                    onPress={handleClearBrewing}>
                    <Text style={[styles.doneButtonText, styles.clearButtonText]}>
                      {t('baristaFilterBar.clear', { defaultValue: 'Очистить' })}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[
                    styles.doneButton,
                    (currentFilters.brewingMethodsAny?.length ?? 0) > 0 && styles.doneButtonHalf,
                  ]}
                  onPress={() => setShowBrewingModal(false)}>
                  <Text style={styles.doneButtonText}>
                    {t('baristaFilterBar.done', { defaultValue: 'Готово' })}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </Pressable>
        </Modal>

        <Modal
          visible={showDaysModal}
          animationType="slide"
          transparent
          onRequestClose={() => setShowDaysModal(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setShowDaysModal(false)}>
            <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{t('baristaFilterBar.chooseDays')}</Text>
                <TouchableOpacity onPress={() => setShowDaysModal(false)}>
                  <Text style={styles.closeButton}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.optionList}>
                {DAYS_OF_WEEK.map(day => {
                  const isSelected = currentFilters.availableDaysAny?.includes(day) || false;
                  return (
                    <TouchableOpacity
                      key={day}
                      style={[styles.optionItem, isSelected && styles.optionItemSelected]}
                      onPress={() => handleDayToggle(day)}>
                      <Text
                        style={[
                          styles.optionItemText,
                          isSelected && styles.optionItemTextSelected,
                        ]}>
                        {t(`dayOfWeek.${day}`)}
                      </Text>
                      {isSelected && <Text style={styles.checkmark}>✓</Text>}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.modalButtonsRow}>
                {(currentFilters.availableDaysAny?.length ?? 0) > 0 && (
                  <TouchableOpacity
                    style={[styles.doneButton, styles.clearButton]}
                    onPress={handleClearDays}>
                    <Text style={[styles.doneButtonText, styles.clearButtonText]}>
                      {t('baristaFilterBar.clear', { defaultValue: 'Очистить' })}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[
                    styles.doneButton,
                    (currentFilters.availableDaysAny?.length ?? 0) > 0 && styles.doneButtonHalf,
                  ]}
                  onPress={() => setShowDaysModal(false)}>
                  <Text style={styles.doneButtonText}>
                    {t('baristaFilterBar.done', { defaultValue: 'Готово' })}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </Pressable>
        </Modal>
      </View>
    );
  }
);

const useStyles = makeStyles(colors => ({
  container: {
    backgroundColor: colors.surface,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipActiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterChipClear: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipClearText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.onPrimary,
    lineHeight: 12,
  },
  filterChipText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.text,
  },
  filterChipTextActive: {
    color: colors.onPrimary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '60%',
    paddingBottom: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
  },
  closeButton: {
    fontSize: 24,
    color: colors.textSecondary,
  },
  optionScroll: {
    flexShrink: 1,
  },
  optionList: {
    padding: 16,
  },
  optionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    backgroundColor: colors.backgroundSecondary,
    marginBottom: 8,
  },
  optionItemSelected: {
    backgroundColor: colors.primary,
  },
  optionItemText: {
    fontSize: 16,
    color: colors.text,
  },
  optionItemTextSelected: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
  checkmark: {
    fontSize: 18,
    color: colors.onPrimary,
    fontWeight: 'bold',
  },
  doneButton: {
    margin: 16,
    padding: 16,
    borderRadius: 999,
    backgroundColor: colors.primary,
    alignItems: 'center',
  },
  doneButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.onPrimary,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 16,
  },
  doneButtonHalf: {
    flex: 1,
    margin: 0,
  },
  clearButton: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    margin: 0,
  },
  clearButtonText: {
    color: colors.text,
  },
  resetButton: {
    margin: 16,
    padding: 16,
    borderRadius: 999,
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  resetButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  metroSelectorContainer: {
    minWidth: 120,
  },
  datePickerWrap: {
    padding: 16,
    alignItems: 'center',
  },
}));
