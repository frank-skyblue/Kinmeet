import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { profileAPI } from '../../../services/api';
import type { UserProfile } from '../../../types';
import { EditProfileScreen } from '../EditProfileScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible' },
}));

jest.mock('../../../services/api', () => ({
  profileAPI: {
    getProfile: jest.fn(),
    updateProfile: jest.fn(),
    uploadPhoto: jest.fn(),
    deletePhoto: jest.fn(),
  },
  getPhotoUrl: (path: string) => path,
}));

const mockUpdateUser = jest.fn();
jest.mock('../../../contexts/useAuth', () => ({
  useAuth: () => ({ updateUser: mockUpdateUser }),
}));

const lucia = (extra: Partial<UserProfile> = {}): UserProfile => ({
  _id: 'me-1',
  username: 'lucia_m',
  firstName: 'Lucia',
  lastName: 'Martinez',
  about: 'Hola!',
  educationLevel: "Bachelor's Degree",
  homeCountry: 'Mexico',
  currentCountry: 'Canada',
  currentProvince: 'Ontario',
  currentCity: 'Toronto',
  languages: ['Spanish', 'English'],
  interests: [],
  lookingFor: ['Friendship'],
  gender: 'female',
  dateOfBirth: '1995-04-12T00:00:00.000Z',
  ...extra,
});

const NEW_PHOTO_URL = 'https://res.cloudinary.com/demo/image/upload/avatars/me-1.jpg';

const pickedPhoto = (extra: Partial<ImagePicker.ImagePickerAsset> = {}): ImagePicker.ImagePickerResult => ({
  canceled: false,
  assets: [
    { uri: 'file:///new.jpg', mimeType: 'image/jpeg', fileName: 'new.jpg', fileSize: 1000, width: 100, height: 100, ...extra },
  ],
});

const mockGoBack = jest.fn();
const mockDispatch = jest.fn();
let beforeRemove: ((event: unknown) => void) | undefined;

const renderScreen = async () => {
  const props = {
    navigation: {
      goBack: mockGoBack,
      dispatch: mockDispatch,
      addListener: (name: string, listener: (event: unknown) => void) => {
        if (name === 'beforeRemove') beforeRemove = listener;
        return () => {};
      },
    },
    route: { key: 'EditProfile', name: 'EditProfile' },
  } as unknown as React.ComponentProps<typeof EditProfileScreen>;
  await render(<EditProfileScreen {...props} />);
  await screen.findByText('Edit Profile');
};

const press = async (label: string) => {
  await fireEvent.press(screen.getByLabelText(label));
};

const openTab = async (name: string) => {
  await fireEvent.press(screen.getByRole('tab', { name }));
};

/** What the user would see as leaving: the beforeRemove event, as React Navigation sends it. */
const tryToLeave = () => {
  const event = { preventDefault: jest.fn(), data: { action: { type: 'GO_BACK' } } };
  beforeRemove?.(event);
  return event;
};

