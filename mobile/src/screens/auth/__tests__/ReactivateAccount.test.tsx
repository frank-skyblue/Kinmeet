import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { TOKEN_KEY, USER_KEY } from '../../../constants/storage';
import { AuthProvider } from '../../../contexts/AuthContext';
import { ACCOUNT_DEACTIVATED_MESSAGE } from '../../../contexts/auth-context';
import { useAuth } from '../../../contexts/useAuth';
import { RootNavigator } from '../../../navigation/RootNavigator';
import { authAPI, settingsAPI } from '../../../services/api';
import { notifySessionEnded } from '../../../services/sessionEvents';
import type { User } from '../../../types';

const mockMemory = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn((key: string) => Promise.resolve(mockMemory.get(key) ?? null)),
  setItemAsync: jest.fn((key: string, value: string) => {
    mockMemory.set(key, value);
    return Promise.resolve();
  }),
  deleteItemAsync: jest.fn((key: string) => {
    mockMemory.delete(key);
    return Promise.resolve();
  }),
}));

jest.mock('../../../services/api', () => ({
  authAPI: {
    login: jest.fn(),
    logout: jest.fn(() => Promise.resolve({ success: true, message: 'Logged out' })),
  },
  settingsAPI: { reactivateAccount: jest.fn() },
}));

// The signed-in app and the sign-in screens are stand-ins: these tests are about which one shows.
jest.mock('../../../navigation/MainTabs', () => ({
  MainTabs: () => {
    const { Text: MockText } = require('react-native');
    return <MockText>Signed-in app</MockText>;
  },
}));
jest.mock('../../../navigation/AuthStack', () => ({
  AuthStack: () => {
    const { Text: MockText } = require('react-native');
    const { useAuth: useMockAuth } = require('../../../contexts/useAuth');
    const { authNotice } = useMockAuth();
    return <MockText>{authNotice ? `Login: ${authNotice}` : 'Login'}</MockText>;
  },
}));
jest.mock('../../../contexts/SocketProvider', () => ({ SocketProvider: ({ children }: { children: unknown }) => children }));
jest.mock('../../../contexts/ChatInboxProvider', () => ({
  ChatInboxProvider: ({ children }: { children: unknown }) => children,
}));
jest.mock('../../../contexts/ConnectionRequestsProvider', () => ({
  ConnectionRequestsProvider: ({ children }: { children: unknown }) => children,
}));

const activeUser: User = {
  id: 'u1',
  email: 'lucia@example.com',
  username: 'lucia',
  firstName: 'Lucia',
  lastName: 'Martinez',
  profileComplete: true,
  accountStatus: 'active',
};
const deactivatedUser: User = { ...activeUser, accountStatus: 'deactivated' };

const storeSession = (user: User) => {
  mockMemory.set(TOKEN_KEY, 'stored-token');
  mockMemory.set(USER_KEY, JSON.stringify(user));
};

/** Exposes endSessionAfterDeactivation to the test, as the Account screen would call it. */
let endSessionAfterDeactivation: () => Promise<void>;
const Probe = () => {
  ({ endSessionAfterDeactivation } = useAuth());
  return null;
};

const renderApp = () =>
  render(
    <AuthProvider>
      <Probe />
      <RootNavigator />
    </AuthProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockMemory.clear();
});

