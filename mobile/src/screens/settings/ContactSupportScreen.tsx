import { useRef, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text, View } from 'react-native';
import { Button } from '../../components/common/Button';
import { CheckboxRow } from '../../components/common/CheckboxRow';
import { SelectField } from '../../components/common/SelectField';
import { TextAreaField } from '../../components/common/TextAreaField';
import { ScreenshotPicker } from '../../components/settings/ScreenshotPicker';
import { SettingsLayout } from '../../components/settings/SettingsLayout';
import {
  SUPPORT_ISSUE_TYPES,
  SUPPORT_MESSAGE_MAX_LENGTH,
  SUPPORT_SUBJECT_MAX_LENGTH,
  type SupportIssueType,
} from '../../constants/supportOptions';
import type { SettingsStackParamList } from '../../navigation/types';
import { supportAPI } from '../../services/api';
import type { LocalImage } from '../../types';
import { getErrorMessage } from '../../utils/error';

type ContactSupportScreenProps = NativeStackScreenProps<SettingsStackParamList, 'ContactSupport'>;

const ISSUE_TYPE_OPTIONS = SUPPORT_ISSUE_TYPES.map((option) => ({ value: option, label: option }));

/** Port of the web ContactSupport page. */
export const ContactSupportScreen = ({ navigation }: ContactSupportScreenProps) => {
  const [issueType, setIssueType] = useState<SupportIssueType | ''>('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [screenshots, setScreenshots] = useState<LocalImage[]>([]);
  const [followUp, setFollowUp] = useState(false);
  const [issueTypeError, setIssueTypeError] = useState('');
  const [messageError, setMessageError] = useState('');
  const [screenshotError, setScreenshotError] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  // A second tap can land before `loading` re-renders the button as disabled.
  const isSubmittingRef = useRef(false);

  const handleIssueTypeChange = (value: string) => {
    setIssueType(value as SupportIssueType);
    if (value) setIssueTypeError('');
  };

  const handleMessageChange = (value: string) => {
    setMessage(value);
    if (value.trim()) setMessageError('');
  };

  const handleSubmit = async () => {
    if (isSubmittingRef.current) return;
    setFormError('');

    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();
    if (!issueType) setIssueTypeError('Issue type is required');
    if (!trimmedMessage) setMessageError('Message is required');
    if (!issueType || !trimmedMessage) return;

    isSubmittingRef.current = true;
    setLoading(true);
    try {
      await supportAPI.submitSupportRequest({
        issueType,
        subject: trimmedSubject || undefined,
        message: trimmedMessage,
        followUp,
        screenshots,
      });
      setSuccess(true);
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, 'Unable to submit support request'));
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <SettingsLayout
      title="Contact Support"
      description="Need help with something? Send us a message and we’ll get back to you as soon as possible."
      backLabel="Support"
      onBack={() => navigation.goBack()}
    >
      {success ? (
        <View accessibilityLiveRegion="polite" className="rounded-2xl border border-green-200 bg-green-50 px-5 py-4">
          <Text className="font-semibold text-green-800">Request submitted successfully.</Text>
          <Text className="mt-1 text-sm text-green-800">
            Thanks for reaching out. We’ve received your request and will get back to you soon.
          </Text>
        </View>
      ) : (
        <>
          <SelectField
            label="Issue type"
            required
            options={ISSUE_TYPE_OPTIONS}
            value={issueType}
            onChange={handleIssueTypeChange}
            placeholder="Select an issue type"
            disabled={loading}
            className={issueTypeError ? 'mb-1' : 'mb-4'}
          />
          {issueTypeError ? (
            <Text accessibilityRole="alert" className="mb-4 text-sm text-kin-coral-700">
              {issueTypeError}
            </Text>
          ) : null}

          <TextAreaField
            label="Subject"
            optional
            multiline={false}
            value={subject}
            onChangeText={setSubject}
            maxLength={SUPPORT_SUBJECT_MAX_LENGTH}
            editable={!loading}
          />

          <TextAreaField
            label="Message"
            required
            value={message}
            onChangeText={handleMessageChange}
            maxLength={SUPPORT_MESSAGE_MAX_LENGTH}
            error={messageError}
            editable={!loading}
          />

          <ScreenshotPicker
            files={screenshots}
            onChange={setScreenshots}
            error={screenshotError}
            onError={setScreenshotError}
            disabled={loading}
          />

          <CheckboxRow
            label="Allow KinMeet to contact me about this support request."
            checked={followUp}
            onChange={setFollowUp}
            disabled={loading}
          />

          {formError ? (
            <Text accessibilityRole="alert" className="mt-3 text-sm text-kin-coral-700">
              {formError}
            </Text>
          ) : null}

          <Button
            label="Submit Support Request"
            loadingLabel="Submitting..."
            onPress={() => void handleSubmit()}
            isLoading={loading}
            className="mt-5"
          />
        </>
      )}
    </SettingsLayout>
  );
};
