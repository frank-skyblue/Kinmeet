import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { authAPI, profileAPI, settingsAPI } from '../../../services/api';
import { AccountSettingsScreen } from '../AccountSettingsScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('../../../services/api', () => ({
  authAPI: { checkUsername: jest.fn() },
  profileAPI: { deleteProfile: jest.fn() },
  settingsAPI: {
    changeEmail: jest.fn(),
    changeUsername: jest.fn(),
    changePassword: jest.fn(),
    deactivateAccount: jest.fn(),
  },
}));

const mockAuth = {
  user: {
    id: 'u1',
    email: 'lucia@example.com',
    username: 'lucia',
    firstName: 'Lucia',
    lastName: 'Martinez',
    profileComplete: true,
  },
  updateUser: jest.fn(),
  logout: jest.fn(),
  endSessionAfterDeactivation: jest.fn(),
};
jest.mock('../../../contexts/useAuth', () => ({ useAuth: () => mockAuth }));

const navigation = { goBack: jest.fn(), navigate: jest.fn() };
const renderScreen = () =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  render(<AccountSettingsScreen navigation={navigation as any} route={{ key: 'Account', name: 'Account' } as any} />);

const axiosError = (message: string) =>
  Object.assign(new Error(message), { isAxiosError: true, response: { data: { message } } });

beforeEach(() => {
  jest.clearAllMocks();
});

