import { Connection } from '../models/Connection';
import { ConnectionRequest } from '../models/ConnectionRequest';
import { ACTIVE_ACCOUNT_FILTER, User, isAccountDeactivated } from '../models/User';
import { areUsersBlocked } from '../models/Block';
import { AppError } from '../middleware/errorHandler';
import { notificationService, notifyInBackground } from './notificationService';

const connectionPairFilter = (userId: string, otherUserId: string) => ({
    $or: [
        { user1: userId, user2: otherUserId },
        { user1: otherUserId, user2: userId },
    ],
});

const connectionRequestPairFilter = (userId: string, otherUserId: string) => ({
    $or: [
        { sender: userId, receiver: otherUserId },
        { sender: otherUserId, receiver: userId },
    ],
});

/** Deletes the connection row and all connection requests between two users (e.g. block/report). */
export const deleteConnectionAndRequestsBetweenUsers = async (
    userId: string,
    otherUserId: string,
): Promise<void> => {
    await Promise.all([
        Connection.deleteOne(connectionPairFilter(userId, otherUserId)),
        ConnectionRequest.deleteMany(connectionRequestPairFilter(userId, otherUserId)),
    ]);
};

export const getConnectionRequests = async (userId: string) => {
    const requests = await ConnectionRequest.find({
        receiver: userId,
        status: 'pending'
    })
        .populate({
            path: 'sender',
            select: '-password -lastName -email -blockedUsers',
            match: ACTIVE_ACCOUNT_FILTER,
        })
        .sort({ createdAt: -1 });

    // Requests from deactivated senders are kept but hidden until they reactivate.
    return requests.filter((request) => request.sender);
};

export const acceptConnectionRequest = async (userId: string, requestId: string) => {
    const request = await ConnectionRequest.findById(requestId);
    if (!request) throw new AppError(404, 'Request not found');

    if (request.receiver.toString() !== userId) {
        throw new AppError(403, 'Not authorized');
    }

    if (await isAccountDeactivated(request.sender.toString())) {
        throw new AppError(404, 'Request not found');
    }

    if (await areUsersBlocked(userId, request.sender.toString())) {
        throw new AppError(403, 'Not authorized');
    }

    if (request.status !== 'pending') {
        throw new AppError(400, 'Request already processed');
    }

    request.status = 'accepted';
    await request.save();

    const user1 = request.sender.toString() < request.receiver.toString()
        ? request.sender
        : request.receiver;
    const user2 = request.sender.toString() < request.receiver.toString()
        ? request.receiver
        : request.sender;

    const connection = new Connection({ user1, user2 });
    await connection.save();

    // Tells the original sender their request was accepted, whichever channels they turned on.
    notifyInBackground('accepted request', async () => {
        const accepter = await User.findById(userId).select('firstName lastName').lean();
        if (!accepter) return;
        await notificationService.notifyAcceptedRequest({
            senderUserId: request.sender.toString(),
            accepterUserId: userId,
            accepterDisplayName: `${accepter.firstName} ${accepter.lastName}`.trim(),
        });
    });

    return connection;
};

export const ignoreConnectionRequest = async (userId: string, requestId: string) => {
    const request = await ConnectionRequest.findById(requestId);
    if (!request) throw new AppError(404, 'Request not found');

    if (request.receiver.toString() !== userId) {
        throw new AppError(403, 'Not authorized');
    }

    request.status = 'ignored';
    await request.save();
};

export const getConnections = async (userId: string) => {
    const connections = await Connection.find({
        $or: [
            { user1: userId },
            { user2: userId }
        ]
    }).sort({ createdAt: -1 });

    const connectedUserIds = connections.map(conn =>
        conn.user1.toString() === userId.toString()
            ? conn.user2
            : conn.user1
    );

    const users = await User.find({
        _id: { $in: connectedUserIds },
        ...ACTIVE_ACCOUNT_FILTER
    }).select('-password -email -blockedUsers');

    return users;
};

export const removeConnection = async (userId: string, otherUserId: string): Promise<void> => {
    if (userId === otherUserId) {
        throw new AppError(400, 'Cannot remove connection with yourself');
    }

    if (!(await User.exists({ _id: otherUserId }))) {
        throw new AppError(404, 'User not found');
    }

    const deleteResult = await Connection.deleteOne(connectionPairFilter(userId, otherUserId));
    if (deleteResult.deletedCount === 0) {
        throw new AppError(404, 'Connection not found');
    }

    await ConnectionRequest.deleteMany(connectionRequestPairFilter(userId, otherUserId));
};
