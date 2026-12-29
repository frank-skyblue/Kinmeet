import * as ImagePicker from 'expo-image-picker';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { feedbackAPI, supportAPI } from '../../../services/api';
import { ContactSupportScreen } from '../ContactSupportScreen';
import { FeedbackScreen } from '../FeedbackScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible' },
}));

jest.mock('../../../services/api', () => ({
  supportAPI: { submitSupportRequest: jest.fn() },
  feedbackAPI: { submitFeedback: jest.fn() },
}));

const navigation = { goBack: jest.fn(), navigate: jest.fn() };
const props = (name: string) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ({ navigation: navigation as any, route: { key: name, name } as any });

const axiosError = (message: string) =>
  Object.assign(new Error(message), { isAxiosError: true, response: { data: { message } } });

const asset = (n: number, overrides: Partial<ImagePicker.ImagePickerAsset> = {}): ImagePicker.ImagePickerAsset => ({
  uri: `file:///shot-${n}.jpg`,
  width: 100,
  height: 200,
  fileName: `shot-${n}.jpg`,
  mimeType: 'image/jpeg',
  fileSize: 1000,
  ...overrides,
});

const pickReturns = (assets: ImagePicker.ImagePickerAsset[]) => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets });
};

/** Picks an option in a SelectField: open it, then tap the option in the sheet. */
const choose = async (field: string, option: string) => {
  await fireEvent.press(screen.getByLabelText(field));
  await fireEvent.press(screen.getByText(option));
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('ContactSupportScreen', () => {
  it('requires an issue type and a message', async () => {
    await render(<ContactSupportScreen {...props('ContactSupport')} />);

    await fireEvent.press(screen.getByLabelText('Submit Support Request'));

    expect(screen.getByText('Issue type is required')).toBeTruthy();
    expect(screen.getByText('Message is required')).toBeTruthy();
    expect(supportAPI.submitSupportRequest).not.toHaveBeenCalled();
  });

  it('submits the request with screenshots and the follow-up choice', async () => {
    jest.mocked(supportAPI.submitSupportRequest).mockResolvedValue({ success: true, message: 'ok' });
    await render(<ContactSupportScreen {...props('ContactSupport')} />);

    await choose('Issue type', 'Technical problem');
    await fireEvent.changeText(screen.getByLabelText('Subject'), '  App crashes  ');
    await fireEvent.changeText(screen.getByLabelText('Message'), '  It closes when I open chat.  ');
    pickReturns([asset(1), asset(2)]);
    await fireEvent.press(screen.getByLabelText('Add screenshots'));
    expect(await screen.findByText('2/3 selected')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Allow KinMeet to contact me about this support request.'));
    await fireEvent.press(screen.getByLabelText('Submit Support Request'));

    expect(await screen.findByText('Request submitted successfully.')).toBeTruthy();
    expect(supportAPI.submitSupportRequest).toHaveBeenCalledWith({
      issueType: 'Technical problem',
      subject: 'App crashes',
      message: 'It closes when I open chat.',
      followUp: true,
      screenshots: [
        { uri: 'file:///shot-1.jpg', name: 'shot-1.jpg', type: 'image/jpeg', size: 1000 },
        { uri: 'file:///shot-2.jpg', name: 'shot-2.jpg', type: 'image/jpeg', size: 1000 },
      ],
    });
    // The picker only offers as many as are still allowed, in a format the server accepts.
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(
      expect.objectContaining({ selectionLimit: 3, preferredAssetRepresentationMode: 'compatible' }),
    );
  });

  it('leaves out an empty subject', async () => {
    jest.mocked(supportAPI.submitSupportRequest).mockResolvedValue({ success: true, message: 'ok' });
    await render(<ContactSupportScreen {...props('ContactSupport')} />);

    await choose('Issue type', 'Other');
    await fireEvent.changeText(screen.getByLabelText('Subject'), '   ');
    await fireEvent.changeText(screen.getByLabelText('Message'), 'Help');
    await fireEvent.press(screen.getByLabelText('Submit Support Request'));

    await waitFor(() => expect(supportAPI.submitSupportRequest).toHaveBeenCalled());
    expect(jest.mocked(supportAPI.submitSupportRequest).mock.calls[0][0]).toMatchObject({
      subject: undefined,
      followUp: false,
      screenshots: [],
    });
  });

  it('shows the server error and keeps the form', async () => {
    jest.mocked(supportAPI.submitSupportRequest).mockRejectedValue(axiosError('Image must be under 5 MB'));
    await render(<ContactSupportScreen {...props('ContactSupport')} />);

    await choose('Issue type', 'Account issue');
    await fireEvent.changeText(screen.getByLabelText('Message'), 'Help');
    await fireEvent.press(screen.getByLabelText('Submit Support Request'));

    expect(await screen.findByText('Image must be under 5 MB')).toBeTruthy();
    expect(screen.getByLabelText('Message')).toBeTruthy();
  });
});

describe('FeedbackScreen', () => {
  it('requires a category and a message', async () => {
    await render(<FeedbackScreen {...props('Feedback')} />);

    await fireEvent.press(screen.getByLabelText('Submit Feedback'));

    expect(screen.getByText('Feedback category is required')).toBeTruthy();
    expect(screen.getByText('Message is required')).toBeTruthy();
    expect(feedbackAPI.submitFeedback).not.toHaveBeenCalled();
  });

  it('submits feedback with a screenshot', async () => {
    jest.mocked(feedbackAPI.submitFeedback).mockResolvedValue({ success: true, message: 'ok' });
    await render(<FeedbackScreen {...props('Feedback')} />);

    await choose('Feedback category', 'Feature Suggestion');
    await fireEvent.changeText(screen.getByLabelText('Message'), 'Dark mode please');
    pickReturns([asset(1, { mimeType: 'image/png', fileName: null })]);
    await fireEvent.press(screen.getByLabelText('Add screenshots'));
    expect(await screen.findByText('1/3 selected')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Submit Feedback'));

    expect(await screen.findByText('Feedback submitted successfully.')).toBeTruthy();
    const payload = jest.mocked(feedbackAPI.submitFeedback).mock.calls[0][0];
    expect(payload).toMatchObject({ category: 'Feature Suggestion', message: 'Dark mode please', followUp: false });
    expect(payload.screenshots).toHaveLength(1);
    expect(payload.screenshots[0]).toMatchObject({ type: 'image/png', uri: 'file:///shot-1.jpg' });
    expect(payload.screenshots[0].name).toMatch(/\.png$/);
  });
});

describe('ScreenshotPicker (through the feedback form)', () => {
  it('stops at 3 screenshots and lets one be removed', async () => {
    await render(<FeedbackScreen {...props('Feedback')} />);

    pickReturns([asset(1), asset(2)]);
    await fireEvent.press(screen.getByLabelText('Add screenshots'));
    await screen.findByText('2/3 selected');

    pickReturns([asset(3)]);
    await fireEvent.press(screen.getByLabelText('Add more screenshots'));
    await screen.findByText('3/3 selected');
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenLastCalledWith(
      expect.objectContaining({ selectionLimit: 1, allowsMultipleSelection: false }),
    );
    expect(screen.getByLabelText('Maximum of 3 screenshots')).toBeDisabled();

    await fireEvent.press(screen.getByLabelText('Remove screenshot 2'));
    expect(screen.getByText('2/3 selected')).toBeTruthy();
  });

  it('rejects too many at once, oversized files and unsupported types', async () => {
    await render(<FeedbackScreen {...props('Feedback')} />);

    pickReturns([asset(1), asset(2), asset(3), asset(4)]);
    await fireEvent.press(screen.getByLabelText('Add screenshots'));
    expect(await screen.findByText('Up to 3 screenshots are allowed')).toBeTruthy();

    pickReturns([asset(1, { fileSize: 6 * 1024 * 1024 })]);
    await fireEvent.press(screen.getByLabelText('Add screenshots'));
    expect(await screen.findByText('Image must be under 5 MB')).toBeTruthy();

    pickReturns([asset(1, { mimeType: 'image/heic' })]);
    await fireEvent.press(screen.getByLabelText('Add screenshots'));
    expect(await screen.findByText('Only JPEG, PNG, WebP, and GIF images are allowed')).toBeTruthy();

    expect(screen.queryByText(/selected$/)).toBeNull();
  });

  it('does nothing when the picker is cancelled', async () => {
    await render(<FeedbackScreen {...props('Feedback')} />);

    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({ canceled: true, assets: null });
    await fireEvent.press(screen.getByLabelText('Add screenshots'));

    await waitFor(() => expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled());
    expect(screen.queryByText(/selected$/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
