import * as ImagePicker from 'expo-image-picker';
import { Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@react-native-vector-icons/ionicons';
import { COLORS } from '../../constants/colors';
import { ALLOWED_IMAGE_TYPES, MAX_PHOTO_SIZE } from '../../constants/validation';
import type { LocalImage } from '../../types';
import { getErrorMessage } from '../../utils/error';

export const MAX_SCREENSHOTS = 3;

type ScreenshotPickerProps = {
  files: LocalImage[];
  onChange: (files: LocalImage[]) => void;
  error: string;
  onError: (message: string) => void;
  disabled?: boolean;
};

/** Same checks as the web ScreenshotDropzone and the server's upload middleware. */
const validateScreenshot = (file: LocalImage): string | null => {
  if (file.size !== undefined && file.size > MAX_PHOTO_SIZE) return 'Image must be under 5 MB';
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return 'Only JPEG, PNG, WebP, and GIF images are allowed';
  return null;
};

const toLocalImage = (asset: ImagePicker.ImagePickerAsset, index: number): LocalImage => {
  const type = asset.mimeType ?? 'image/jpeg';
  return {
    uri: asset.uri,
    type,
    name: asset.fileName ?? `screenshot-${Date.now()}-${index}.${type.split('/')[1] ?? 'jpg'}`,
    size: asset.fileSize,
  };
};

/** Port of the web ScreenshotDropzone: pick up to 3 images from the library, with previews. */
export const ScreenshotPicker = ({ files, onChange, error, onError, disabled = false }: ScreenshotPickerProps) => {
  const isAtLimit = files.length >= MAX_SCREENSHOTS;
  const isPickerDisabled = isAtLimit || disabled;

  const handleAdd = async () => {
    if (isPickerDisabled) return;
    const remaining = MAX_SCREENSHOTS - files.length;
    let result: ImagePicker.ImagePickerResult;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: remaining > 1,
        selectionLimit: remaining,
        quality: 0.8,
        // iOS: hand over HEIC screenshots and photos as JPEG, which the server accepts.
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
    } catch (err: unknown) {
      onError(getErrorMessage(err, 'Unable to open your photos. Please try again.'));
      return;
    }
    if (result.canceled || result.assets.length === 0) return;

    if (files.length + result.assets.length > MAX_SCREENSHOTS) {
      onError('Up to 3 screenshots are allowed');
      return;
    }
    const picked = result.assets.map(toLocalImage);
    for (const file of picked) {
      const validationError = validateScreenshot(file);
      if (validationError) {
        onError(validationError);
        return;
      }
    }
    onError('');
    onChange([...files, ...picked]);
  };

  const handleRemove = (indexToRemove: number) => {
    onError('');
    onChange(files.filter((_file, index) => index !== indexToRemove));
  };

  const addLabel = isAtLimit
    ? 'Maximum of 3 screenshots'
    : files.length === 0
      ? 'Add screenshots'
      : 'Add more screenshots';

  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-medium text-kin-navy">
        Screenshots <Text className="font-normal text-kin-stone-500">(optional)</Text>
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={addLabel}
        accessibilityState={{ disabled: isPickerDisabled }}
        disabled={isPickerDisabled}
        onPress={() => void handleAdd()}
        className={`rounded-xl border border-dashed border-kin-stone-300 bg-kin-beige/50 px-4 py-3 active:opacity-70 ${
          isPickerDisabled ? 'opacity-50' : ''
        }`}
      >
        <View className="flex-row items-center gap-2">
          <Ionicons name="attach" size={18} color={COLORS.teal} />
          <Text className="text-sm font-semibold text-kin-teal">{addLabel}</Text>
        </View>
        <Text className="mt-1 text-xs text-kin-stone-500">JPG, PNG, WebP or GIF · Up to 3 files · 5 MB each</Text>
      </Pressable>

      {files.length > 0 ? (
        <View className="mt-3">
          <Text className="mb-2 text-xs text-kin-stone-500">
            {files.length}/{MAX_SCREENSHOTS} selected
          </Text>
          <View accessibilityLabel="Selected screenshots" className="flex-row flex-wrap gap-3">
            {files.map((file, index) => (
              <View key={`${file.uri}-${index}`} className="relative">
                <Image
                  source={{ uri: file.uri }}
                  accessibilityLabel={`Screenshot ${index + 1}`}
                  className="h-24 w-24 rounded-xl bg-kin-stone-300"
                  resizeMode="cover"
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove screenshot ${index + 1}`}
                  disabled={disabled}
                  hitSlop={6}
                  onPress={() => handleRemove(index)}
                  className="absolute -right-2 -top-2 h-7 w-7 items-center justify-center rounded-full border border-kin-stone-300 bg-white"
                >
                  <Ionicons name="close" size={16} color={COLORS.coral} />
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {error ? (
        <Text accessibilityRole="alert" className="mt-3 text-sm text-kin-coral-700">
          {error}
        </Text>
      ) : null}
    </View>
  );
};
