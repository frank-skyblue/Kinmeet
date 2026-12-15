import { describe, it, expect, vi, afterEach } from 'vitest';
import mongoose from 'mongoose';
import { notificationPreferencesService } from '../../services/notificationPreferencesService';
import { User } from '../../models/User';
import { createTestUser } from '../helpers';

const OFF = { email: false, push: false };

afterEach(() => {
    vi.restoreAllMocks();
});

describe('notificationPreferencesService', () => {
    it('reports every type as off for a new account', async () => {
        const user = await createTestUser();

        const preferences = await notificationPreferencesService.get(user._id.toString());

        expect(preferences).toEqual({
            newPeopleNearby: OFF,
            newMessages: OFF,
            connectionRequests: OFF,
            acceptedRequests: OFF,
            communityUpdates: OFF,
        });
    });

    it('throws 404 when the account is not there', async () => {
        await expect(
            notificationPreferencesService.get(new mongoose.Types.ObjectId().toString()),
        ).rejects.toThrow('User not found');
    });

    it('throws 404 when the account is removed between the read and the write', async () => {
        const user = await createTestUser();
        vi.spyOn(User, 'findByIdAndUpdate').mockReturnValue({
            select: () => Promise.resolve(null),
        } as never);

        await expect(
            notificationPreferencesService.update(user._id.toString(), {
                newMessages: { email: true },
            }),
        ).rejects.toThrow('User not found');
    });
});