describe('EditProfileScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    beforeRemove = undefined;
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.mocked(profileAPI.getProfile).mockResolvedValue({ success: true, user: lucia() });
    jest.mocked(profileAPI.updateProfile).mockImplementation(async (data) => ({
      success: true,
      user: { ...lucia(), ...data } as UserProfile,
    }));
    jest.mocked(profileAPI.uploadPhoto).mockResolvedValue({ success: true, photo: NEW_PHOTO_URL });
    jest.mocked(profileAPI.deletePhoto).mockResolvedValue({ success: true, message: 'Photo removed successfully' });
  });

  test('opens on the basic tab with the current profile filled in', async () => {
    await renderScreen();

    expect(screen.getByRole('tab', { name: 'Basic Information', selected: true })).toBeTruthy();
    expect(screen.getByLabelText('First name').props.value).toBe('Lucia');
    expect(screen.getByLabelText('Last name').props.value).toBe('Martinez');
    expect(screen.getByText('No unsaved changes')).toBeTruthy();

    await openTab('About You');
    expect(screen.getByLabelText('About you').props.value).toBe('Hola!');
  });

  test('saves the edited profile, updates the signed-in user and goes back', async () => {
    await renderScreen();

    await fireEvent.changeText(screen.getByLabelText('First name'), 'Lucía');
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
    await openTab('About You');
    await fireEvent.changeText(screen.getByLabelText('About you'), '');
    await press('Save changes');

    await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
    expect(profileAPI.updateProfile).toHaveBeenCalledWith({
      firstName: 'Lucía',
      lastName: 'Martinez',
      dateOfBirth: '1995-04-12',
      gender: 'female',
      about: '',
      industry: '',
      currentCity: 'Toronto',
      educationLevel: "Bachelor's Degree",
      homeCountry: 'Mexico',
      currentCountry: 'Canada',
      currentProvince: 'Ontario',
      languages: ['Spanish', 'English'],
      interests: [],
      lookingFor: ['Friendship'],
    });
    expect(profileAPI.uploadPhoto).not.toHaveBeenCalled();
    expect(profileAPI.deletePhoto).not.toHaveBeenCalled();
    expect(mockUpdateUser).toHaveBeenCalledWith({ firstName: 'Lucía', lastName: 'Martinez', photo: undefined });
  });

  test('a problem on another tab opens that tab and blocks saving', async () => {
    await renderScreen();

    await openTab('Languages & Interests');
    await press('Friendship');
    await openTab('Basic Information');
    await press('Save changes');

    expect(await screen.findByText('Please select what you are looking for')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Languages & Interests', selected: true })).toBeTruthy();
    expect(profileAPI.updateProfile).not.toHaveBeenCalled();
  });

  test('requires a first and last name', async () => {
    await renderScreen();

    await fireEvent.changeText(screen.getByLabelText('Last name'), '  ');
    await press('Save changes');

    expect(await screen.findByText('First name and last name are required')).toBeTruthy();
    expect(profileAPI.updateProfile).not.toHaveBeenCalled();
  });

  describe('photo', () => {
    test('uploads a picked photo when saving, then saves the rest', async () => {
      jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(pickedPhoto());
      await renderScreen();

      await press('Upload photo');
      expect(await screen.findByLabelText('New profile photo preview')).toBeTruthy();
      expect(screen.getByText('Unsaved changes')).toBeTruthy();
      // Nothing is sent until Save.
      expect(profileAPI.uploadPhoto).not.toHaveBeenCalled();

      await press('Save changes');

      await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
      expect(profileAPI.uploadPhoto).toHaveBeenCalledWith({ uri: 'file:///new.jpg', name: 'new.jpg', type: 'image/jpeg' });
      expect(jest.mocked(profileAPI.uploadPhoto).mock.invocationCallOrder[0]).toBeLessThan(
        jest.mocked(profileAPI.updateProfile).mock.invocationCallOrder[0],
      );
      expect(mockUpdateUser).toHaveBeenCalledWith(expect.objectContaining({ photo: NEW_PHOTO_URL }));
    });

    test('removes the current photo when saving', async () => {
      jest.mocked(profileAPI.getProfile).mockResolvedValue({ success: true, user: lucia({ photo: 'https://old.jpg' }) });
      await renderScreen();

      expect(screen.getByLabelText('Current profile photo')).toBeTruthy();
      await press('Remove photo');
      expect(screen.getByLabelText('No profile photo')).toBeTruthy();
      await press('Save changes');

      await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
      expect(profileAPI.deletePhoto).toHaveBeenCalled();
      expect(profileAPI.uploadPhoto).not.toHaveBeenCalled();
      expect(mockUpdateUser).toHaveBeenCalledWith(expect.objectContaining({ photo: undefined }));
    });

    test('rejects a photo over 5 MB without staging it', async () => {
      jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(pickedPhoto({ fileSize: 6 * 1024 * 1024 }));
      await renderScreen();

      await press('Upload photo');

      expect(await screen.findByText('Image must be under 5 MB')).toBeTruthy();
      expect(screen.queryByLabelText('New profile photo preview')).toBeNull();
    });

    test('rejects file types the server does not accept', async () => {
      jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(pickedPhoto({ mimeType: 'image/heic' }));
      await renderScreen();

      await press('Upload photo');

      expect(await screen.findByText('Only JPEG, PNG, WebP, and GIF images are allowed')).toBeTruthy();
    });

    test('a failed upload shows the error and keeps you on the screen without saving the rest', async () => {
      jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(pickedPhoto());
      jest.mocked(profileAPI.uploadPhoto).mockRejectedValue(new Error('Image must be under 5 MB'));
      await renderScreen();

      await press('Upload photo');
      await screen.findByLabelText('New profile photo preview');
      await press('Save changes');

      expect(await screen.findByText('Image must be under 5 MB')).toBeTruthy();
      expect(profileAPI.updateProfile).not.toHaveBeenCalled();
      expect(mockGoBack).not.toHaveBeenCalled();
      expect(screen.getByLabelText('New profile photo preview')).toBeTruthy();
    });

    test('after an upload succeeds but the profile save fails, retrying does not upload again', async () => {
      jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(pickedPhoto());
      jest.mocked(profileAPI.updateProfile).mockRejectedValueOnce(new Error('Network Error'));
      await renderScreen();

      await press('Upload photo');
      await screen.findByLabelText('New profile photo preview');
      await press('Save changes');
      expect(await screen.findByText('Network Error')).toBeTruthy();

      await press('Save changes');

      await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
      expect(profileAPI.uploadPhoto).toHaveBeenCalledTimes(1);
      expect(profileAPI.updateProfile).toHaveBeenCalledTimes(2);
      expect(mockUpdateUser).toHaveBeenCalledWith(expect.objectContaining({ photo: NEW_PHOTO_URL }));
    });
  });

  describe('leaving', () => {
    test('asks before discarding unsaved changes', async () => {
      await renderScreen();
      await fireEvent.changeText(screen.getByLabelText('First name'), 'Lu');

      const event = tryToLeave();

      expect(event.preventDefault).toHaveBeenCalled();
      expect(Alert.alert).toHaveBeenCalledWith('Discard changes?', expect.any(String), expect.any(Array));
      const discard = jest.mocked(Alert.alert).mock.lastCall?.[2]?.find((button) => button.text === 'Discard');
      discard?.onPress?.();
      expect(mockDispatch).toHaveBeenCalledWith(event.data.action);
    });

    test('leaves without asking when nothing changed', async () => {
      await renderScreen();

      const event = tryToLeave();

      expect(event.preventDefault).not.toHaveBeenCalled();
      expect(Alert.alert).not.toHaveBeenCalled();
    });
  });

  test('a failed load offers a retry', async () => {
    jest.mocked(profileAPI.getProfile).mockRejectedValueOnce(new Error('Network Error'));
    const props = {
      navigation: { goBack: mockGoBack, dispatch: mockDispatch, addListener: () => () => {} },
      route: { key: 'EditProfile', name: 'EditProfile' },
    } as unknown as React.ComponentProps<typeof EditProfileScreen>;
    await render(<EditProfileScreen {...props} />);

    expect(await screen.findByText('Network Error')).toBeTruthy();
    await press('Try again');

    expect(await screen.findByText('Edit Profile')).toBeTruthy();
  });
});
