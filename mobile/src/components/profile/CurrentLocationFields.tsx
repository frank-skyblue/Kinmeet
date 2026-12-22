import { useMemo } from 'react';
import { CityField } from '../common/CityField';
import { CountryFlag } from '../common/CountryFlag';
import { SelectField } from '../common/SelectField';
import { COUNTRY_OPTIONS, NO_PROVINCE, getCountryCode, getProvinceOptions } from '../../constants/profileOptions';
import { getCityProvinces, type ResolvedCityLocation } from '../../utils/citySearch';

/** Where the user lives now. The city search and province list only cover the chosen country. */
export type CurrentLocation = {
  currentCountry: string;
  currentCountryCode: string;
  currentCity: string;
  currentProvince: string;
};

const countryHasProvinces = (countryCode: string) =>
  getProvinceOptions(countryCode).some((option) => option.value !== NO_PROVINCE);

/** The provinces a known city is in, when the country has provinces; empty for an unknown city. */
const provincesForCity = ({ currentCity, currentCountryCode }: CurrentLocation) =>
  countryHasProvinces(currentCountryCode) ? getCityProvinces(currentCity, currentCountryCode) : [];

/** A message when the chosen province doesn't contain the typed city, e.g. Toronto in Quebec. */
export const getCityProvinceMismatch = (location: CurrentLocation): string | null => {
  const provinces = provincesForCity(location);
  if (!location.currentProvince || provinces.length === 0 || provinces.includes(location.currentProvince)) {
    return null;
  }
  return `${location.currentCity.trim()} is not in ${location.currentProvince}. Choose ${provinces.join(' or ')}.`;
};

type CurrentLocationFieldsProps = {
  value: CurrentLocation;
  onChange: (changes: Partial<CurrentLocation>) => void;
  cityRequired?: boolean;
};

/** Country, then city, then province, kept consistent with each other (shared by sign-up and edit profile). */
export const CurrentLocationFields = ({ value, onChange, cityRequired = false }: CurrentLocationFieldsProps) => {
  const countryProvinceOptions = getProvinceOptions(value.currentCountryCode);
  // Countries without subdivisions in the data (e.g. Aruba) get a single "no subdivision" option.
  const hasProvinces = countryHasProvinces(value.currentCountryCode);

  // A known city limits the province to the one(s) it's actually in: Toronto → Ontario only.
  const { currentCity, currentCountryCode } = value;
  const cityProvinces = useMemo(
    () => (hasProvinces ? getCityProvinces(currentCity, currentCountryCode) : []),
    [hasProvinces, currentCity, currentCountryCode],
  );
  const provinceOptions =
    cityProvinces.length > 0
      ? countryProvinceOptions.filter((option) => cityProvinces.includes(option.value))
      : countryProvinceOptions;
  const isProvinceSetByCity = cityProvinces.length === 1;

  const handleCountryChange = (countryName: string) => {
    if (countryName === value.currentCountry) return;
    const countryCode = getCountryCode(countryName);
    // City and province belonged to the previous country.
    onChange({
      currentCountry: countryName,
      currentCountryCode: countryCode,
      currentCity: '',
      currentProvince: countryHasProvinces(countryCode) ? '' : NO_PROVINCE,
    });
  };

  /** Keeps the province consistent with a typed city: fills it in, or clears one the city isn't in. */
  const handleCityChange = (currentCity: string) => {
    if (!hasProvinces) {
      onChange({ currentCity });
      return;
    }
    const provinces = getCityProvinces(currentCity, value.currentCountryCode);
    if (provinces.length === 1) {
      onChange({ currentCity, currentProvince: provinces[0] });
    } else if (provinces.length > 1 && !provinces.includes(value.currentProvince)) {
      onChange({ currentCity, currentProvince: '' });
    } else {
      onChange({ currentCity });
    }
  };

  const handlePickCity = (resolved: ResolvedCityLocation) => {
    // Only fill the province if it's one the picker knows, so the field never shows a value it can't list.
    const isKnownProvince = countryProvinceOptions.some((option) => option.value === resolved.provinceName);
    onChange({
      currentCity: resolved.cityName,
      ...(isKnownProvince ? { currentProvince: resolved.provinceName } : {}),
    });
  };

  return (
    <>
      <SelectField
        label="Country"
        required
        options={COUNTRY_OPTIONS}
        value={value.currentCountry}
        onChange={handleCountryChange}
        placeholder="e.g., Canada"
        leading={<CountryFlag country={value.currentCountry} />}
        renderOptionLeading={(option) => <CountryFlag country={option.value} />}
      />

      <CityField
        label={cityRequired ? 'City or town' : 'City or town (optional)'}
        required={cityRequired}
        countryCode={value.currentCountryCode}
        value={value.currentCity}
        onChangeText={handleCityChange}
        onPickCity={handlePickCity}
        helperText="Type a few letters and choose a match to fill in your province"
      />

      {/* Hidden for countries without provinces; their province is saved as "N/A". */}
      {!value.currentCountryCode || hasProvinces ? (
        <SelectField
          label="Province/State"
          required
          options={provinceOptions}
          value={value.currentProvince}
          onChange={(currentProvince) => onChange({ currentProvince })}
          placeholder={value.currentCountryCode ? 'e.g., Ontario' : 'Choose a country first'}
          disabled={!value.currentCountryCode || isProvinceSetByCity}
          helperText={
            isProvinceSetByCity
              ? `Set from your city. ${value.currentCity.trim()} is only in ${cityProvinces[0]}.`
              : cityProvinces.length > 1
                ? `${value.currentCity.trim()} is in more than one province/state. Choose yours.`
                : undefined
          }
        />
      ) : null}
    </>
  );
};
