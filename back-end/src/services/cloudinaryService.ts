import { randomUUID } from 'node:crypto';
import { v2 as cloudinary, type UploadApiOptions, type UploadApiResponse } from 'cloudinary';
import type { AvatarCrop } from '../middleware/schemas';
import {
    CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET,
    NODE_ENV,
} from '../config/env';
import { CHAT_MEDIA_LIMITS, type ChatMediaKind } from '../config/chatMedia';

cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
});

const getFolder = (subfolder: string) =>
    NODE_ENV === 'production'
        ? `kinmeet/${subfolder}`
        : `kinmeet-dev/${subfolder}`;

const getPublicId = (url: string, folder: string): string | null => {
    try {
        const folderPattern = folder.replace(/\//g, '\\/');
        const match = url.match(new RegExp(`\\/${folderPattern}\\/([^/.]+)`));
        return match ? `${folder}/${match[1]}` : null;
    } catch {
        return null;
    }
};

export interface UploadOptions {
    subfolder: string;
    publicId: string;
    transformation?: Record<string, unknown>[];
}

export interface UploadedImage {
    url: string;
    publicId: string;
}

const uploadBuffer = (fileBuffer: Buffer, options: UploadApiOptions) =>
    new Promise<UploadApiResponse>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
            if (error || !result) return reject(error);
            resolve(result);
        });
        stream.end(fileBuffer);
    });

export const uploadImageAsset = async (
    fileBuffer: Buffer,
    { subfolder, publicId, transformation }: UploadOptions,
): Promise<UploadedImage> => {
    const result = await uploadBuffer(fileBuffer, {
        folder: getFolder(subfolder),
        public_id: publicId,
        transformation,
    });

    return {
        url: result.secure_url,
        publicId: result.public_id,
    };
};

export const destroyImageByPublicId = async (publicId: string): Promise<void> => {
    await cloudinary.uploader.destroy(publicId);
};

export const destroyImage = async (url: string, subfolder: string): Promise<void> => {
    const folder = getFolder(subfolder);
    const publicId = getPublicId(url, folder);
    if (!publicId) return;

    try {
        await destroyImageByPublicId(publicId);
    } catch {
        // non-critical — image may already be gone
    }
};

// Profile photos: both signed views are transformations, never the metadata-bearing original.
const avatarFolder = getFolder('avatars');
const fullPhoto = { quality: 90 };
const signedImage = { type: 'authenticated', secure: true, sign_url: true } as const;

export const uploadAvatarOriginal = async (userId: string, buffer: Buffer) => {
    const result = await uploadBuffer(buffer, {
        folder: avatarFolder,
        public_id: `framed-${userId}-${randomUUID()}`,
        type: 'authenticated',
        overwrite: false,
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
        // Use the full-size, EXIF-oriented delivery dimensions, not the raw sensor axes.
        eager: [fullPhoto],
    });
    const view: { width?: number; height?: number } | undefined = result.eager?.[0];
    return { publicId: result.public_id, width: view?.width, height: view?.height };
};

const fullPhotoUrl = (publicId: string) =>
    cloudinary.url(publicId, { ...signedImage, transformation: [fullPhoto] });

export const buildAvatarUrls = (publicId: string, { x, y, size }: AvatarCrop) => ({
    photo: cloudinary.url(publicId, {
        ...signedImage,
        transformation: [
            { crop: 'crop', gravity: 'north_west', x, y, width: size, height: size },
            { crop: 'limit', width: 500, height: 500, quality: 'auto:good', fetch_format: 'auto' },
        ],
    }),
    photoFull: fullPhotoUrl(publicId),
});

const framedAvatarId = (photo: string, userId: string): string | null => {
    const base = `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/image/authenticated/s--`;
    if (!photo.startsWith(base)) return null;
    const { pathname } = new URL(photo);
    const id = getPublicId(pathname, avatarFolder);
    const prefix = `${avatarFolder}/framed-${userId}-`;
    if (!id?.startsWith(prefix) || !pathname.endsWith(`/${id}`)) return null;
    return /^[0-9a-f-]{36}$/.test(id.slice(prefix.length)) ? id : null;
};

export const getFullPhotoUrl = (photo: string, userId: string) => {
    const id = framedAvatarId(photo, userId);
    return id ? fullPhotoUrl(id) : undefined;
};

