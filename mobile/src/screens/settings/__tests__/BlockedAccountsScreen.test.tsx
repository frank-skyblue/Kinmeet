import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { blockAPI } from '../../../services/api';
import type { BlockedAccount } from '../../../types';
import { BlockedAccountsScreen } from '../BlockedAccountsScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('../../../services/api', () => ({
  blockAPI: { getBlockedUsers: jest.fn(), unblockUser: jest.fn() },
}));

const navigation = { goBack: jest.fn(), navigate: jest.fn() };
const renderScreen = () =>
  render(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <BlockedAccountsScreen navigation={navigation as any} route={{ key: 'b', name: 'BlockedAccounts' } as any} />,
  );

const axiosError = (message: string) =>
  Object.assign(new Error(message), { isAxiosError: true, response: { data: { message } } });

const rows: BlockedAccount[] = [
  {
    _id: 'b1',
    blocked: { _id: 'u2', firstName: 'Marie', currentProvince: 'Quebec', currentCountry: 'Canada' },
    createdAt: '2026-03-04T12:00:00.000Z',
  },
  { _id: 'b2', blocked: { _id: 'u3', firstName: 'Luc' }, createdAt: '2026-04-01T12:00:00.000Z' },
  // The blocked account was deleted since.
  { _id: 'b3', blocked: null, createdAt: '2026-04-02T12:00:00.000Z' },
];

beforeEach(() => {
  jest.clearAllMocks();
});

describe('BlockedAccountsScreen', () => {
  it('lists blocked people, skipping deleted accounts', async () => {
    jest.mocked(blockAPI.getBlockedUsers).mockResolvedValue({ success: true, blockedUsers: rows });
    await renderScreen();

    expect(await screen.findByText('Marie')).toBeTruthy();
    expect(screen.getByText('Quebec, Canada')).toBeTruthy();
    expect(screen.getByText('Luc')).toBeTruthy();
    expect(screen.getByText('2 accounts')).toBeTruthy();
    expect(screen.getAllByText(/^Blocked on /)).toHaveLength(2);
  });

  it('unblocks someone and removes them from the list', async () => {
    jest.mocked(blockAPI.getBlockedUsers).mockResolvedValue({ success: true, blockedUsers: rows });
    jest.mocked(blockAPI.unblockUser).mockResolvedValue({ success: true, message: 'ok' });
    await renderScreen();

    await fireEvent.press(await screen.findByLabelText('Unblock Marie'));

    expect(await screen.findByText('Marie has been unblocked.')).toBeTruthy();
    expect(blockAPI.unblockUser).toHaveBeenCalledWith('u2');
    expect(screen.queryByLabelText('Unblock Marie')).toBeNull();
    expect(screen.getByText('1 account')).toBeTruthy();
  });

  it('keeps the person listed when unblocking fails', async () => {
    jest.mocked(blockAPI.getBlockedUsers).mockResolvedValue({ success: true, blockedUsers: rows });
    jest.mocked(blockAPI.unblockUser).mockRejectedValue(axiosError('Unable to unblock Marie'));
    await renderScreen();

    await fireEvent.press(await screen.findByLabelText('Unblock Marie'));

    expect(await screen.findByText('Unable to unblock Marie')).toBeTruthy();
    expect(screen.getByLabelText('Unblock Marie')).toBeTruthy();
  });

  it('shows the empty state', async () => {
    jest.mocked(blockAPI.getBlockedUsers).mockResolvedValue({ success: true, blockedUsers: [rows[2]] });
    await renderScreen();

    expect(await screen.findByText('You haven’t blocked anyone.')).toBeTruthy();
  });

  it('shows a load error with a retry', async () => {
    jest
      .mocked(blockAPI.getBlockedUsers)
      .mockRejectedValueOnce(axiosError('Unable to load blocked accounts'))
      .mockResolvedValueOnce({ success: true, blockedUsers: rows });
    await renderScreen();

    expect(await screen.findByText('Unable to load blocked accounts')).toBeTruthy();
    expect(screen.queryByText('You haven’t blocked anyone.')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Try again'));
    expect(await screen.findByText('Marie')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Unable to load blocked accounts')).toBeNull());
  });

  it('goes back to Privacy', async () => {
    jest.mocked(blockAPI.getBlockedUsers).mockResolvedValue({ success: true, blockedUsers: [] });
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Back to Privacy'));
    expect(navigation.goBack).toHaveBeenCalled();
  });
});