describe('AccountSettingsScreen', () => {
  it('shows the current email and username', async () => {
    await renderScreen();
    expect(screen.getByText('lucia@example.com')).toBeTruthy();
    expect(screen.getByText('@lucia')).toBeTruthy();
  });

  it('changes the email with the current password and updates the stored user', async () => {
    jest.mocked(settingsAPI.changeEmail).mockResolvedValue({
      success: true,
      message: 'Email updated successfully',
      email: 'new@example.com',
    });
    await renderScreen();

    await fireEvent.press(screen.getByLabelText('Edit email address'));
    await fireEvent.changeText(screen.getByLabelText('New email address'), 'New@Example.com');
    await fireEvent.changeText(screen.getByLabelText('Current password'), 'Secret123');
    await fireEvent.press(screen.getByLabelText('Save'));

    await waitFor(() => expect(screen.getByText('Email updated successfully.')).toBeTruthy());
    expect(settingsAPI.changeEmail).toHaveBeenCalledWith({ newEmail: 'New@Example.com', currentPassword: 'Secret123' });
    expect(mockAuth.updateUser).toHaveBeenCalledWith({ email: 'new@example.com' });
    expect(screen.queryByLabelText('New email address')).toBeNull();
  });

  it('keeps the email form open with the server error', async () => {
    jest.mocked(settingsAPI.changeEmail).mockRejectedValue(axiosError('Current password is incorrect'));
    await renderScreen();

    await fireEvent.press(screen.getByLabelText('Edit email address'));
    await fireEvent.changeText(screen.getByLabelText('New email address'), 'new@example.com');
    await fireEvent.changeText(screen.getByLabelText('Current password'), 'wrong');
    await fireEvent.press(screen.getByLabelText('Save'));

    expect(await screen.findByText('Current password is incorrect')).toBeTruthy();
    expect(screen.getByLabelText('New email address')).toBeTruthy();
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  });

  it('only saves a username once the server says it is available', async () => {
    jest.mocked(authAPI.checkUsername).mockResolvedValue({ success: true, available: true });
    jest.mocked(settingsAPI.changeUsername).mockResolvedValue({
      success: true,
      message: 'Username updated successfully',
      username: 'lucia_m',
    });
    await renderScreen();

    await fireEvent.press(screen.getByLabelText('Edit username'));
    // The current username is the user's own, so there's nothing to save yet.
    expect(screen.getByText('This is your current username')).toBeTruthy();
    expect(screen.getByLabelText('Save')).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('New username'), 'Lucia_M');
    expect(screen.getByLabelText('New username').props.value).toBe('lucia_m');
    expect(await screen.findByText('Username available')).toBeTruthy();
    expect(authAPI.checkUsername).toHaveBeenCalledWith('lucia_m');

    await fireEvent.press(screen.getByLabelText('Save'));
    await waitFor(() => expect(screen.getByText('Username updated successfully.')).toBeTruthy());
    expect(settingsAPI.changeUsername).toHaveBeenCalledWith({ newUsername: 'lucia_m' });
    expect(mockAuth.updateUser).toHaveBeenCalledWith({ username: 'lucia_m' });
  });

  it('does not offer to save a taken username', async () => {
    jest.mocked(authAPI.checkUsername).mockResolvedValue({ success: true, available: false });
    await renderScreen();

    await fireEvent.press(screen.getByLabelText('Edit username'));
    await fireEvent.changeText(screen.getByLabelText('New username'), 'marie');

    expect(await screen.findByText('This username is already taken.')).toBeTruthy();
    expect(screen.getByLabelText('Save')).toBeDisabled();
  });

  it('rejects mismatched new passwords without calling the server', async () => {
    await renderScreen();

    await fireEvent.press(screen.getByLabelText('Change password'));
    await fireEvent.changeText(screen.getByLabelText('Current password'), 'Secret123');
    await fireEvent.changeText(screen.getByLabelText('New password'), 'NewSecret123');
    await fireEvent.changeText(screen.getByLabelText('Confirm new password'), 'NewSecret124');
    await fireEvent.press(screen.getByLabelText('Save'));

    expect(screen.getByText('New passwords do not match')).toBeTruthy();
    expect(settingsAPI.changePassword).not.toHaveBeenCalled();
  });

  it('changes the password', async () => {
    jest.mocked(settingsAPI.changePassword).mockResolvedValue({ success: true, message: 'ok' });
    await renderScreen();

    await fireEvent.press(screen.getByLabelText('Change password'));
    await fireEvent.changeText(screen.getByLabelText('Current password'), 'Secret123');
    await fireEvent.changeText(screen.getByLabelText('New password'), 'NewSecret123');
    await fireEvent.changeText(screen.getByLabelText('Confirm new password'), 'NewSecret123');
    await fireEvent.press(screen.getByLabelText('Save'));

    await waitFor(() => expect(screen.getByText('Password updated successfully.')).toBeTruthy());
    expect(settingsAPI.changePassword).toHaveBeenCalledWith({
      currentPassword: 'Secret123',
      newPassword: 'NewSecret123',
    });
  });

  it('deactivates with the current password, then signs this device out', async () => {
    jest.mocked(settingsAPI.deactivateAccount).mockResolvedValue({ success: true, message: 'ok' });
    await renderScreen();

    await fireEvent.press(screen.getByLabelText('Deactivate Account'));
    expect(screen.getByLabelText('Deactivate')).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Current password'), 'Secret123');
    await fireEvent.press(screen.getByLabelText('Deactivate'));

    await waitFor(() => expect(mockAuth.endSessionAfterDeactivation).toHaveBeenCalled());
    expect(settingsAPI.deactivateAccount).toHaveBeenCalledWith('Secret123');
  });

  it('stays signed in when deactivation fails', async () => {
    jest.mocked(settingsAPI.deactivateAccount).mockRejectedValue(axiosError('Current password is incorrect'));
    await renderScreen();

    await fireEvent.press(screen.getByLabelText('Deactivate Account'));
    await fireEvent.changeText(screen.getByLabelText('Current password'), 'wrong');
    await fireEvent.press(screen.getByLabelText('Deactivate'));

    expect(await screen.findByText('Current password is incorrect')).toBeTruthy();
    expect(mockAuth.endSessionAfterDeactivation).not.toHaveBeenCalled();
  });

  it('deletes the account only after "delete" is typed, then signs out', async () => {
    jest.mocked(profileAPI.deleteProfile).mockResolvedValue({ success: true, message: 'deleted' });
    await renderScreen();

    await fireEvent.press(screen.getByLabelText('Delete Account'));
    await fireEvent.changeText(screen.getByLabelText('Type delete to confirm'), 'delet');
    expect(screen.getByLabelText('Delete')).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('Type delete to confirm'), 'DELETE');
    await fireEvent.press(screen.getByLabelText('Delete'));

    await waitFor(() => expect(mockAuth.logout).toHaveBeenCalled());
    expect(profileAPI.deleteProfile).toHaveBeenCalledTimes(1);
  });

  it('shows a delete failure and keeps the session', async () => {
    jest.mocked(profileAPI.deleteProfile).mockRejectedValue(axiosError('Failed to delete account'));
    await renderScreen();

    await fireEvent.press(screen.getByLabelText('Delete Account'));
    await fireEvent.changeText(screen.getByLabelText('Type delete to confirm'), 'delete');
    await fireEvent.press(screen.getByLabelText('Delete'));

    expect(await screen.findByText('Failed to delete account')).toBeTruthy();
    expect(mockAuth.logout).not.toHaveBeenCalled();
  });
});
