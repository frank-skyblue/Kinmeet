import { fireEvent, render, screen } from '@testing-library/react-native';
import { CommunitySafetyScreen, COMMUNITY_GUIDELINES } from '../CommunitySafetyScreen';
import { PrivacyScreen } from '../PrivacyScreen';
import { SettingsScreen } from '../SettingsScreen';
import { SupportScreen } from '../SupportScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const parent = { goBack: jest.fn() };
const navigation = { goBack: jest.fn(), navigate: jest.fn(), getParent: () => parent };
const props = (name: string) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ({ navigation: navigation as any, route: { key: name, name } as any });

beforeEach(() => {
  jest.clearAllMocks();
});

describe('settings navigation', () => {
  it('opens each section from the settings home', async () => {
    await render(<SettingsScreen {...props('SettingsHome')} />);

    await fireEvent.press(screen.getByLabelText('Account: Manage, deactivate, or delete your account'));
    await fireEvent.press(screen.getByLabelText('Community & Safety: Community guidelines and safety information'));
    await fireEvent.press(screen.getByLabelText('Support: Get help and share feedback'));
    await fireEvent.press(screen.getByLabelText('Privacy: Manage your privacy setting'));

    expect(navigation.navigate.mock.calls.map(([screenName]) => screenName)).toEqual([
      'Account',
      'CommunitySafety',
      'Support',
      'Privacy',
    ]);
  });

  it('leaves settings for the profile', async () => {
    await render(<SettingsScreen {...props('SettingsHome')} />);
    await fireEvent.press(screen.getByLabelText('Back to Profile'));
    expect(parent.goBack).toHaveBeenCalled();
  });

  it('opens contact support and feedback from Support', async () => {
    await render(<SupportScreen {...props('Support')} />);

    await fireEvent.press(screen.getByLabelText('Contact Support: Get help with your account or a technical issue'));
    await fireEvent.press(screen.getByLabelText('Give Feedback: Share feedback about your KinMeet experience'));

    expect(navigation.navigate.mock.calls.map(([screenName]) => screenName)).toEqual(['ContactSupport', 'Feedback']);
  });

  it('opens blocked accounts from Privacy', async () => {
    await render(<PrivacyScreen {...props('Privacy')} />);
    await fireEvent.press(screen.getByLabelText('Blocked Accounts: View and unblock the people you’ve blocked'));
    expect(navigation.navigate).toHaveBeenCalledWith('BlockedAccounts');
  });

  it('shows every community guideline', async () => {
    await render(<CommunitySafetyScreen {...props('CommunitySafety')} />);
    for (const guideline of COMMUNITY_GUIDELINES) {
      expect(screen.getByText(guideline)).toBeTruthy();
    }
    await fireEvent.press(screen.getByLabelText('Back to Settings & Privacy'));
    expect(navigation.goBack).toHaveBeenCalled();
  });
});
