import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  TouchableWithoutFeedback,
  Modal,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import DateTimePicker from '@react-native-community/datetimepicker';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RADII } from '@bystrobarista/core/config/constants';
import { BaristaProfileService } from '@bystrobarista/core/services/BaristaProfileService';
import { WorkExperienceService } from '@bystrobarista/core/services/WorkExperienceService';
import { MetroSelector } from '../../components/MetroSelector';
import { CityPicker } from '../../components/CityPicker';
import { normalizePreferredMetroStations } from '@bystrobarista/core/config/metroFilter';
import { MetroService } from '@bystrobarista/core/utils/metro';
import { CertificatesEditor } from '../../components/CertificatesEditor';
import { ProgressIndicator } from '../../components/ProgressIndicator';
import { WorkExperienceEditor } from '../../components/WorkExperienceEditor';
import { EquipmentChips } from '../../components/EquipmentChips';
import { useAuthStore } from '@bystrobarista/core/stores/authStore';
import { formatLocalDate } from '../../utils/dateUtils';
import {
  sanitizeNameInput,
  sanitizeYearsInput,
  sanitizeDigitsInput,
  NAME_MAX_LENGTH,
  YEARS_MAX_LENGTH,
  COMPENSATION_MAX_DIGITS,
} from '../../utils/validation';
import {
  requestLocationPermission,
  getCurrentLocation,
} from '@bystrobarista/core/utils/geolocation';
import { clampToEffectiveLength, effectiveTextLength } from '../../utils/textLength';
import { dobMinDate, dobMaxDate } from '../../utils/dateRanges';
import type { GeoPoint } from '@bystrobarista/core/types/business';
import type {
  ShiftTime,
  BaristaProfile,
  DayOfWeek,
  WorkloadType,
  BrewingMethod,
} from '@bystrobarista/core/types/baristaProfile';
import {
  BREWING_METHODS,
  DAYS_OF_WEEK,
  WORKLOAD_TYPES,
} from '@bystrobarista/core/types/baristaProfile';
import {
  SCHEDULE_PATTERN_DRAFT,
  isSchedulePattern,
  parseSchedulePattern,
  withSchedulePart,
} from '@bystrobarista/core/config/schedulePatterns';
import { DEFAULT_CITY, toCityCode, type CityCode } from '@bystrobarista/core/types/city';
import type { BaristaProfileId } from '@bystrobarista/core/types/ids';
import {
  findDraftErrors,
  type WorkExperienceDraft,
  type WorkExperienceFieldError,
} from '@bystrobarista/core/types/workExperience';
import { TutorialAnchor } from '../../components/tutorial/TutorialAnchor';
import { makeStyles, useTheme } from '../../theme/ThemeContext';

type BaristaStackParamList = {
  JobFeed: undefined;
  BaristaProfile: undefined;
  BaristaProfileSetup: undefined;
};

type Props = {
  navigation: NativeStackNavigationProp<BaristaStackParamList, 'BaristaProfileSetup'>;
};

const STEP_KEYS = [
  'baristaSetup.stepBasicInfo',
  'baristaSetup.stepProfessional',
  'baristaSetup.stepPreferences',
  'baristaSetup.stepPortfolio',
  'baristaSetup.stepWorkExperience',
] as const;

const SHIFT_TIME_KEYS: { value: ShiftTime; labelKey: string }[] = [
  { value: 'morning', labelKey: 'shiftTimes.morningRange' },
  { value: 'afternoon', labelKey: 'shiftTimes.afternoonRange' },
  { value: 'evening', labelKey: 'shiftTimes.eveningRange' },
  { value: 'night', labelKey: 'shiftTimes.nightRange' },
];

