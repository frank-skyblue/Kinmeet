import { useCallback, useEffect, useRef, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { Avatar } from '../../components/common/Avatar';
import { BirthdayField } from '../../components/common/BirthdayField';
import { Button } from '../../components/common/Button';
import { CheckboxGroup } from '../../components/common/CheckboxGroup';
import { CountryFlag } from '../../components/common/CountryFlag';
import { DynamicSelectList } from '../../components/common/DynamicSelectList';
import { FormField } from '../../components/common/FormField';
import { SelectField } from '../../components/common/SelectField';
import {
  CurrentLocationFields,
  getCityProvinceMismatch,
  type CurrentLocation,
} from '../../components/profile/CurrentLocationFields';
import { COLORS } from '../../constants/colors';
import {
  EDUCATION_LEVEL_OPTIONS,
  HOME_COUNTRY_OPTIONS,
  INDUSTRY_OPTIONS,
  INTEREST_OPTIONS,
  LANGUAGE_OPTIONS,
  LOOKING_FOR_OPTIONS,
  SIGNUP_GENDER_OPTIONS,
  getCountryCode,
} from '../../constants/profileOptions';
import { ABOUT_MAX_LENGTH } from '../../constants/validation';
import { useAuth } from '../../contexts/useAuth';
import type { ProfileStackParamList } from '../../navigation/types';
import { profileAPI, type LocalPhoto } from '../../services/api';
import type { UserProfile } from '../../types';
import { dobIsoBoundsUtc } from '../../utils/age';
import { getErrorMessage } from '../../utils/error';
import { filledItems, listHandlers } from '../../utils/listField';
import { pickProfilePhoto } from '../../utils/profilePhoto';

type EditProfileScreenProps = NativeStackScreenProps<ProfileStackParamList, 'EditProfile'>;

const TABS = [
  { id: 'basic', label: 'Basic Information' },
  { id: 'about', label: 'About You' },
  { id: 'location', label: 'Home & Location' },
  { id: 'interests', label: 'Languages & Interests' },
] as const;

type TabId = (typeof TABS)[number]['id'];

/** A problem that blocks saving, and the tab where the user can fix it. */
type ValidationIssue = { message: string; tab: TabId };

type EditForm = CurrentLocation & {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  about: string;
  industry: string;
  educationLevel: string;
  homeCountry: string;
  languages: string[];
  interests: string[];
  lookingFor: string[];
};

/** The form's values as loaded from the profile; also the baseline for "Unsaved changes". */
const formFromProfile = (profile: UserProfile): EditForm => ({
  firstName: profile.firstName,
  lastName: profile.lastName ?? '',
  dateOfBirth: profile.dateOfBirth?.slice(0, 10) ?? '',
  gender: profile.gender ?? '',
  about: profile.about ?? '',
  industry: profile.industry ?? '',
  educationLevel: profile.educationLevel ?? '',
  homeCountry: profile.homeCountry,
  currentCountry: profile.currentCountry,
  currentCountryCode: getCountryCode(profile.currentCountry),
  currentCity: profile.currentCity ?? '',
  currentProvince: profile.currentProvince,
  // The list fields always show at least one row to pick into.
  languages: profile.languages.length > 0 ? profile.languages : [''],
  interests: profile.interests.length > 0 ? profile.interests : [''],
  lookingFor: profile.lookingFor,
});

const SectionHeading = ({ title, description }: { title: string; description: string }) => (
  <View className="mb-5">
    <Text accessibilityRole="header" className="text-lg font-bold text-kin-navy">
      {title}
    </Text>
    <Text className="mt-1 text-sm text-kin-stone-500">{description}</Text>
  </View>
);

/** Edit your own profile (port of the web ProfileEditForm). Photo changes apply on Save, like the rest. */
export const EditProfileScreen = ({ navigation }: EditProfileScreenProps) => {
  const insets = useSafeAreaInsets();
  const { updateUser } = useAuth();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [initialForm, setInitialForm] = useState<EditForm | null>(null);
  const [form, setForm] = useState<EditForm | null>(null);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState<TabId>('basic');
  const [pendingPhoto, setPendingPhoto] = useState<LocalPhoto | null>(null);
  const [pendingPhotoRemoval, setPendingPhotoRemoval] = useState(false);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  // Set once saved, so leaving afterwards doesn't ask about discarding changes.
  const isLeavingAfterSaveRef = useRef(false);

  const loadProfile = useCallback(async () => {
    setLoadError('');
    try {
      const response = await profileAPI.getProfile();
      if (!response.success) {
        setLoadError(response.message ?? 'Failed to load profile');
        return;
      }
      const values = formFromProfile(response.user);
      setProfile(response.user);
      setInitialForm(values);
      setForm(values);
    } catch (err: unknown) {
      setLoadError(getErrorMessage(err, 'Failed to load profile'));
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const hasUnsavedChanges =
    Boolean(pendingPhoto) ||
    pendingPhotoRemoval ||
    (form !== null && JSON.stringify(form) !== JSON.stringify(initialForm));

  // Going back (button, swipe or the Profile tab) with unsaved changes asks first.
  useEffect(() => {
    return navigation.addListener('beforeRemove', (event) => {
      if (!hasUnsavedChanges || isLeavingAfterSaveRef.current) return;
      event.preventDefault();
      Alert.alert('Discard changes?', 'Your changes to your profile have not been saved.', [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(event.data.action) },
      ]);
    });
  }, [navigation, hasUnsavedChanges]);

  const showError = (message: string) => {
    setError(message);
    if (message) scrollRef.current?.scrollToEnd({ animated: true });
  };

  if (!profile || !form) {
    return (
      <View className="flex-1 items-center justify-center bg-kin-beige px-6" style={{ paddingTop: insets.top }}>
        {loadError ? (
          <>
            <Text accessibilityRole="alert" className="text-center text-kin-coral-700">
              {loadError}
            </Text>
            <View className="mt-4 flex-row gap-3">
              <Button label="Back" variant="secondary" onPress={() => navigation.goBack()} />
              <Button label="Try again" onPress={() => void loadProfile()} />
            </View>
          </>
        ) : (
          <>
            <ActivityIndicator color={COLORS.coral} />
            <Text className="mt-4 text-kin-navy">Loading profile...</Text>
          </>
        )}
      </View>
    );
  }

  const update = (changes: Partial<EditForm>) => setForm((prev) => (prev ? { ...prev, ...changes } : prev));

  const visiblePhoto = pendingPhoto?.uri ?? (pendingPhotoRemoval ? undefined : profile.photo);
  const canRemovePhoto = Boolean(pendingPhoto || (profile.photo && !pendingPhotoRemoval));

  const handlePickPhoto = async () => {
    const result = await pickProfilePhoto();
    if (!result) return;
    if ('error' in result) {
      showError(result.error);
      return;
    }
    setError('');
    setPendingPhoto(result.photo);
    setPendingPhotoRemoval(false);
  };

  const handleRemovePhoto = () => {
    setError('');
    setPendingPhoto(null);
    if (profile.photo) setPendingPhotoRemoval(true);
  };

  const validate = (): ValidationIssue | null => {
    const { minIsoUtc, todayIsoUtc } = dobIsoBoundsUtc();
    if (!form.firstName.trim() || !form.lastName.trim()) {
      return { message: 'First name and last name are required', tab: 'basic' };
    }
    const dob = form.dateOfBirth.trim();
    if (!dob) return { message: 'Birthday is required', tab: 'basic' };
    if (dob > todayIsoUtc || dob < minIsoUtc) return { message: 'Invalid date of birth', tab: 'basic' };
    if (!form.gender) return { message: 'Gender is required', tab: 'basic' };
    if (form.about.length > ABOUT_MAX_LENGTH) {
      return { message: `About section must be ${ABOUT_MAX_LENGTH} characters or fewer`, tab: 'about' };
    }
    if (!form.homeCountry || !form.currentCountry || !form.currentProvince) {
      return { message: 'Location fields are required', tab: 'location' };
    }
    const mismatch = getCityProvinceMismatch(form);
    if (mismatch) return { message: mismatch, tab: 'location' };
    if (filledItems(form.languages).length === 0) {
      return { message: 'At least one language is required', tab: 'interests' };
    }
    if (form.lookingFor.length === 0) {
      return { message: 'Please select what you are looking for', tab: 'interests' };
    }
    return null;
  };

  const handleSave = async () => {
    if (isSaving) return;
    setError('');
    const issue = validate();
    if (issue) {
      // The problem may be on another tab: open it so the user can see the field.
      setActiveTab(issue.tab);
      showError(issue.message);
      return;
    }

    setIsSaving(true);
    try {
      // Photo first, as on the web. Each step that succeeds becomes the new baseline, so a
      // later failure doesn't redo it on the next Save.
      let photo = profile.photo;
      if (pendingPhotoRemoval && !pendingPhoto) {
        await profileAPI.deletePhoto();
        photo = undefined;
        setProfile((prev) => (prev ? { ...prev, photo: undefined } : prev));
        setPendingPhotoRemoval(false);
      }
      if (pendingPhoto) {
        const uploaded = await profileAPI.uploadPhoto(pendingPhoto);
        if (!uploaded.success || !uploaded.photo) {
          showError(uploaded.message ?? 'Failed to upload photo');
          return;
        }
        photo = uploaded.photo;
        setProfile((prev) => (prev ? { ...prev, photo } : prev));
        setPendingPhoto(null);
      }

      const response = await profileAPI.updateProfile({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        dateOfBirth: form.dateOfBirth.trim(),
        gender: form.gender,
        // Empty strings clear these; the server accepts them.
        about: form.about.trim(),
        industry: form.industry,
        currentCity: form.currentCity.trim(),
        // Education level must be one of the listed values, so it's only sent when chosen.
        educationLevel: form.educationLevel || undefined,
        homeCountry: form.homeCountry,
        currentCountry: form.currentCountry,
        currentProvince: form.currentProvince,
        languages: filledItems(form.languages),
        interests: filledItems(form.interests),
        lookingFor: form.lookingFor,
      });
      if (!response.success) {
        showError(response.message ?? 'Failed to update profile');
        return;
      }

      await updateUser({ firstName: response.user.firstName, lastName: response.user.lastName ?? '', photo });
      isLeavingAfterSaveRef.current = true;
      navigation.goBack();
    } catch (err: unknown) {
      showError(getErrorMessage(err, 'Failed to update profile'));
    } finally {
      setIsSaving(false);
    }
  };

  const { minIsoUtc, todayIsoUtc } = dobIsoBoundsUtc();

  return (
    <KeyboardAvoidingView className="flex-1 bg-kin-beige" behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View className="border-b border-kin-stone-300/60 bg-white px-4 pb-3" style={{ paddingTop: insets.top + 8 }}>
        <View className="flex-row items-center gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to profile"
            onPress={() => navigation.goBack()}
            hitSlop={8}
            className="h-10 w-10 items-center justify-center rounded-full active:bg-kin-beige"
          >
            <Ionicons name="chevron-back" size={24} color={COLORS.navy} />
          </Pressable>
          <View className="flex-1">
            <Text accessibilityRole="header" className="text-xl font-bold text-kin-navy">
              Edit Profile
            </Text>
            <Text className="text-xs text-kin-stone-500">
              Make it feel like you. <Text className="text-kin-coral">*</Text> Required
            </Text>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="tablist"
          className="mt-3"
          contentContainerClassName="gap-2"
        >
          {TABS.map((tab) => {
            const selected = tab.id === activeTab;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setActiveTab(tab.id)}
                className={`rounded-full border px-4 py-2 ${
                  selected ? 'border-kin-coral bg-kin-coral-50' : 'border-kin-stone-300 bg-white active:bg-kin-beige'
                }`}
              >
                <Text className={`text-sm ${selected ? 'font-semibold text-kin-coral-700' : 'text-kin-navy'}`}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="px-4 py-5"
      >
        <View className="rounded-2xl bg-white p-4">
          {activeTab === 'basic' ? (
            <>
              <SectionHeading title="The Essentials" description="A familiar face and a little about you." />

              <View className="mb-6 flex-row items-center gap-4">
                <View>
                  {visiblePhoto ? (
                    pendingPhoto ? (
                      <Image
                        source={{ uri: pendingPhoto.uri }}
                        accessibilityLabel="New profile photo preview"
                        style={{ width: 80, height: 80, borderRadius: 40 }}
                      />
                    ) : (
                      <View accessible accessibilityLabel="Current profile photo">
                        <Avatar firstName={form.firstName || profile.firstName} photo={visiblePhoto} size={80} />
                      </View>
                    )
                  ) : (
                    <View accessible accessibilityLabel="No profile photo">
                      <Avatar firstName={form.firstName || profile.firstName} size={80} />
                    </View>
                  )}
                  {isSaving ? (
                    <View className="absolute inset-0 items-center justify-center rounded-full bg-black/40">
                      <ActivityIndicator color={COLORS.white} />
                    </View>
                  ) : null}
                </View>
                <View className="flex-1">
                  <View className="flex-row flex-wrap gap-2">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={visiblePhoto ? 'Change photo' : 'Upload photo'}
                      accessibilityState={{ disabled: isSaving }}
                      disabled={isSaving}
                      onPress={handlePickPhoto}
                      className="rounded-xl border border-kin-teal px-4 py-2 active:bg-kin-teal-100 disabled:opacity-50"
                    >
                      <Text className="text-sm font-semibold text-kin-teal">
                        {visiblePhoto ? 'Change photo' : 'Upload photo'}
                      </Text>
                    </Pressable>
                    {canRemovePhoto ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Remove photo"
                        accessibilityState={{ disabled: isSaving }}
                        disabled={isSaving}
                        onPress={handleRemovePhoto}
                        className="rounded-xl border border-kin-coral-200 px-4 py-2 active:bg-kin-coral-50 disabled:opacity-50"
                      >
                        <Text className="text-sm font-semibold text-kin-coral-700">Remove</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Text className="mt-2 text-xs text-kin-stone-500">
                    JPEG, PNG, WebP or GIF · Up to 5 MB{'\n'}Photo changes apply when you save.
                  </Text>
                </View>
              </View>

              <View className="border-t border-kin-stone-300/60 pt-5">
                <FormField
                  label="First name"
                  required
                  value={form.firstName}
                  onChangeText={(firstName) => update({ firstName })}
                  autoComplete="given-name"
                  textContentType="givenName"
                />
                <FormField
                  label="Last name"
                  required
                  helperText="Hidden until your kin request is accepted."
                  value={form.lastName}
                  onChangeText={(lastName) => update({ lastName })}
                  autoComplete="family-name"
                  textContentType="familyName"
                />
                <BirthdayField
                  label="Date of birth"
                  required
                  value={form.dateOfBirth}
                  minIsoDate={minIsoUtc}
                  maxIsoDate={todayIsoUtc}
                  onChange={(dateOfBirth) => update({ dateOfBirth })}
                />
                <Text className="-mt-2 mb-4 text-xs text-kin-stone-500">Only your age is shown on your profile.</Text>
                <SelectField
                  label="Gender"
                  required
                  options={SIGNUP_GENDER_OPTIONS}
                  value={form.gender}
                  onChange={(gender) => update({ gender })}
                  placeholder="Select gender"
                />
              </View>
            </>
          ) : null}

          {activeTab === 'about' ? (
            <>
              <SectionHeading title="Your Story" description="Give your people something to connect with." />
              <FormField
                label="About you"
                helperText={`${form.about.length}/${ABOUT_MAX_LENGTH} characters`}
                value={form.about}
                onChangeText={(about) => update({ about })}
                placeholder="Tell others a bit about yourself..."
                multiline
                maxLength={ABOUT_MAX_LENGTH}
              />
              <SelectField
                label="Industry or field of work"
                options={INDUSTRY_OPTIONS}
                value={form.industry}
                onChange={(industry) => update({ industry })}
                placeholder="Select your industry"
              />
              <SelectField
                label="Education level"
                options={EDUCATION_LEVEL_OPTIONS}
                value={form.educationLevel}
                onChange={(educationLevel) => update({ educationLevel })}
                placeholder="Select education level"
              />
            </>
          ) : null}

          {activeTab === 'location' ? (
            <>
              <SectionHeading
                title="Home, Wherever You Are"
                description="Help us connect you with your community nearby."
              />
              <SelectField
                label="Home country"
                required
                leading={<CountryFlag country={form.homeCountry} />}
                options={HOME_COUNTRY_OPTIONS}
                value={form.homeCountry}
                onChange={(homeCountry) => update({ homeCountry })}
                placeholder="e.g., Nigeria"
                helperText="The country where you were born or raised."
                renderOptionLeading={(option) => <CountryFlag country={option.value} />}
              />
              <View className="border-t border-kin-stone-300/60 pt-5">
                <Text className="mb-4 text-base font-semibold text-kin-navy">Where you live now</Text>
                <CurrentLocationFields value={form} onChange={update} />
              </View>
            </>
          ) : null}

          {activeTab === 'interests' ? (
            <>
              <SectionHeading
                title="Find Common Ground"
                description="The things you share can start a great conversation."
              />
              <DynamicSelectList
                label="Languages spoken"
                required
                itemName="Language"
                items={form.languages}
                options={LANGUAGE_OPTIONS}
                placeholder="Select a language"
                {...listHandlers(form.languages, (languages) => update({ languages }))}
              />
              <DynamicSelectList
                label="Interests (optional)"
                itemName="Interest"
                items={form.interests}
                options={INTEREST_OPTIONS}
                placeholder="Select an interest"
                {...listHandlers(form.interests, (interests) => update({ interests }))}
              />
              <CheckboxGroup
                label="Looking for (select all that apply)"
                required
                options={LOOKING_FOR_OPTIONS}
                selected={form.lookingFor}
                onChange={(lookingFor) => update({ lookingFor })}
              />
            </>
          ) : null}
        </View>

        {error ? (
          <View className="mt-4 flex-row items-start gap-2 rounded-xl border border-kin-coral-200 bg-kin-coral-50 px-3 py-2">
            <Text accessibilityRole="alert" className="flex-1 text-sm text-kin-coral-700">
              {error}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Dismiss error" onPress={() => setError('')} hitSlop={8}>
              <Ionicons name="close" size={18} color={COLORS.coral} />
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <View className="border-t border-kin-stone-300/60 bg-white px-4 pt-2" style={{ paddingBottom: insets.bottom + 12 }}>
        <Text accessibilityLiveRegion="polite" className="mb-2 text-center text-xs text-kin-stone-500">
          {isSaving ? 'Saving…' : hasUnsavedChanges ? 'Unsaved changes' : 'No unsaved changes'}
        </Text>
        <View className="flex-row gap-3">
          <Button
            label="Cancel"
            variant="secondary"
            onPress={() => navigation.goBack()}
            disabled={isSaving}
            className="flex-1"
          />
          <Button
            label="Save changes"
            loadingLabel="Saving..."
            onPress={handleSave}
            isLoading={isSaving}
            className="flex-[1.5]"
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};
