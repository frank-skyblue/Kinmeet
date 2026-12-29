import { Pressable, Text, View } from 'react-native';

type CheckboxRowProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
};

/** A single checkbox with its label, both tappable. */
export const CheckboxRow = ({ label, checked, onChange, disabled = false }: CheckboxRowProps) => (
  <Pressable
    accessibilityRole="checkbox"
    accessibilityLabel={label}
    accessibilityState={{ checked, disabled }}
    disabled={disabled}
    onPress={() => onChange(!checked)}
    className={`flex-row items-center gap-3 py-2 active:opacity-70 ${disabled ? 'opacity-50' : ''}`}
  >
    <View
      className={`h-6 w-6 items-center justify-center rounded border ${
        checked ? 'border-kin-coral bg-kin-coral' : 'border-kin-stone-500 bg-white'
      }`}
    >
      {checked ? <Text className="text-xs font-bold text-white">✓</Text> : null}
    </View>
    <Text className="flex-1 text-sm text-kin-navy">{label}</Text>
  </Pressable>
);
