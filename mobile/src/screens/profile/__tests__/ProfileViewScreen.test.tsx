import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { blockAPI, profileAPI } from '../../../services/api';
import type { UserProfile } from '../../../types';
import { ProfileViewScreen } from '../ProfileViewScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('../../../services/api', () => ({
  profileAPI: {
    getUserProfile: jest.fn(),
  },
  blockAPI: {
    blockUser: jest.fn(),
    reportUser: jest.fn(),
  },
  getPhotoUrl: (path: string) => path,
}));

const mockAuthUser = { id: 'me-1', email: 'me@example.com', firstName: 'Lucia', lastName: 'Martinez', profileComplete: true };
jest.mock('../../../contexts/useAuth', () => ({
  useAuth: () => ({ user: mockAuthUser }),
}));

const pierre = (extra: Partial<UserProfile> = {}): UserProfile => ({
  _id: 'other-1',
  username: 'pie_c',
  firstName: 'Pierre',
  homeCountry: 'France',
  currentCity: 'Toronto',
  currentProvince: 'Ontario',
  currentCountry: 'Canada',
  languages: ['French', 'English'],
  interests: ['Cycling'],
  lookingFor: ['Friendship', 'Networking'],
  jobTitle: 'Chef',
  company: 'Le Petit Four',
  educationLevel: "Master's Degree",
  gender: 'male',
  ...extra,
});

const httpError = (status: number) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    isAxiosError: true,
    response: { status, data: {} },
  });

const mockGoBack = jest.fn();

const renderScreen = async () => {
  const props = {
    navigation: { goBack: mockGoBack },
    route: { key: 'ProfileView', name: 'ProfileView', params: { username: 'pie_c' } },
  } as unknown as React.ComponentProps<typeof ProfileViewScreen>;
  await render(<ProfileViewScreen {...props} />);
};

/** Taps a button of the last Alert.alert. */
const confirmAlert = async (buttonText: string) => {
  const buttons = jest.mocked(Alert.alert).mock.lastCall?.[2] ?? [];
  await buttons.find((button) => button.text === buttonText)?.onPress?.();
};

describe('ProfileViewScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  test('loads the profile by username and shows its sections', async () => {
    jest.mocked(profileAPI.getUserProfile).mockResolvedValue({ success: true, user: pierre() });

    await renderScreen();

    expect(await screen.findByText('@pie_c')).toBeTruthy();
    expect(profileAPI.getUserProfile).toHaveBeenCalledWith('pie_c');
    expect(screen.getByRole('header', { name: 'Pierre' })).toBeTruthy();
    expect(screen.getByText('Toronto, Ontario, Canada')).toBeTruthy();
    expect(screen.getByText('Networking')).toBeTruthy();
    expect(screen.getByText('Chef · Le Petit Four')).toBeTruthy();
    expect(screen.getByText("Master's Degree")).toBeTruthy();
  });

  test('leaves out sections the person has not filled in', async () => {
    jest.mocked(profileAPI.getUserProfile).mockResolvedValue({
      success: true,
      user: pierre({ about: undefined, educationLevel: undefined, jobTitle: undefined, company: undefined, interests: [] }),
    });

    await renderScreen();

    await screen.findByText('@pie_c');
    expect(screen.queryByText('About')).toBeNull();
    expect(screen.queryByText('Education')).toBeNull();
    expect(screen.queryByText('Work')).toBeNull();
    expect(screen.queryByText('Interests')).toBeNull();
    expect(screen.getByText('Looking for')).toBeTruthy();
  });

  test('shows the full name when the server sends a last name (a kin)', async () => {
    jest.mocked(profileAPI.getUserProfile).mockResolvedValue({ success: true, user: pierre({ lastName: 'Curie' }) });

    await renderScreen();

    expect(await screen.findByRole('header', { name: 'Pierre Curie' })).toBeTruthy();
  });

  test('a 404 shows the same not-available screen for blocked, deactivated or missing accounts', async () => {
    jest.mocked(profileAPI.getUserProfile).mockRejectedValue(httpError(404));

    await renderScreen();

    expect(await screen.findByText("This profile isn't available")).toBeTruthy();
    await fireEvent.press(screen.getByText('Go back'));
    expect(mockGoBack).toHaveBeenCalled();
  });

  test('a network error offers to try again', async () => {
    jest
      .mocked(profileAPI.getUserProfile)
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce({ success: true, user: pierre() });

    await renderScreen();

    await fireEvent.press(await screen.findByText('Try again'));

    expect(await screen.findByText('@pie_c')).toBeTruthy();
    expect(profileAPI.getUserProfile).toHaveBeenCalledTimes(2);
  });

  test('Block asks first, then blocks and leaves the profile', async () => {
    jest.mocked(profileAPI.getUserProfile).mockResolvedValue({ success: true, user: pierre() });
    jest.mocked(blockAPI.blockUser).mockResolvedValue({ success: true, message: 'Blocked' });

    await renderScreen();

    await fireEvent.press(await screen.findByLabelText('More actions for Pierre'));
    await fireEvent.press(screen.getByLabelText('Block Pierre'));
    expect(blockAPI.blockUser).not.toHaveBeenCalled();

    await confirmAlert('Block');

    await waitFor(() => expect(blockAPI.blockUser).toHaveBeenCalledWith('other-1'));
    expect(mockGoBack).toHaveBeenCalled();
  });

  test('has no Report or Block menu on your own profile', async () => {
    jest.mocked(profileAPI.getUserProfile).mockResolvedValue({ success: true, user: pierre({ _id: 'me-1' }) });

    await renderScreen();

    await screen.findByText('@pie_c');
    expect(screen.queryByLabelText('More actions for Pierre')).toBeNull();
  });
});
