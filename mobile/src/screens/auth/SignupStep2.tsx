import { Image, Pressable, Text, View } from 'react-native';
import { BirthdayField } from '../../components/common/BirthdayField';
import { Button } from '../../components/common/Button';
import { CountryFlag } from '../../components/common/CountryFlag';
import { FormField } from '../../components/common/FormField';
import { SelectField } from '../../components/common/SelectField';
import {
  CurrentLocationFields,
  getCityProvinceMismatch,
  type CurrentLocation,
} from '../../components/profile/CurrentLocationFields';
import { HOME_COUNTRY_OPTIONS, SIGNUP_GENDER_OPTIONS } from '../../constants/profileOptions';
import { ABOUT_MAX_LENGTH } from '../../constants/validation';
import { dobIsoBoundsUtc } from '../../utils/age';
import { pickProfilePhoto } from '../../utils/profilePhoto';
import type { SignupStepProps } from './signupForm';

type SignupStep2Props = SignupStepProps & {
  onNext: () => void;
  onBack: () => void;
};

export const SignupStep2 = ({ form, onChange, setError, onNext, onBack }: SignupStep2Props) => {
  const { minIsoUtc, todayIsoUtc } = dobIsoBoundsUtc();

  const location: CurrentLocation = {
    currentCountry: form.currentCountry,
    currentCountryCode: form.currentCountryCode,
    currentCity: form.currentCity,
    currentProvince: form.currentProvince,
  };

  const handlePickPhoto = async () => {
    const result = await pickProfilePhoto();
    if (!result) return;
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setError('');
    onChange({ photo: result.photo });
  };

  // ---- Validation ----

  const validate = (): boolean => {
    const missing: string[] = [];
    if (!form.firstName.trim()) missing.push('first name');
    if (!form.lastName.trim()) missing.push('last name');
    if (!form.homeCountry) missing.push('home country');
    if (!form.dateOfBirth.trim()) missing.push('date of birth');
    if (!form.gender.trim()) missing.push('gender');

    if (!form.currentCountry) missing.push('country you live in');
    if (!form.currentCity.trim()) missing.push('city');
    if (!form.currentProvince) missing.push('province/state');

    // Backstop for the location fields' rule: a known city must be in the chosen province.
    const mismatch = getCityProvinceMismatch(location);
    if (mismatch) {
      setError(mismatch);
      return false;
    }

    if (missing.length > 0) {
      setError(`Please fill in: ${missing.join(', ')}`);
      return false;
    }

    const dob = form.dateOfBirth.trim();
    if (dob > todayIsoUtc || dob < minIsoUtc) {
      setError('Invalid date of birth');
      return false;
    }
    if (form.about.length > ABOUT_MAX_LENGTH) {
      setError(`About section must be ${ABOUT_MAX_LENGTH} characters or fewer`);
      return false;
    }
    return true;
  };

  const handleNext = () => {
    setError('');
    if (validate()) onNext();
  };

  return (
    <View className="w-full">
      <Text className="mb-4 text-xl font-bold text-kin-navy">Profile information</Text>

      {/* Photo */}
      <View className="mb-6 items-center">
        {form.photo ? (
          <Image
            source={{ uri: form.photo.uri }}
            accessibilityLabel="Profile photo preview"
            className="h-24 w-24 rounded-full border-4 border-kin-stone-300"
          />
        ) : (
          <View className="h-24 w-24 items-center justify-center rounded-full border-2 border-dashed border-kin-stone-300 bg-kin-beige">
            <Text className="text-3xl">📷</Text>
          </View>
        )}
        <View className="mt-3 flex-row gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={form.photo ? 'Change photo' : 'Add photo'}
            onPress={handlePickPhoto}
            className="rounded-xl border border-kin-teal px-4 py-2 active:bg-kin-teal-100"
          >
            <Text className="text-sm font-semibold text-kin-teal">
              {form.photo ? 'Change photo' : 'Add photo'}
            </Text>
          </Pressable>
          {form.photo ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
              onPress={() => onChange({ photo: null })}
              className="rounded-xl border border-kin-coral-200 px-4 py-2 active:bg-kin-coral-50"
            >
              <Text className="text-sm font-semibold text-kin-coral-700">Remove</Text>
            </Pressable>
          ) : null}
        </View>
        <Text className="mt-2 text-xs text-kin-stone-500">
          Optional. JPEG, PNG, WebP, or GIF. Max 5 MB.
        </Text>
      </View>

      {/* Name */}
      <FormField
        label="First name"
        required
        value={form.firstName}
        onChangeText={(firstName) => onChange({ firstName })}
        autoComplete="given-name"
        textContentType="givenName"
      />
      <FormField
        label="Last name"
        required
        helperText="Hidden until kin request is accepted"
        value={form.lastName}
        onChangeText={(lastName) => onChange({ lastName })}
        autoComplete="family-name"
        textContentType="familyName"
      />

      <FormField
        label="About you"
        helperText={`${form.about.length}/${ABOUT_MAX_LENGTH} characters`}
        value={form.about}
        onChangeText={(about) => onChange({ about })}
        placeholder="Tell others a bit about yourself..."
        multiline
        maxLength={ABOUT_MAX_LENGTH}
      />

      <SelectField
        label="Your home country"
        required
        leading={<CountryFlag country={form.homeCountry} />}
        options={HOME_COUNTRY_OPTIONS}
        value={form.homeCountry}
        onChange={(homeCountry) => onChange({ homeCountry })}
        placeholder="e.g., Nigeria"
        helperText="The country where you were born or raised"
        renderOptionLeading={(option) => <CountryFlag country={option.value}/>}
      />

      {/* Current location */}
      <View className="mb-4 border-t border-kin-stone-300 pt-6">
        <Text className="mb-4 text-base font-semibold text-kin-navy">Where you live now</Text>

        <CurrentLocationFields value={location} onChange={onChange} cityRequired />
      </View>

      <BirthdayField
        label="Date of birth"
        required
        value={form.dateOfBirth}
        minIsoDate={minIsoUtc}
        maxIsoDate={todayIsoUtc}
        onChange={(dateOfBirth) => onChange({ dateOfBirth })}
      />

      <SelectField
        label="Gender"
        required
        options={SIGNUP_GENDER_OPTIONS}
        value={form.gender}
        onChange={(gender) => onChange({ gender })}
        placeholder="Select gender"
      />

      <View className="mt-2 flex-row gap-3">
        <Button label="Back" variant="secondary" onPress={onBack} className="flex-1" />
        <Button label="Next" onPress={handleNext} className="flex-1" />
      </View>
    </View>
  );
};
