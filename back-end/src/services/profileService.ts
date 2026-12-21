import mongoose from 'mongoose';
import { ACTIVE_ACCOUNT_FILTER, User } from '../models/User';
import { areUsersBlocked } from '../models/Block';
import { Connection } from '../models/Connection';
import { ConnectionRequest } from '../models/ConnectionRequest';
import { Message } from '../models/Message';
import { DiscoverPass } from '../models/DiscoverPass';
import { AppError } from '../middleware/errorHandler';
import { dateOfBirthString } from '../middleware/schemas';
import { uploadImage, destroyImage } from './cloudinaryService';
import { attachmentService } from './attachmentService';
import { notifyGroupInBackground } from './newPeopleAlertService';

const AVATARS_SUBFOLDER = 'avatars';

export const getProfile = async (userId: string) => {
    const user = await User.findById(userId).select('-password');
    if (!user) throw new AppError(404, 'User not found');
    return user;
};

type ProfileLookup = { _id: string } | { username: string };

const loadUserProfile = async (requesterId: string, lookup: ProfileLookup) => {
    const user = await User.findOne({ ...lookup, ...ACTIVE_ACCOUNT_FILTER }).select('-password -blockedUsers');
    if (!user) throw new AppError(404, 'User not found');
    const targetUserId = user._id.toString();

    const [blocked, connection] = await Promise.all([
        areUsersBlocked(requesterId, targetUserId),
        Connection.exists({
            $or: [
                { user1: requesterId, user2: targetUserId },
                { user1: targetUserId, user2: requesterId },
            ],
        }),
    ]);
    if (blocked) throw new AppError(404, 'User not found');

    const { lastName, ...withoutLastName } = user.toObject();
    const profile: typeof withoutLastName & { lastName?: string } = connection
        ? { ...withoutLastName, lastName }
        : withoutLastName;

    return { user: profile, isConnected: Boolean(connection) };
};

export const getUserProfile = (requesterId: string, targetUserId: string) =>
    loadUserProfile(requesterId, { _id: targetUserId });

/** `username` arrives lowercased by usernameParams, matching how usernames are stored. */
export const getUserProfileByUsername = (requesterId: string, username: string) =>
    loadUserProfile(requesterId, { username });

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
    return user;
};

export const deleteProfile = async (userId: string) => {
    const userObjectId = new mongoose.Types.ObjectId(userId);

    const userToDelete = await User.findById(userId);
    if (userToDelete?.photo) {
        await destroyImage(userToDelete.photo, AVATARS_SUBFOLDER);
    }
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
};

export const uploadPhoto = async (userId: string, fileBuffer: Buffer) => {
    const user = await User.findById(userId);
    if (!user) throw new AppError(404, 'User not found');

    if (user.photo) {
        await destroyImage(user.photo, AVATARS_SUBFOLDER);
    }

    const url = await uploadImage(fileBuffer, {
        subfolder: AVATARS_SUBFOLDER,
        publicId: `${userId}-${Date.now()}`,
        transformation: [
            { width: 500, height: 500, crop: 'fill', gravity: 'face' },
            { quality: 'auto', fetch_format: 'auto' },
        ],
    });

    user.photo = url;
    await user.save();

    return url;
};

export const deletePhoto = async (userId: string) => {
    const user = await User.findById(userId);
    if (!user) throw new AppError(404, 'User not found');

    if (user.photo) {
        await destroyImage(user.photo, AVATARS_SUBFOLDER);
    }

    user.photo = undefined;
    await user.save();
};
