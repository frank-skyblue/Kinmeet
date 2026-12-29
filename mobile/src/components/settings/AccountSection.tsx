import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../common/Button';

type AccountSectionProps = {
  title: string;
  /** What's shown when not editing, e.g. the current email. */
  summary: string;
  /** Text of the button that opens the form ("Edit" / "Change"). */
  actionLabel: string;
  /** Accessibility label of that button, e.g. "Edit email address". */
  actionAccessibilityLabel: string;
  isEditing: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  isSaving: boolean;
  canSave?: boolean;
  success: string | null;
  error: string | null;
  /** The form fields, shown while editing. */
  children: ReactNode;
};

/** One row of the Account page: a value with an Edit button that opens an inline form. */
export const AccountSection = ({
  title,
  summary,
  actionLabel,
  actionAccessibilityLabel,
  isEditing,
  onEdit,
  onCancel,
  onSave,
  isSaving,
  canSave = true,
  success,
  error,
  children,
}: AccountSectionProps) => (
  <View className="py-5">
    <View className="flex-row items-start justify-between gap-4">
      <View className="min-w-0 flex-1">
        <Text accessibilityRole="header" className="mb-1 text-sm font-semibold text-kin-navy">
          {title}
        </Text>
        {!isEditing ? (
          <Text numberOfLines={1} className="text-sm text-kin-navy">
            {summary}
          </Text>
        ) : null}
        {success && !isEditing ? (
          <Text accessibilityLiveRegion="polite" className="mt-1 text-sm text-green-700">
            {success}
          </Text>
        ) : null}
      </View>
      {!isEditing ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionAccessibilityLabel}
          hitSlop={8}
          onPress={onEdit}
          className="active:opacity-60"
        >
          <Text className="text-sm font-semibold text-kin-teal">{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>

    {isEditing ? (
      <View className="mt-4">
        {children}
        {error ? (
          <Text accessibilityRole="alert" className="mb-3 text-sm text-kin-coral-700">
            {error}
          </Text>
        ) : null}
        <View className="flex-row gap-3">
          <Button label="Cancel" variant="secondary" onPress={onCancel} disabled={isSaving} className="flex-1" />
          <Button
            label="Save"
            loadingLabel="Saving…"
            onPress={onSave}
            isLoading={isSaving}
            disabled={!canSave}
            className="flex-1"
          />
        </View>
      </View>
    ) : null}
  </View>
);
