import type { ComponentProps, ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { COLORS } from '../../constants/colors';
import { getPhotoUrl } from '../../services/api';
import type { UserProfile } from '../../types';
import { calculateAgeFromDateOfBirth } from '../../utils/age';
import { CountryFlag } from '../common/CountryFlag';

type ProfileDetailsProps = {
  profile: UserProfile;
  /** Shown in the card's top-right corner, e.g. the ••• menu on someone else's profile. */
  menu?: ReactNode;
};

type IconName = ComponentProps<typeof Ionicons>['name'];

const CARD_SHADOW = {
  shadowColor: COLORS.navy,
  shadowOpacity: 0.08,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 1 },
  elevation: 2,
};

const AVATAR_SHADOW = {
  shadowColor: COLORS.navy,
  shadowOpacity: 0.14,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 4,
};

const genderLabel = (value: string | undefined) => {
  if (value === 'female') return 'Female';
  if (value === 'male') return 'Male';
  if (value === 'other') return 'Other';
  return null;
};

const initialsOf = (profile: UserProfile) =>
  `${profile.firstName?.trim().charAt(0) ?? ''}${profile.lastName?.trim().charAt(0) ?? ''}`.toUpperCase() ||
  '?';

/** City, province, country with blanks, "N/A" and repeats left out (same as the web). */
const placeOf = (profile: UserProfile) => {
  const seen = new Set<string>();
  return [profile.currentCity, profile.currentProvince, profile.currentCountry]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part.length > 0 && part !== 'N/A')
    .filter((part) => {
      const key = part.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(', ');
};

const nonEmpty = (items: string[] | undefined) => (items ?? []).filter((item) => item?.trim().length > 0);

const Section = ({
  title,
  icon,
  iconColor = COLORS.teal,
  children,
}: {
  title: string;
  icon: IconName;
  iconColor?: string;
  children: ReactNode;
}) => (
  <View className="border-t border-kin-stone-200 px-6 py-5">
    <View className="mb-2.5 flex-row items-center gap-2">
      <Ionicons name={icon} size={16} color={iconColor} />
      <Text
        accessibilityRole="header"
        className="text-xs font-semibold uppercase tracking-widest text-kin-teal"
      >
        {title}
      </Text>
    </View>
    {children}
  </View>
);

const Chips = ({ items, chipClassName, textClassName }: { items: string[]; chipClassName: string; textClassName: string }) => (
  <View className="flex-row flex-wrap gap-2">
    {items.map((item, index) => (
      <View key={`${item}-${index}`} className={`rounded-full px-3 py-1.5 ${chipClassName}`}>
        <Text className={`text-sm font-medium ${textClassName}`}>{item}</Text>
      </View>
    ))}
  </View>
);

/**
 * Profile card shared by your own profile and other people's (port of the web FullProfileView).
 * Identity on top, then About, Looking for, Interests, Languages, Work and Education, each
 * hidden when empty. Last name only appears when the server sends it (your own profile, or a kin).
 */
export const ProfileDetails = ({ profile, menu }: ProfileDetailsProps) => {
  const fullName = [profile.firstName, profile.lastName].filter((part) => Boolean(part?.trim())).join(' ');
  const age = calculateAgeFromDateOfBirth(profile.dateOfBirth);
  const gender = genderLabel(profile.gender);
  const place = placeOf(profile);
  const about = profile.about?.trim();
  const role = [profile.jobTitle?.trim(), profile.company?.trim()].filter(Boolean).join(' · ');
  const industry = profile.industry?.trim();
  const education = profile.educationLevel?.trim();
  const lookingFor = nonEmpty(profile.lookingFor);
  const interests = nonEmpty(profile.interests);
  const languages = nonEmpty(profile.languages);

  return (
    <View className="overflow-hidden rounded-3xl border border-kin-stone-200 bg-white" style={CARD_SHADOW}>
      <View className="items-center px-6 pb-6 pt-7">
        {menu ? <View className="absolute right-2 top-2">{menu}</View> : null}

        <View className="mb-4 rounded-full" style={AVATAR_SHADOW}>
          {profile.photo ? (
            <Image
              accessibilityLabel={`${fullName}'s profile photo`}
              source={{ uri: getPhotoUrl(profile.photo) }}
              className="h-32 w-32 rounded-full border-4 border-white bg-kin-coral-100"
            />
          ) : (
            <View
              accessible={false}
              className="h-32 w-32 items-center justify-center rounded-full border-4 border-white bg-kin-coral-100"
            >
              <Text className="text-4xl font-semibold text-kin-coral-700">{initialsOf(profile)}</Text>
            </View>
          )}
        </View>

        <View className="flex-row flex-wrap items-center justify-center gap-x-2">
          <Text accessibilityRole="header" className="text-center text-[26px] font-bold leading-8 text-kin-navy">
            {fullName}
          </Text>
          <View accessible accessibilityLabel={`Home country: ${profile.homeCountry}`}>
            <CountryFlag country={profile.homeCountry} />
          </View>
        </View>

        {profile.username ? <Text className="mt-1 text-sm text-kin-teal">@{profile.username}</Text> : null}

        {gender || age !== null ? (
          <View className="mt-3 flex-row items-center gap-2">
            {gender ? <Text className="text-sm text-kin-navy/80">{gender}</Text> : null}
            {gender && age !== null ? (
              <Text accessible={false} className="text-sm text-kin-teal">
                ·
              </Text>
            ) : null}
            {age !== null ? (
              <Text accessibilityLabel={`${age} years old`} className="text-sm font-medium text-kin-coral-700">
                {age}
              </Text>
            ) : null}
          </View>
        ) : null}

        {place ? (
          <View
            accessible
            accessibilityLabel={`Lives in ${place}`}
            className="mt-2 flex-row flex-wrap items-center justify-center gap-1.5"
          >
            <Ionicons name="location-outline" size={16} color={COLORS.teal} />
            <Text className="text-sm text-kin-teal">{place}</Text>
            <CountryFlag country={profile.currentCountry} />
          </View>
        ) : null}
      </View>

      {about ? (
        <Section title="About" icon="information-circle-outline">
          <Text className="text-[15px] leading-6 text-kin-navy/90">{about}</Text>
        </Section>
      ) : null}

      {lookingFor.length > 0 ? (
        <Section title="Looking for" icon="heart-outline" iconColor={COLORS.coral600}>
          <Chips items={lookingFor} chipClassName="bg-kin-coral-100" textClassName="text-kin-coral-700" />
        </Section>
      ) : null}

      {interests.length > 0 ? (
        <Section title="Interests" icon="sparkles-outline" iconColor={COLORS.teal600}>
          <Chips items={interests} chipClassName="bg-kin-teal-100" textClassName="text-kin-teal-700" />
        </Section>
      ) : null}

      {languages.length > 0 ? (
        <Section title="Languages" icon="globe-outline">
          <Chips items={languages} chipClassName="bg-kin-stone-100" textClassName="text-kin-teal-800" />
        </Section>
      ) : null}

      {role || industry ? (
        <Section title="Work" icon="briefcase-outline">
          {role ? <Text className="text-sm font-medium text-kin-navy">{role}</Text> : null}
          {industry ? <Text className={`text-sm text-kin-teal ${role ? 'mt-1' : ''}`}>{industry}</Text> : null}
        </Section>
      ) : null}

      {education ? (
        <Section title="Education" icon="school-outline">
          <Text className="text-sm font-medium text-kin-navy">{education}</Text>
        </Section>
      ) : null}
    </View>
  );
};
