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
  FEEDBACK_CATEGORIES,
  FEEDBACK_MESSAGE_MAX_LENGTH,
  type FeedbackCategory,
} from '../../constants/feedbackOptions';
import type { SettingsStackParamList } from '../../navigation/types';
import { feedbackAPI } from '../../services/api';
import type { LocalImage } from '../../types';
import { getErrorMessage } from '../../utils/error';

type FeedbackScreenProps = NativeStackScreenProps<SettingsStackParamList, 'Feedback'>;

const CATEGORY_OPTIONS = FEEDBACK_CATEGORIES.map((option) => ({ value: option, label: option }));

/** Port of the web GiveFeedback page. */
export const FeedbackScreen = ({ navigation }: FeedbackScreenProps) => {
  const [category, setCategory] = useState<FeedbackCategory | ''>('');
  const [message, setMessage] = useState('');
  const [screenshots, setScreenshots] = useState<LocalImage[]>([]);
  const [followUp, setFollowUp] = useState(false);
  const [categoryError, setCategoryError] = useState('');
  const [messageError, setMessageError] = useState('');
  const [screenshotError, setScreenshotError] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  // A second tap can land before `loading` re-renders the button as disabled.
  const isSubmittingRef = useRef(false);

  const handleCategoryChange = (value: string) => {
    setCategory(value as FeedbackCategory);
    if (value) setCategoryError('');
  };

  const handleMessageChange = (value: string) => {
    setMessage(value);
    if (value.trim()) setMessageError('');
  };

  const handleSubmit = async () => {
    if (isSubmittingRef.current) return;
    setFormError('');

    const trimmedMessage = message.trim();
    if (!category) setCategoryError('Feedback category is required');
    if (!trimmedMessage) setMessageError('Message is required');
    if (!category || !trimmedMessage) return;

    isSubmittingRef.current = true;
    setLoading(true);
    try {
      await feedbackAPI.submitFeedback({ category, message: trimmedMessage, followUp, screenshots });
      setSuccess(true);
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, 'Unable to submit feedback'));
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <SettingsLayout
      title="Give Feedback"
      description="Share feedback about your KinMeet experience."
      backLabel="Support"
      onBack={() => navigation.goBack()}
    >
      {success ? (
        <View accessibilityLiveRegion="polite" className="rounded-2xl border border-green-200 bg-green-50 px-5 py-4">
          <Text className="font-semibold text-green-800">Feedback submitted successfully.</Text>
          <Text className="mt-1 text-sm text-green-800">Thanks for helping us improve KinMeet.</Text>
        </View>
      ) : (
        <>
          <SelectField
            label="Feedback category"
            required
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={handleCategoryChange}
            placeholder="Select a category"
            disabled={loading}
            className={categoryError ? 'mb-1' : 'mb-4'}
          />
          {categoryError ? (
            <Text accessibilityRole="alert" className="mb-4 text-sm text-kin-coral-700">
              {categoryError}
            </Text>
          ) : null}

          <TextAreaField
            label="Message"
            required
            value={message}
            onChangeText={handleMessageChange}
            maxLength={FEEDBACK_MESSAGE_MAX_LENGTH}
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
            label="Allow KinMeet to follow up about this feedback"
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
            label="Submit Feedback"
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
