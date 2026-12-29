import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { FieldLabel } from './FieldLabel';
import { PLACEHOLDER_COLOR, fieldBoxClass } from './FormField';

type TextAreaFieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  maxLength: number;
  required?: boolean;
  /** Shown as "(optional)" after the label. */
  optional?: boolean;
  multiline?: boolean;
  error?: string;
  editable?: boolean;
};

/** Text input with a "used / max" counter under it, and an optional error. */
export const TextAreaField = ({
  label,
  value,
  onChangeText,
  maxLength,
  required = false,
  optional = false,
  multiline = true,
  error,
  editable = true,
}: TextAreaFieldProps) => {
  const [isFocused, setIsFocused] = useState(false);
  const atLimit = value.length >= maxLength;

  return (
    <View className="mb-4">
      {optional ? (
        <Text className="mb-2 text-sm font-medium text-kin-navy">
          {label} <Text className="font-normal text-kin-stone-500">(optional)</Text>
        </Text>
      ) : (
        <FieldLabel label={label} required={required} />
      )}
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        maxLength={maxLength}
        multiline={multiline}
        editable={editable}
        textAlignVertical={multiline ? 'top' : 'center'}
        placeholderTextColor={PLACEHOLDER_COLOR}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        className={`${fieldBoxClass(isFocused)} text-[16px] text-kin-navy ${multiline ? 'h-36 py-3' : 'h-12'}`}
      />
      <Text className={`mt-1 self-end text-xs ${atLimit ? 'text-kin-coral-700' : 'text-kin-stone-500'}`}>
        {value.length} / {maxLength}
      </Text>
      {error ? (
        <Text accessibilityRole="alert" className="text-sm text-kin-coral-700">
          {error}
        </Text>
      ) : null}
    </View>
  );
};