export const BaristaProfileSetupScreen: React.FC<Props> = ({ navigation }) => {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const { theme, colors } = useTheme();
  const locale = i18n.language === 'ru' ? 'ru-RU' : 'en-US';
  const user = useAuthStore(state => state.user);

  const [currentStep, setCurrentStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [existingProfile, setExistingProfile] = useState<BaristaProfile | null>(null);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [city, setCity] = useState<CityCode>(DEFAULT_CITY);
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date(2000, 0, 1));

  const [bio, setBio] = useState('');
  const [yearsOfExperience, setYearsOfExperience] = useState('');
  const [selectedEquipment, setSelectedEquipment] = useState<string[]>([]);
  const [brewingMethods, setBrewingMethods] = useState<BrewingMethod[]>([]);
  const [certifications, setCertifications] = useState<string[]>([]);

  const [preferredMetroStations, setPreferredMetroStations] = useState<string[]>([]);
  const [selectedShiftTimes, setSelectedShiftTimes] = useState<ShiftTime[]>([]);
  const [hourlyRateMin, setHourlyRateMin] = useState('');
  const [medicalBookExpiresOn, setMedicalBookExpiresOn] = useState<string>('');
  const [showMedicalBookPicker, setShowMedicalBookPicker] = useState(false);
  const [availableFromDate, setAvailableFromDate] = useState<string>('');
  const [showAvailableFromPicker, setShowAvailableFromPicker] = useState(false);
  const [availableDays, setAvailableDays] = useState<DayOfWeek[]>([]);
  const [workloadTypes, setWorkloadTypes] = useState<WorkloadType[]>([]);
  const [preferredSchedulePatterns, setPreferredSchedulePatterns] = useState<string[]>([]);

  const [workExperiences, setWorkExperiences] = useState<WorkExperienceDraft[]>([]);
  const [workExperienceErrors, setWorkExperienceErrors] = useState<
    ReadonlyArray<ReadonlyArray<WorkExperienceFieldError>>
  >([]);

  const [userLocation, setUserLocation] = useState<GeoPoint | undefined>(undefined);

  useEffect(() => {
    loadExistingProfile();
    initializeLocation();
  }, []);

  const initializeLocation = async () => {
    try {
      const hasPermission = await requestLocationPermission();
      if (!hasPermission) return;
      const location = await getCurrentLocation();
      if (location) setUserLocation(location);
    } catch (error) {
      console.warn('Error initializing location for metro picker:', error);
    }
  };

  const loadExistingProfile = async () => {
    if (!user?.id) {
      setIsLoading(false);
      return;
    }

    try {
      const profile = await BaristaProfileService.getProfileByUserId(user.id);

      if (profile) {
        setExistingProfile(profile);
        // Pre-fill all fields
        setFirstName(profile.firstName);
        setLastName(profile.lastName);
        setCity(toCityCode(profile.city));
        setDateOfBirth(profile.dateOfBirth || '');
        if (profile.dateOfBirth) {
          setSelectedDate(new Date(profile.dateOfBirth));
        }
        setBio(profile.bio || '');
        setYearsOfExperience(profile.yearsOfExperience?.toString() || '');
        setSelectedEquipment(profile.equipmentExperience);
        setBrewingMethods(profile.brewingMethods ?? []);
        setCertifications(profile.certifications);
        setPreferredMetroStations(profile.preferredMetroStations);
        setSelectedShiftTimes(profile.preferredShiftTimes);
        setHourlyRateMin(profile.hourlyRateMin?.toString() || '');
        setMedicalBookExpiresOn(profile.medicalBookExpiresOn ?? '');
        setAvailableFromDate(profile.availableFromDate ?? '');
        setAvailableDays(profile.availableDays ?? []);
        setPreferredSchedulePatterns(profile.preferredSchedulePatterns ?? []);
        setWorkloadTypes(profile.workloadTypes ?? []);

        const existingExperiences = await WorkExperienceService.listForProfile(
          profile.id as BaristaProfileId
        );
        setWorkExperiences(
          existingExperiences.map(e => ({
            id: e.id,
            employer: e.employer,
            position: e.position,
            startYear: e.startYear,
            startMonth: e.startMonth,
            endYear: e.endYear,
            endMonth: e.endMonth,
            isCurrent: e.isCurrent,
            description: e.description,
          }))
        );
      }
    } catch (error) {
      console.error('Error loading existing profile:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleEquipment = useCallback((equipment: string) => {
    setSelectedEquipment(prev =>
      prev.includes(equipment) ? prev.filter(e => e !== equipment) : [...prev, equipment]
    );
  }, []);

  const toggleBrewingMethod = useCallback((method: BrewingMethod) => {
    setBrewingMethods(prev =>
      prev.includes(method) ? prev.filter(m => m !== method) : [...prev, method]
    );
  }, []);

  const toggleShiftTime = useCallback((shift: ShiftTime) => {
    setSelectedShiftTimes(prev =>
      prev.includes(shift) ? prev.filter(s => s !== shift) : [...prev, shift]
    );
  }, []);

  const toggleAvailableDay = useCallback((day: DayOfWeek) => {
    setAvailableDays(prev => (prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]));
  }, []);

  const toggleWorkloadType = useCallback((workload: WorkloadType) => {
    setWorkloadTypes(prev =>
      prev.includes(workload) ? prev.filter(w => w !== workload) : [...prev, workload]
    );
  }, []);

  const addSchedulePattern = useCallback(() => {
    setPreferredSchedulePatterns(prev => [...prev, SCHEDULE_PATTERN_DRAFT]);
  }, []);

  const removeSchedulePattern = useCallback((index: number) => {
    setPreferredSchedulePatterns(prev => prev.filter((_, i) => i !== index));
  }, []);

  const setSchedulePart = useCallback((index: number, side: 'on' | 'off', raw: string) => {
    setPreferredSchedulePatterns(prev =>
      prev.map((pattern, i) => (i === index ? withSchedulePart(pattern, side, raw) : pattern))
    );
  }, []);

  const handleDateChange = useCallback((event: any, date?: Date) => {
    if (date) {
      setSelectedDate(date);
      setDateOfBirth(formatLocalDate(date));
    }
  }, []);

  const formatDisplayDate = (dateString: string): string => {
    if (!dateString) return t('baristaSetup.selectDate', { defaultValue: 'Выберите дату' });
    const date = new Date(dateString);
    return date.toLocaleDateString(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const validateStep = (): boolean => {
    if (currentStep === 0) {
      if (!firstName.trim() || !lastName.trim()) {
        Alert.alert(
          t('baristaSetup.validationTitle', { defaultValue: 'Проверьте данные' }),
          t('baristaSetup.validationRequired', {
            defaultValue: 'Заполните все обязательные поля',
          })
        );
        return false;
      }
    }
    return true;
  };

  const handleCityChange = useCallback((nextCity: CityCode) => {
    setCity(nextCity);
    setPreferredMetroStations(normalizePreferredMetroStations(nextCity, []));
  }, []);

  const handleNext = () => {
    if (!validateStep()) {
      return;
    }

    if (currentStep < STEP_KEYS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleSubmit();
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSubmit = async () => {
    if (!user?.id) {
      Alert.alert(
        t('baristaSetup.errorTitle', { defaultValue: 'Ошибка' }),
        t('baristaSetup.errorNotAuthenticated', { defaultValue: 'Пользователь не авторизован' })
      );
      return;
    }

    const draftErrors = workExperiences.map(findDraftErrors);
    if (draftErrors.some(e => e.length > 0)) {
      setWorkExperienceErrors(draftErrors);
      setCurrentStep(STEP_KEYS.indexOf('baristaSetup.stepWorkExperience'));
      Alert.alert(
        t('baristaSetup.validationTitle', { defaultValue: 'Проверьте данные' }),
        t('barista.workExperience.errors.fillRequired', {
          defaultValue: 'Заполните обязательные поля или удалите запись.',
        })
      );
      return;
    }
    setWorkExperienceErrors([]);

    try {
      setIsSubmitting(true);

      const profileData = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        city,
        dateOfBirth: dateOfBirth.trim() || undefined,
        bio: bio.trim(),
        yearsOfExperience: yearsOfExperience ? parseFloat(yearsOfExperience) : undefined,
        equipmentExperience: selectedEquipment,
        brewingMethods,
        certifications,
        languages: ['Russian'],
        preferredMetroStations: normalizePreferredMetroStations(city, preferredMetroStations),
        preferredShiftTimes: selectedShiftTimes,
        hourlyRateMin: hourlyRateMin ? parseInt(hourlyRateMin, 10) : undefined,
        medicalBookExpiresOn: medicalBookExpiresOn || undefined,
        availableFromDate: availableFromDate || undefined,
        availableDays,
        workloadTypes,
        preferredSchedulePatterns: preferredSchedulePatterns.filter(isSchedulePattern),
      };

      let profileId: BaristaProfileId;
      if (existingProfile) {
        const updated = await BaristaProfileService.updateProfile(user.id, profileData);
        profileId = updated.id as BaristaProfileId;
      } else {
        const created = await BaristaProfileService.createProfile({
          userId: user.id,
          ...profileData,
        });
        profileId = created.id as BaristaProfileId;
      }

      await WorkExperienceService.replaceAll(profileId, workExperiences);

      Alert.alert(
        t('baristaSetup.successTitle', { defaultValue: 'Готово' }),
        existingProfile
          ? t('baristaSetup.successUpdated', { defaultValue: 'Профиль успешно обновлён!' })
          : t('baristaSetup.successCreated', { defaultValue: 'Профиль успешно создан!' }),
        [
          {
            text: t('common.ok', { defaultValue: 'ОК' }),
            // reset() rather than replace() so the original (empty-state)
            // BaristaProfile underneath the setup screen is dropped — otherwise
            // pressing the Profile tab pops back to it and shows "not yet created".
            onPress: () => navigation.reset({ index: 0, routes: [{ name: 'BaristaProfile' }] }),
          },
        ]
      );
    } catch (error: unknown) {
      console.error('Error creating profile:', error);
      Alert.alert(
        t('baristaSetup.errorTitle', { defaultValue: 'Ошибка' }),
        t('baristaSetup.errorCreate', {
          defaultValue: 'Не удалось создать профиль. Попробуйте ещё раз.',
        })
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepsLabels = STEP_KEYS.map(key => t(key));

  const renderProgressIndicator = () => (
    <ProgressIndicator steps={stepsLabels} currentStep={currentStep} />
  );

  const renderStepContent = () => {
    switch (currentStep) {
      case 0:
        return (
          <View>
            <Text style={styles.stepTitle}>
              {t('baristaSetup.step1Title', { defaultValue: 'Основная информация' })}
            </Text>
            <Text style={styles.stepSubtitle}>
              {t('baristaSetup.step1Subtitle', { defaultValue: 'Расскажите о себе' })}
            </Text>

            <Text style={styles.label}>
              {t('baristaSetup.fieldFirstName', { defaultValue: 'Имя' })}{' '}
              <Text style={styles.required}>*</Text>
            </Text>
            <TextInput
              style={styles.input}
              placeholder={t('baristaSetup.fieldFirstNamePlaceholder', {
                defaultValue: 'Введите имя',
              })}
              placeholderTextColor={colors.textSecondary}
              value={firstName}
              onChangeText={text => setFirstName(sanitizeNameInput(text))}
              maxLength={NAME_MAX_LENGTH}
            />

            <Text style={styles.label}>
              {t('baristaSetup.fieldLastName', { defaultValue: 'Фамилия' })}{' '}
              <Text style={styles.required}>*</Text>
            </Text>
            <TextInput
              style={styles.input}
              placeholder={t('baristaSetup.fieldLastNamePlaceholder', {
                defaultValue: 'Введите фамилию',
              })}
              placeholderTextColor={colors.textSecondary}
              value={lastName}
              onChangeText={text => setLastName(sanitizeNameInput(text))}
              maxLength={NAME_MAX_LENGTH}
            />

            <Text style={styles.label}>
              {t('baristaSetup.fieldCity', { defaultValue: 'Город' })}{' '}
              <Text style={styles.required}>*</Text>
            </Text>
            <CityPicker value={city} onChange={handleCityChange} />

            <Text style={styles.label}>
              {t('baristaSetup.fieldDateOfBirth', {
                defaultValue: 'Дата рождения (опционально)',
              })}
            </Text>
            <TouchableOpacity
              style={styles.datePickerButton}
              onPress={() => setShowDatePicker(true)}>
              <Text style={[styles.datePickerText, !dateOfBirth && styles.datePickerPlaceholder]}>
                {dateOfBirth
                  ? formatDisplayDate(dateOfBirth)
                  : t('baristaSetup.selectDate', { defaultValue: 'Выберите дату' })}
              </Text>
            </TouchableOpacity>
            {showDatePicker &&
              (Platform.OS === 'ios' ? (
                <Modal
                  transparent
                  animationType="slide"
                  visible
                  onRequestClose={() => setShowDatePicker(false)}>
                  <TouchableWithoutFeedback onPress={() => setShowDatePicker(false)}>
                    <View style={styles.datePickerBackdrop}>
                      <TouchableWithoutFeedback>
                        <View style={styles.datePickerSheet}>
                          <DateTimePicker
                            value={selectedDate}
                            mode="date"
                            display="spinner"
                            themeVariant={theme}
                            onValueChange={handleDateChange}
                            maximumDate={dobMaxDate()}
                            minimumDate={dobMinDate()}
                          />
                          <TouchableOpacity
                            style={styles.datePickerDoneButton}
                            onPress={() => setShowDatePicker(false)}>
                            <Text style={styles.datePickerDoneText}>
                              {t('baristaSetup.done', { defaultValue: 'Готово' })}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </TouchableWithoutFeedback>
                    </View>
                  </TouchableWithoutFeedback>
                </Modal>
              ) : (
                <DateTimePicker
                  value={selectedDate}
                  mode="date"
                  display="default"
                  onValueChange={(event, date) => {
                    setShowDatePicker(false);
                    handleDateChange(event, date);
                  }}
                  maximumDate={dobMaxDate()}
                  minimumDate={dobMinDate()}
                />
              ))}
          </View>
        );

      case 1:
        return (
          <View>
            <Text style={styles.stepTitle}>
              {t('baristaSetup.step2Title', { defaultValue: 'Профессиональная информация' })}
            </Text>
            <Text style={styles.stepSubtitle}>
              {t('baristaSetup.step2Subtitle', {
                defaultValue: 'Покажите свой опыт в кофейной индустрии',
              })}
            </Text>

            <Text style={styles.label}>
              {t('baristaSetup.fieldBio', { defaultValue: 'О себе (опционально)' })}
            </Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder={t('baristaSetup.fieldBioPlaceholder', {
                defaultValue: 'Расскажите работодателям о своей страсти к кофе…',
              })}
              placeholderTextColor={colors.textSecondary}
              value={bio}
              onChangeText={text => setBio(clampToEffectiveLength(text, 500))}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
            <Text style={styles.characterCount}>
              {t('baristaSetup.fieldBioCounter', {
                count: effectiveTextLength(bio),
                defaultValue: '{{count}}/500',
              })}
            </Text>

            <Text style={styles.label}>
              {t('baristaSetup.fieldYearsExperience', {
                defaultValue: 'Стаж в годах (опционально)',
              })}
            </Text>
            <TextInput
              style={styles.input}
              placeholder={t('baristaSetup.fieldYearsExperiencePlaceholder', {
                defaultValue: '0-50',
              })}
              placeholderTextColor={colors.textSecondary}
              value={yearsOfExperience}
              onChangeText={text => setYearsOfExperience(sanitizeYearsInput(text))}
              maxLength={YEARS_MAX_LENGTH}
              keyboardType="decimal-pad"
              returnKeyType="done"
            />

            <Text style={styles.label}>
              {t('baristaSetup.fieldEquipment', {
                defaultValue: 'Опыт работы с оборудованием (опционально)',
              })}
            </Text>
            <EquipmentChips selected={selectedEquipment} onToggle={toggleEquipment} />

            <Text style={styles.label}>{t('baristaSetup.fieldBrewingMethods')}</Text>
            <View style={styles.chipsContainer}>
              {BREWING_METHODS.map(method => (
                <TouchableOpacity
                  key={method}
                  style={[styles.chip, brewingMethods.includes(method) && styles.chipSelected]}
                  onPress={() => toggleBrewingMethod(method)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: brewingMethods.includes(method) }}>
                  <Text
                    style={[
                      styles.chipText,
                      brewingMethods.includes(method) && styles.chipTextSelected,
                    ]}>
                    {t(`brewingMethod.${method}`)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>{t('medicalBook.label')}</Text>
            <Text style={styles.medicalBookHelper}>{t('medicalBook.helper')}</Text>
            <View style={styles.medicalBookRow}>
              <TouchableOpacity
                style={[styles.datePickerButton, styles.medicalBookButton]}
                onPress={() => setShowMedicalBookPicker(true)}>
                <Text
                  style={[
                    styles.datePickerText,
                    !medicalBookExpiresOn && styles.datePickerPlaceholder,
                  ]}>
                  {medicalBookExpiresOn
                    ? formatDisplayDate(medicalBookExpiresOn)
                    : t('medicalBook.noDate')}
                </Text>
              </TouchableOpacity>
              {medicalBookExpiresOn !== '' && (
                <TouchableOpacity
                  style={styles.medicalBookClearButton}
                  onPress={() => setMedicalBookExpiresOn('')}
                  hitSlop={8}>
                  <Text style={styles.medicalBookClearText}>{t('common.delete')}</Text>
                </TouchableOpacity>
              )}
            </View>
            {showMedicalBookPicker &&
              (Platform.OS === 'ios' ? (
                <Modal
                  transparent
                  animationType="slide"
                  visible
                  onRequestClose={() => setShowMedicalBookPicker(false)}>
                  <TouchableWithoutFeedback onPress={() => setShowMedicalBookPicker(false)}>
                    <View style={styles.datePickerBackdrop}>
                      <TouchableWithoutFeedback>
                        <View style={styles.datePickerSheet}>
                          <DateTimePicker
                            value={
                              medicalBookExpiresOn ? new Date(medicalBookExpiresOn) : new Date()
                            }
                            mode="date"
                            display="spinner"
                            themeVariant={theme}
                            onChange={(_, date) => {
                              if (date) setMedicalBookExpiresOn(formatLocalDate(date));
                            }}
                            minimumDate={new Date()}
                          />
                          <TouchableOpacity
                            style={styles.datePickerDoneButton}
                            onPress={() => setShowMedicalBookPicker(false)}>
                            <Text style={styles.datePickerDoneText}>
                              {t('baristaSetup.done', { defaultValue: 'Готово' })}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </TouchableWithoutFeedback>
                    </View>
                  </TouchableWithoutFeedback>
                </Modal>
              ) : (
                <DateTimePicker
                  value={medicalBookExpiresOn ? new Date(medicalBookExpiresOn) : new Date()}
                  mode="date"
                  display="default"
                  onChange={(_, date) => {
                    setShowMedicalBookPicker(false);
                    if (date) setMedicalBookExpiresOn(formatLocalDate(date));
                  }}
                  minimumDate={new Date()}
                />
              ))}
          </View>
        );

      case 2:
        return (
          <View>
            <Text style={styles.stepTitle}>
              {t('baristaSetup.step3Title', { defaultValue: 'Предпочтения по работе' })}
            </Text>
            <Text style={styles.stepSubtitle}>
              {t('baristaSetup.step3Subtitle', {
                defaultValue: 'Это поможет подбирать подходящие вакансии',
              })}
            </Text>

            {MetroService.hasMetro(city) && (
              <>
                <Text style={styles.label}>
                  {t('baristaSetup.fieldMetro', {
                    defaultValue: 'Предпочитаемые станции метро (опционально)',
                  })}
                </Text>
                <MetroSelector
                  multiSelect
                  city={city}
                  value={preferredMetroStations}
                  onChange={setPreferredMetroStations}
                  userLocation={userLocation}
                />
              </>
            )}

            <Text style={styles.label}>
              {t('baristaSetup.fieldShiftTimes', {
                defaultValue: 'Предпочитаемые смены (опционально)',
              })}
            </Text>
            <View style={styles.chipsContainer}>
              {SHIFT_TIME_KEYS.map(({ value, labelKey }) => (
                <TouchableOpacity
                  key={value}
                  style={[styles.chip, selectedShiftTimes.includes(value) && styles.chipSelected]}
                  onPress={() => toggleShiftTime(value)}>
                  <Text
                    style={[
                      styles.chipText,
                      selectedShiftTimes.includes(value) && styles.chipTextSelected,
                    ]}>
                    {t(labelKey)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>
              {t('baristaSetup.fieldHourlyRateMin', {
                defaultValue: 'Минимальная ставка в час (RUB, опционально)',
              })}
            </Text>
            <TextInput
              style={styles.input}
              placeholder={t('baristaSetup.minPlaceholder', { defaultValue: 'Мин' })}
              placeholderTextColor={colors.textSecondary}
              value={hourlyRateMin}
              onChangeText={text =>
                setHourlyRateMin(sanitizeDigitsInput(text, COMPENSATION_MAX_DIGITS))
              }
              maxLength={COMPENSATION_MAX_DIGITS}
              keyboardType="numeric"
              returnKeyType="done"
            />

            <Text style={styles.label}>{t('baristaSetup.fieldAvailableFrom')}</Text>
            <TouchableOpacity style={styles.input} onPress={() => setShowAvailableFromPicker(true)}>
              <Text
                style={{
                  color: availableFromDate ? colors.text : colors.textSecondary,
                  paddingVertical: 4,
                }}>
                {availableFromDate
                  ? new Date(availableFromDate).toLocaleDateString(locale, {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })
                  : t('baristaSetup.fieldAvailableFromPlaceholder')}
              </Text>
            </TouchableOpacity>
            {availableFromDate ? (
              <TouchableOpacity onPress={() => setAvailableFromDate('')}>
                <Text style={{ color: colors.textSecondary, marginTop: 4 }}>
                  {t('common.clear', { defaultValue: 'Очистить' })}
                </Text>
              </TouchableOpacity>
            ) : null}
            {showAvailableFromPicker && (
              <DateTimePicker
                value={availableFromDate ? new Date(availableFromDate) : new Date()}
                mode="date"
                display={Platform.OS === 'ios' ? 'inline' : 'default'}
                themeVariant={theme}
                minimumDate={new Date()}
                onChange={(_, date) => {
                  setShowAvailableFromPicker(false);
                  if (date) setAvailableFromDate(formatLocalDate(date));
                }}
              />
            )}

            <Text style={styles.label}>{t('baristaSetup.fieldWorkloadTypes')}</Text>
            <View style={styles.chipsContainer}>
              {WORKLOAD_TYPES.map(workload => (
                <TouchableOpacity
                  key={workload}
                  style={[styles.chip, workloadTypes.includes(workload) && styles.chipSelected]}
                  onPress={() => toggleWorkloadType(workload)}>
                  <Text
                    style={[
                      styles.chipText,
                      workloadTypes.includes(workload) && styles.chipTextSelected,
                    ]}>
                    {t(`workloadType.${workload}`)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>{t('baristaSetup.fieldAvailableDays')}</Text>
            <View style={styles.dayRow}>
              {DAYS_OF_WEEK.map(day => (
                <TouchableOpacity
                  key={day}
                  style={[styles.dayChip, availableDays.includes(day) && styles.dayChipSelected]}
                  onPress={() => toggleAvailableDay(day)}>
                  <Text
                    style={[
                      styles.dayChipText,
                      availableDays.includes(day) && styles.dayChipTextSelected,
                    ]}>
                    {t(`dayOfWeek.${day}`)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>{t('baristaSetup.fieldSchedulePatterns')}</Text>
            <Text style={styles.medicalBookHelper}>
              {t('baristaSetup.fieldSchedulePatternsHint')}
            </Text>
            {preferredSchedulePatterns.map((pattern, index) => {
              const parts = parseSchedulePattern(pattern);
              return (
                <View key={index} style={styles.schedulePatternRow}>
                  <TextInput
                    style={[styles.input, styles.schedulePatternInput]}
                    keyboardType="number-pad"
                    maxLength={1}
                    value={parts.on}
                    placeholder="5"
                    accessibilityLabel={t('baristaSetup.schedulePatternOn')}
                    onChangeText={text => setSchedulePart(index, 'on', text)}
                  />
                  <Text style={styles.schedulePatternSlash}>/</Text>
                  <TextInput
                    style={[styles.input, styles.schedulePatternInput]}
                    keyboardType="number-pad"
                    maxLength={1}
                    value={parts.off}
                    placeholder="2"
                    accessibilityLabel={t('baristaSetup.schedulePatternOff')}
                    onChangeText={text => setSchedulePart(index, 'off', text)}
                  />
                  <View style={styles.schedulePatternSpacer} />
                  <TouchableOpacity
                    style={styles.removeButton}
                    accessibilityRole="button"
                    onPress={() => removeSchedulePattern(index)}>
                    <Text style={styles.removeButtonText}>
                      {t('baristaSetup.removeSchedulePattern')}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
            <TouchableOpacity
              style={styles.addButton}
              accessibilityRole="button"
              onPress={addSchedulePattern}>
              <Text style={styles.addButtonText}>{t('baristaSetup.addSchedulePattern')}</Text>
            </TouchableOpacity>
          </View>
        );

      case 3:
        return (
          <View>
            <Text style={styles.stepTitle}>
              {t('baristaSetup.step4Title', { defaultValue: 'Портфолио' })}
            </Text>
            <Text style={styles.stepSubtitle}>
              {t('baristaSetup.step4Subtitle', {
                defaultValue: 'Добавьте сертификаты (опционально)',
              })}
            </Text>

            <CertificatesEditor
              certificates={certifications}
              isBusy={isSubmitting}
              onAdd={async name => {
                const next = [...certifications, name];
                setCertifications(next);
                if (existingProfile && user?.id) {
                  try {
                    await BaristaProfileService.setCertifications(user.id, next);
                  } catch (error: unknown) {
                    console.error('Error saving certificate:', error);
                    setCertifications(certifications);
                    Alert.alert(
                      t('baristaSetup.errorTitle', { defaultValue: 'Ошибка' }),
                      t('baristaSetup.errorSaveCert', {
                        defaultValue: 'Не удалось сохранить сертификат.',
                      })
                    );
                  }
                }
              }}
              onRemove={async cert => {
                const next = certifications.filter(c => c !== cert);
                setCertifications(next);
                if (existingProfile && user?.id) {
                  try {
                    await BaristaProfileService.setCertifications(user.id, next);
                  } catch (error: unknown) {
                    console.error('Error removing certificate:', error);
                    setCertifications(certifications);
                    Alert.alert(
                      t('baristaSetup.errorTitle', { defaultValue: 'Ошибка' }),
                      t('baristaSetup.errorRemoveCert', {
                        defaultValue: 'Не удалось удалить сертификат.',
                      })
                    );
                  }
                }
              }}
            />
          </View>
        );

      case 4:
        return (
          <View>
            <Text style={styles.stepTitle}>
              {t('baristaSetup.step5Title', { defaultValue: 'Опыт работы' })}
            </Text>
            <Text style={styles.stepSubtitle}>
              {t('baristaSetup.step5Subtitle', {
                defaultValue: 'Укажите места, где вы работали (опционально)',
              })}
            </Text>

            <WorkExperienceEditor
              experiences={workExperiences}
              onChange={next => {
                setWorkExperiences(next);
                if (workExperienceErrors.length > 0) setWorkExperienceErrors([]);
              }}
              disabled={isSubmitting}
              errorsByIndex={workExperienceErrors}
            />
          </View>
        );

      default:
        return null;
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>
            {t('baristaSetup.loadingProfile', { defaultValue: 'Загрузка профиля…' })}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>
          {existingProfile
            ? t('baristaSetup.editTitle', { defaultValue: 'Редактирование профиля' })
            : t('baristaSetup.createTitle', { defaultValue: 'Создание профиля' })}
        </Text>
        <Text style={styles.headerSubtitle}>
          {existingProfile
            ? t('baristaSetup.editSubtitle', { defaultValue: 'Обновите свою информацию' })
            : t('baristaSetup.createSubtitle', {
                defaultValue: 'Заполните профиль, чтобы получать больше подходящих вакансий',
              })}
        </Text>
      </View>

      {renderProgressIndicator()}

      <KeyboardAvoidingView
        style={styles.flex}
        // iOS: leave it to the ScrollView's automatic keyboard insets so the
        // focused TextInput is scrolled above the keyboard without us having
        // to compute a vertical offset. Android still needs `height` because
        // the system keyboard window resizes the layout differently.
        behavior={Platform.OS === 'android' ? 'height' : undefined}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets>
          <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
            <View>{renderStepContent()}</View>
          </TouchableWithoutFeedback>
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={styles.footer}>
        <TutorialAnchor
          tutorialKey="profile.wizardFooter"
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={styles.buttonRow}>
          {currentStep > 0 && (
            <TouchableOpacity style={styles.secondaryButton} onPress={handleBack}>
              <Text style={styles.secondaryButtonText}>
                {t('baristaSetup.back', { defaultValue: 'Назад' })}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.primaryButton, isSubmitting && styles.primaryButtonDisabled]}
            onPress={handleNext}
            disabled={isSubmitting}>
            {isSubmitting ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={styles.primaryButtonText}>
                {currentStep === STEP_KEYS.length - 1
                  ? t('baristaSetup.finish', { defaultValue: 'Готово' })
                  : t('baristaSetup.next', { defaultValue: 'Далее' })}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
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
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: colors.textSecondary,
  },
  header: {
    backgroundColor: colors.surface,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
  },
  headerSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 4,
  },
  flex: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    // Extra bottom slack so a focused multiline TextInput on step 5 can be
    // scrolled clear of the keyboard inside the KeyboardAvoidingView.
    paddingBottom: 240,
  },
  stepTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 8,
  },
  stepSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 8,
    marginTop: 16,
  },
  required: {
    color: colors.error,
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
  datePickerButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    backgroundColor: colors.surface,
  },
  datePickerText: {
    fontSize: 16,
    color: colors.text,
  },
  datePickerPlaceholder: {
    color: colors.textSecondary,
  },
  datePickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  datePickerSheet: {
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  datePickerDoneButton: {
    backgroundColor: colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  datePickerDoneText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.onPrimary,
  },
  medicalBookHelper: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  medicalBookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  medicalBookButton: {
    flex: 1,
  },
  medicalBookClearButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  medicalBookClearText: {
    color: colors.error,
    fontSize: 14,
    fontWeight: '500',
  },
  textArea: {
    minHeight: 100,
    maxHeight: 180,
  },
  characterCount: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'right',
    marginTop: 4,
  },
  schedulePatternRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  schedulePatternInput: {
    width: 60,
    marginBottom: 0,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  schedulePatternSlash: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.text,
  },
  schedulePatternSpacer: {
    flex: 1,
  },
  removeButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.error,
    borderRadius: RADII.input,
  },
  removeButtonText: {
    color: colors.onAccent,
    fontSize: 14,
  },
  addButton: {
    paddingVertical: 10,
    alignItems: 'flex-start',
  },
  addButtonText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 14,
    color: colors.text,
  },
  chipTextSelected: {
    color: colors.onPrimary,
  },
  dayRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 8,
  },
  dayChip: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 2,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  dayChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dayChipText: {
    fontSize: 13,
    color: colors.text,
  },
  dayChipTextSelected: {
    color: colors.onPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  halfInput: {
    flex: 1,
  },
  separator: {
    fontSize: 18,
    color: colors.textSecondary,
  },
  infoText: {
    fontSize: 14,
    color: colors.textSecondary,
    fontStyle: 'italic',
    marginTop: 12,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  primaryButton: {
    flex: 1,
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
  },
  primaryButtonDisabled: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '600',
  },
}));
