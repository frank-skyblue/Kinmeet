import * as ImagePicker from 'expo-image-picker';
import { ALLOWED_IMAGE_TYPES, MAX_PHOTO_SIZE } from '../constants/validation';
import type { LocalPhoto } from '../services/api';
import { getErrorMessage } from './error';

export type PickProfilePhotoResult = { photo: LocalPhoto } | { error: string } | null;

/**
 * Opens the photo library for a square profile photo and checks it against the server's limits.
 * Returns null when the user cancels.
 */
export const pickProfilePhoto = async (): Promise<PickProfilePhotoResult> => {
  try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      // iOS: hand over HEIC photos as JPEG, which the server accepts.
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (result.canceled) return null;

    const asset = result.assets[0];
    const type = asset.mimeType ?? 'image/jpeg';
    if (asset.fileSize !== undefined && asset.fileSize > MAX_PHOTO_SIZE) {
      return { error: 'Image must be under 5 MB' };
    }
    if (!ALLOWED_IMAGE_TYPES.includes(type)) {
      return { error: 'Only JPEG, PNG, WebP, and GIF images are allowed' };
    }
    return {
      photo: {
        uri: asset.uri,
        type,
        name: asset.fileName ?? `profile.${type.split('/')[1] ?? 'jpg'}`,
      },
    };
  } catch (err: unknown) {
    return { error: getErrorMessage(err, 'Unable to open your photos. Please try again.') };
  }
};
