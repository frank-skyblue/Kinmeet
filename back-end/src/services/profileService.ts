import mongoose from 'mongoose';
import { ACTIVE_ACCOUNT_FILTER, User } from '../models/User';
import { areUsersBlocked } from '../models/Block';
import { Connection } from '../models/Connection';
import { ConnectionRequest } from '../models/ConnectionRequest';
import { Message } from '../models/Message';
import { DiscoverPass } from '../models/DiscoverPass';
import { AppError } from '../middleware/errorHandler';
import { dateOfBirthString, type AvatarCrop } from '../middleware/schemas';
import {
    buildAvatarUrls, destroyAvatar, destroyAvatarOriginal, getFullPhotoUrl, uploadAvatarOriginal,
} from './cloudinaryService';
import { attachmentService } from './attachmentService';
import { notifyGroupInBackground } from './newPeopleAlertService';

const profileResponse = (user: InstanceType<typeof User>) => ({
    ...user.toJSON(),
    photoFull: user.photo ? getFullPhotoUrl(user.photo, user.id) : undefined,
});

export const getProfile = async (userId: string) => {
    const user = await User.findById(userId).select('-password');
    if (!user) throw new AppError(404, 'User not found');
    return profileResponse(user);
};

export const getUserProfile = async (requesterId: string, targetUserId: string) => {
    // Blocks hide the pair from each other in both directions. Reported as 404 so a
    // blocked viewer cannot tell a block apart from a deleted account.
    if (await areUsersBlocked(requesterId, targetUserId)) {
        throw new AppError(404, 'User not found');
    }

    const connection = await Connection.findOne({
        $or: [
            { user1: requesterId, user2: targetUserId },
            { user1: targetUserId, user2: requesterId }
        ]
    });

    const selectFields = connection
        ? '-password -blockedUsers'
        : '-password -lastName -blockedUsers';

    // Deactivated accounts are reported as 404 too, so viewers aren't told why.
    const user = await User.findOne({ _id: targetUserId, ...ACTIVE_ACCOUNT_FILTER }).select(selectFields);
    if (!user) throw new AppError(404, 'User not found');

    return { user: profileResponse(user), isConnected: !!connection };
};

export const updateProfile = async (userId: string, updates: Record<string, unknown>) => {
    delete updates.email;
    delete updates.username;
    delete updates.password;
    delete updates._id;
    delete updates.blockedUsers;

    if (updates.dateOfBirth !== undefined) {
        const result = dateOfBirthString.safeParse(updates.dateOfBirth);
        if (!result.success) {
            throw new AppError(400, 'Invalid date of birth');
        }
    }

    const before = await User.findById(userId).select('homeCountry currentCountry profileComplete');
    if (!before) throw new AppError(404, 'User not found');

    // Completing a profile or moving to another home/current country joins a Discover group,
    // which counts as a new arrival for that group's alerts.
    const joinsGroup = !before.profileComplete
        || (updates.homeCountry !== undefined && updates.homeCountry !== before.homeCountry)
        || (updates.currentCountry !== undefined && updates.currentCountry !== before.currentCountry);

    const user = await User.findByIdAndUpdate(
        userId,
        { ...updates, profileComplete: true, ...(joinsGroup ? { groupJoinedAt: new Date() } : {}) },
        { new: true, runValidators: true }
    ).select('-password');

    if (!user) throw new AppError(404, 'User not found');
    if (joinsGroup) {
        notifyGroupInBackground({ homeCountry: user.homeCountry, currentCountry: user.currentCountry });
    }
    return profileResponse(user);
};

export const deleteProfile = async (userId: string) => {
    const userObjectId = new mongoose.Types.ObjectId(userId);

    // Before the messages go: chat media lives in Cloudinary, not in the message rows.
    await attachmentService.deleteMediaForUser(userId);

    await Promise.all([
        Connection.deleteMany({
            $or: [{ user1: userObjectId }, { user2: userObjectId }]
        }),
        ConnectionRequest.deleteMany({
            $or: [{ sender: userObjectId }, { receiver: userObjectId }]
        }),
        DiscoverPass.deleteMany({
            $or: [{ viewer: userObjectId }, { viewed: userObjectId }]
        }),
        Message.deleteMany({
            $or: [{ sender: userObjectId }, { receiver: userObjectId }]
        }),
        User.updateMany(
            { blockedUsers: userObjectId },
            { $pull: { blockedUsers: userObjectId } }
        )
    ]);

    const user = await User.findByIdAndDelete(userId);
    if (!user) throw new AppError(404, 'User not found');
    if (user.photo) await destroyAvatar(user.photo, userId);
};

export const uploadPhoto = async (userId: string, fileBuffer: Buffer, crop?: AvatarCrop) => {
    const user = await User.findById(userId);
    if (!user) throw new AppError(404, 'User not found');

    const previous = user.photo;
    const { publicId, width, height } = await uploadAvatarOriginal(userId, fileBuffer);
    let photos;
    try {
        if (!width || !height) throw new AppError(502, 'Could not read photo dimensions');
        const size = Math.min(width, height);
        const frame = crop ?? {
            x: Math.round((width - size) / 2),
            y: Math.round((height - size) / 2),
            size,
        };
        if (frame.x + frame.size > width || frame.y + frame.size > height) {
            throw new AppError(400, 'Avatar crop extends outside the photo');
        }

        photos = buildAvatarUrls(publicId, frame);
        user.photo = photos.photo;
        await user.save();
    } catch (err: unknown) {
        await destroyAvatarOriginal(publicId);
        throw err;
    }

    if (previous) await destroyAvatar(previous, userId);
    return photos;
};

export const deletePhoto = async (userId: string) => {
    const user = await User.findById(userId);
    if (!user) throw new AppError(404, 'User not found');

    const previous = user.photo;
    user.photo = undefined;
    await user.save();
    if (previous) await destroyAvatar(previous, userId);
};
