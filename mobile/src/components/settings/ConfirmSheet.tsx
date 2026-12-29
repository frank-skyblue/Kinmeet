import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../common/Button';

type ConfirmSheetProps = {
  isOpen: boolean;
  title: string;
  /** Cancel, swipe-down or the Android back button. */
  onClose: () => void;
  confirmLabel: string;
  confirmLoadingLabel: string;
  onConfirm: () => void;
  isBusy: boolean;
  canConfirm: boolean;
  confirmVariant?: 'primary' | 'danger';
  error: string;
  children: ReactNode;
};

/** A sheet that asks before an account-level action, with Cancel and a confirm button. */
export const ConfirmSheet = ({
  isOpen,
  title,
  onClose,
  confirmLabel,
  confirmLoadingLabel,
  onConfirm,
  isBusy,
  canConfirm,
  confirmVariant = 'primary',
  error,
  children,
}: ConfirmSheetProps) => {
  const insets = useSafeAreaInsets();
  const handleClose = () => {
    if (!isBusy) onClose();
  };

  return (
    <Modal visible={isOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <KeyboardAvoidingView className="flex-1 bg-white" behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="px-6 pt-6"
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        >
          <Text accessibilityRole="header" className="mb-3 text-xl font-bold text-kin-navy">
            {title}
          </Text>
          {children}
          {error ? (
            <Text
              accessibilityRole="alert"
              className="mb-4 rounded-2xl border border-kin-coral-200 bg-kin-coral-50 px-4 py-2 text-kin-coral-700"
            >
              {error}
            </Text>
          ) : null}
          <View className="flex-row gap-3">
            <Button label="Cancel" variant="secondary" onPress={handleClose} disabled={isBusy} className="flex-1" />
            <Button
              label={confirmLabel}
              loadingLabel={confirmLoadingLabel}
              variant={confirmVariant}
              onPress={onConfirm}
              isLoading={isBusy}
              disabled={!canConfirm}
              className="flex-1"
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};