describe('reactivating a deactivated account', () => {
  it('asks a deactivated account that signs in to reactivate, then opens the app', async () => {
    storeSession(deactivatedUser);
    jest.mocked(settingsAPI.reactivateAccount).mockResolvedValue({
      success: true,
      message: 'ok',
      accountStatus: 'active',
    });
    await renderApp();

    expect(await screen.findByText('Welcome back, Lucia')).toBeTruthy();
    // Signed in already: no password needed.
    expect(screen.queryByLabelText('Password')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Reactivate Account'));

    expect(await screen.findByText('Signed-in app')).toBeTruthy();
    expect(JSON.parse(mockMemory.get(USER_KEY)!)).toMatchObject({ accountStatus: 'active' });
  });

  it('signs out when the user chooses to stay deactivated', async () => {
    storeSession(deactivatedUser);
    await renderApp();

    await fireEvent.press(await screen.findByLabelText('Stay Deactivated'));

    expect(await screen.findByText('Login')).toBeTruthy();
    expect(mockMemory.has(TOKEN_KEY)).toBe(false);
    expect(settingsAPI.reactivateAccount).not.toHaveBeenCalled();
  });

  it('shows a reactivation failure and stays on the screen', async () => {
    storeSession(deactivatedUser);
    jest.mocked(settingsAPI.reactivateAccount).mockRejectedValue(new Error('Network Error'));
    await renderApp();

    await fireEvent.press(await screen.findByLabelText('Reactivate Account'));

    expect(await screen.findByText('Network Error')).toBeTruthy();
    expect(screen.getByLabelText('Reactivate Account')).toBeEnabled();
  });

  it('asks for the password when the account was deactivated on another device', async () => {
    storeSession(activeUser);
    jest.mocked(authAPI.login).mockResolvedValue({ success: true, token: 'new-token', user: deactivatedUser });
    jest.mocked(settingsAPI.reactivateAccount).mockResolvedValue({
      success: true,
      message: 'ok',
      accountStatus: 'active',
    });
    await renderApp();
    await screen.findByText('Signed-in app');

    // Any request now fails with 401 ACCOUNT_DEACTIVATED.
    await act(async () => notifySessionEnded('deactivated'));

    expect(await screen.findByText('Welcome back')).toBeTruthy();
    expect(screen.getByText('lucia@example.com')).toBeTruthy();
    expect(screen.getByLabelText('Reactivate Account')).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('Password'), 'Secret123');
    await fireEvent.press(screen.getByLabelText('Reactivate Account'));

    expect(await screen.findByText('Signed-in app')).toBeTruthy();
    expect(authAPI.login).toHaveBeenCalledWith('lucia@example.com', 'Secret123');
    expect(settingsAPI.reactivateAccount).toHaveBeenCalledTimes(1);
  });

  it('skips reactivating when it already happened elsewhere', async () => {
    storeSession(activeUser);
    jest.mocked(authAPI.login).mockResolvedValue({ success: true, token: 'new-token', user: activeUser });
    await renderApp();
    await screen.findByText('Signed-in app');
    await act(async () => notifySessionEnded('deactivated'));

    await fireEvent.changeText(await screen.findByLabelText('Password'), 'Secret123');
    await fireEvent.press(screen.getByLabelText('Reactivate Account'));

    expect(await screen.findByText('Signed-in app')).toBeTruthy();
    expect(settingsAPI.reactivateAccount).not.toHaveBeenCalled();
  });

  it('goes to the login screen for an expired session', async () => {
    storeSession(activeUser);
    await renderApp();
    await screen.findByText('Signed-in app');

    await act(async () => notifySessionEnded('invalid'));

    expect(await screen.findByText('Login')).toBeTruthy();
    expect(mockMemory.has(TOKEN_KEY)).toBe(false);
  });

  it('after deactivating here, shows the login notice even if requests fail as deactivated meanwhile', async () => {
    storeSession(activeUser);
    let finishLogout!: () => void;
    jest.mocked(authAPI.logout).mockReturnValueOnce(
      new Promise((resolve) => {
        finishLogout = () => resolve({ success: true, message: 'Logged out' });
      }),
    );
    await renderApp();
    await screen.findByText('Signed-in app');

    // While this device is still signing out, an in-flight request fails with 401 ACCOUNT_DEACTIVATED.
    let signingOut!: Promise<void>;
    await act(async () => {
      signingOut = endSessionAfterDeactivation();
      notifySessionEnded('deactivated');
    });
    await act(async () => {
      finishLogout();
      await signingOut;
    });

    expect(await screen.findByText(`Login: ${ACCOUNT_DEACTIVATED_MESSAGE}`)).toBeTruthy();
    expect(screen.queryByText('Welcome back')).toBeNull();
    expect(mockMemory.has(TOKEN_KEY)).toBe(false);
  });
});