export const destroyAvatarOriginal = async (publicId: string) => {
    try {
        await cloudinary.uploader.destroy(publicId, { type: 'authenticated', invalidate: true });
    } catch {
        // Best-effort cleanup must not undo a saved replacement or mask the original error.
    }
};

export const destroyAvatar = async (photo: string, userId: string) => {
    const id = framedAvatarId(photo, userId);
    if (id) return destroyAvatarOriginal(id);
    if (photo.startsWith(`https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/image/upload/`)) {
        await destroyImage(photo, 'avatars');
    }
};

// ─── Chat media ──────────────────────────────────────────────────────────────
// Chat images and voice messages are uploaded by the browser straight to Cloudinary with a pass
// signed here, stored as `authenticated` (private), and viewed only through signed URLs.

const CHAT_SUBFOLDER = 'chat';

export type ChatResourceType = 'image' | 'video';

/** Cloudinary files audio under its `video` resource type. */
export const chatResourceType = (kind: ChatMediaKind): ChatResourceType =>
    kind === 'image' ? 'image' : 'video';

export const chatMediaPublicId = (attachmentId: string): string =>
    `${getFolder(CHAT_SUBFOLDER)}/${attachmentId}`;

export interface SignedChatUpload {
    uploadUrl: string;
    /** Form fields the browser sends with the file, exactly as given. */
    fields: Record<string, string>;
}

/**
 * Signs a one-file upload pass. Every signed parameter is enforced by Cloudinary: the file can
 * only be stored under `publicId`, privately, in an allowed format, and never replaced.
 * Cloudinary accepts the signature for about an hour after `timestamp`.
 */
export const createSignedChatUpload = (
    publicId: string,
    kind: ChatMediaKind,
    notificationUrl: string | null,
): SignedChatUpload => {
    const params: Record<string, string> = {
        timestamp: String(Math.round(Date.now() / 1000)),
        public_id: publicId,
        type: 'authenticated',
        overwrite: 'false',
        allowed_formats: CHAT_MEDIA_LIMITS[kind].formats.join(','),
        ...(notificationUrl ? { notification_url: notificationUrl } : {}),
    };
    const signature = cloudinary.utils.api_sign_request(params, CLOUDINARY_API_SECRET);

    return {
        uploadUrl: `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/${chatResourceType(kind)}/upload`,
        fields: { ...params, api_key: CLOUDINARY_API_KEY, signature },
    };
};

/**
 * Checks an upload receipt the browser forwards: Cloudinary signs `public_id` and `version` with
 * the API secret, so a forged or altered receipt fails. Nothing else in the receipt is signed.
 */
export const verifyChatUploadReceipt = (
    publicId: string,
    version: number,
    signature: string,
): boolean =>
    // Present in the SDK at runtime but missing from its type definitions.
    (cloudinary.utils as unknown as {
        verify_api_response_signature(publicId: string, version: number, signature: string): boolean;
    }).verify_api_response_signature(publicId, version, signature);

/** Checks a Cloudinary upload notification against the raw request body it was signed over. */
export const verifyCloudinaryNotification = (
    rawBody: string,
    timestamp: number,
    signature: string,
): boolean => cloudinary.utils.verifyNotificationSignature(rawBody, timestamp, signature);

export interface ChatMediaRef {
    publicId: string;
    resourceType: ChatResourceType;
    version: number;
}

export interface ChatMediaUrls {
    /** Chat bubble size. */
    display?: string;
    /** Full-screen viewer. */
    full?: string;
    /** Voice messages, always as mp3 so every browser can play them. */
    audio?: string;
}

/**
 * Signed viewing URLs. They can't be guessed or altered without the API secret, but don't
 * expire. Images are always delivered transformed, which strips metadata such as GPS location.
 */
export const buildChatMediaUrls = ({ publicId, resourceType, version }: ChatMediaRef): ChatMediaUrls => {
    const base = { type: 'authenticated', sign_url: true, secure: true, resource_type: resourceType, version };

    if (resourceType === 'video') {
        return { audio: cloudinary.url(publicId, { ...base, format: 'mp3' }) };
    }

    const sized = (width: number) => cloudinary.url(publicId, {
        ...base,
        transformation: [{ width, height: width, crop: 'limit', quality: 'auto', fetch_format: 'auto' }],
    });
    return { display: sized(640), full: sized(2048) };
};

export const destroyChatMedia = async (
    publicId: string,
    resourceType: ChatResourceType,
): Promise<void> => {
    await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType,
        type: 'authenticated',
        invalidate: true,
    });
};
