import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import axios from 'axios';
import { ActionMenu } from '../../components/common/ActionMenu';
import { ReportUserModal } from '../../components/common/ReportUserModal';
import { ProfileDetails } from '../../components/profile/ProfileDetails';
import { COLORS } from '../../constants/colors';
import { useAuth } from '../../contexts/useAuth';
import type { ProfileStackParamList } from '../../navigation/types';
import { blockAPI, profileAPI } from '../../services/api';
import type { UserProfile } from '../../types';
import { getErrorMessage } from '../../utils/error';

type ProfileViewScreenProps = NativeStackScreenProps<ProfileStackParamList, 'ProfileView'>;

/** 'unavailable' covers blocked, deactivated and missing accounts: the server answers 404 for all three. */
type LoadState = 'loading' | 'loaded' | 'unavailable' | 'error';

export const ProfileViewScreen = ({ navigation, route }: ProfileViewScreenProps) => {
  const { username } = route.params;
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [reloadKey, setReloadKey] = useState(0);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isBlocking, setIsBlocking] = useState(false);

  useEffect(() => {
    let isActive = true;
    setLoadState('loading');

    profileAPI
      .getUserProfile(username)
      .then((response) => {
        if (!isActive) return;
        setProfile(response.user);
        setLoadState('loaded');
      })
      .catch((err: unknown) => {
        if (!isActive) return;
        setProfile(null);
        setLoadState(axios.isAxiosError(err) && err.response?.status === 404 ? 'unavailable' : 'error');
      });

    return () => {
      isActive = false;
    };
  }, [username, reloadKey]);

  const handleBack = () => {
    navigation.goBack();
  };

  const confirmBlock = (target: UserProfile) => {
    Alert.alert(
      `Block ${target.firstName}?`,
      "You won't see each other anywhere on KinMeet, and they won't be able to message you. " +
        'You can unblock them in Settings & Privacy.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            setIsBlocking(true);
            try {
              await blockAPI.blockUser(target._id);
              navigation.goBack();
            } catch (err: unknown) {
              Alert.alert('Could not block', getErrorMessage(err, 'Please try again.'));
            } finally {
              setIsBlocking(false);
            }
          },
        },
      ],
    );
  };

  const isOwnProfile = Boolean(profile && user && profile._id === user.id);

  return (
    <ScrollView
      className="flex-1 bg-kin-beige"
      contentContainerClassName="flex-grow px-4 pb-8"
      contentContainerStyle={{ paddingTop: insets.top + 8 }}
    >
      <Pressable
        onPress={handleBack}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        className="h-11 w-11 items-center justify-center rounded-full border border-kin-stone-200 bg-white active:bg-kin-stone-100"
      >
        <Ionicons name="arrow-back" size={22} color={COLORS.navy} />
      </Pressable>

      {loadState === 'loading' ? (
        <View className="flex-1 items-center justify-center py-16" accessibilityLabel="Loading profile">
          <ActivityIndicator size="large" color={COLORS.coral} />
          <Text className="mt-4 text-kin-navy">Loading profile...</Text>
        </View>
      ) : null}

      {loadState === 'unavailable' ? (
        <View className="flex-1 items-center justify-center px-6 py-16">
          <View className="mb-5 h-24 w-24 items-center justify-center rounded-full bg-kin-stone-100">
            <Ionicons name="person-outline" size={40} color={COLORS.stone500} />
          </View>
          <Text accessibilityRole="header" className="text-center text-xl font-bold text-kin-navy">
            This profile isn't available
          </Text>
          <Text className="mt-2 text-center text-[15px] leading-6 text-kin-navy/80">
            The link may be out of date, or the account is no longer on KinMeet.
          </Text>
          <Pressable
            onPress={handleBack}
            accessibilityRole="button"
            className="mt-6 h-12 justify-center rounded-xl bg-kin-navy px-6 active:opacity-80"
          >
            <Text className="text-base font-semibold text-white">Go back</Text>
          </Pressable>
        </View>
      ) : null}

      {loadState === 'error' ? (
        <View className="flex-1 items-center justify-center px-6 py-16">
          <Text accessibilityRole="alert" className="text-center text-[15px] text-kin-coral-700">
            Couldn't load this profile. Check your connection and try again.
          </Text>
          <Pressable
            onPress={() => setReloadKey((key) => key + 1)}
            accessibilityRole="button"
            className="mt-4 h-12 justify-center rounded-xl border border-kin-navy px-6 active:bg-kin-stone-100"
          >
            <Text className="text-base font-semibold text-kin-navy">Try again</Text>
          </Pressable>
        </View>
      ) : null}

      {loadState === 'loaded' && profile ? (
        <View className="mt-4">
          <ProfileDetails
            profile={profile}
            menu={
              isOwnProfile ? undefined : (
                <ActionMenu
                  label={`More actions for ${profile.firstName}`}
                  items={[
                    {
                      label: `Report ${profile.firstName}`,
                      onSelect: () => setIsReportOpen(true),
                      variant: 'destructive',
                    },
                    {
                      label: isBlocking ? 'Working…' : `Block ${profile.firstName}`,
                      onSelect: () => confirmBlock(profile),
                      variant: 'destructive',
                      disabled: isBlocking,
                    },
                  ]}
                />
              )
            }
          />
        </View>
      ) : null}

      {profile && isReportOpen ? (
        <ReportUserModal
          isOpen
          userId={profile._id}
          displayName={profile.firstName}
          onClose={() => setIsReportOpen(false)}
          onBlocked={() => navigation.goBack()}
        />
      ) : null}
    </ScrollView>
  );
};
