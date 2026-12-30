import { afterEach, describe, it, expect, vi } from 'vitest';
import { v2 as cloudinary } from 'cloudinary';
import * as images from '../../services/cloudinaryService';
import * as profileService from '../../services/profileService';
import { createTestUser } from '../helpers';
import { User } from '../../models/User';
import { Block } from '../../models/Block';
import { Connection } from '../../models/Connection';
import { ConnectionRequest } from '../../models/ConnectionRequest';
import { Message } from '../../models/Message';
import { newPeopleAlertService } from '../../services/newPeopleAlertService';

afterEach(() => vi.restoreAllMocks());

describe('profileService', () => {
  describe('getProfile', () => {
    it('returns the user without password', async () => {
      const user = await createTestUser({ email: 'me@test.com', firstName: 'Me' });
      const profile = await profileService.getProfile(user._id.toString());

      expect(profile.firstName).toBe('Me');
      expect((profile as any).password).toBeUndefined();
    });

    it('throws for nonexistent user', async () => {
      await expect(
        profileService.getProfile('507f1f77bcf86cd799439011'),
      ).rejects.toThrow('User not found');
    });
  });

  describe('getUserProfile', () => {
    it('hides lastName for non-connected users', async () => {
      const requester = await createTestUser({ email: 'a@test.com' });
      const target = await createTestUser({ email: 'b@test.com', lastName: 'Secret' });

      const result = await profileService.getUserProfile(
        requester._id.toString(),
        target._id.toString(),
      );

      expect(result.isConnected).toBe(false);
      expect(result.user.lastName).toBeUndefined();
    });

    it('shows lastName for connected users', async () => {
      const requester = await createTestUser({ email: 'a@test.com' });
      const target = await createTestUser({ email: 'b@test.com', lastName: 'Visible' });
      await Connection.create({ user1: requester._id, user2: target._id });

      const result = await profileService.getUserProfile(
        requester._id.toString(),
        target._id.toString(),
      );

      expect(result.isConnected).toBe(true);
      expect(result.user.lastName).toBe('Visible');
    });
  });

  describe('getUserProfile block gate', () => {
    it('hides the target when the requester has blocked them', async () => {
      const requester = await createTestUser({ email: 'a@test.com' });
      const target = await createTestUser({ email: 'b@test.com' });
      await Block.create({ blocker: requester._id, blocked: target._id });

      await expect(
        profileService.getUserProfile(requester._id.toString(), target._id.toString()),
      ).rejects.toThrow('User not found');
    });

    it('hides the target when the target has blocked the requester', async () => {
      const requester = await createTestUser({ email: 'a@test.com' });
      const target = await createTestUser({ email: 'b@test.com' });
      await Block.create({ blocker: target._id, blocked: requester._id });

      await expect(
        profileService.getUserProfile(requester._id.toString(), target._id.toString()),
      ).rejects.toThrow('User not found');
    });

    it('hides a blocked target even when they are still connected', async () => {
      const requester = await createTestUser({ email: 'a@test.com' });
      const target = await createTestUser({ email: 'b@test.com' });
      await Connection.create({ user1: requester._id, user2: target._id });
      await Block.create({ blocker: requester._id, blocked: target._id });

      await expect(
        profileService.getUserProfile(requester._id.toString(), target._id.toString()),
      ).rejects.toThrow('User not found');
    });
  });

  describe('updateProfile joining a Discover group', () => {
    const groupJoinedAt = async (userId: unknown) =>
      (await User.findById(userId).select('groupJoinedAt').lean())!.groupJoinedAt;

    it('moving to another country joins that group and alerts it', async () => {
      const notify = vi.spyOn(newPeopleAlertService, 'notifyGroup').mockResolvedValue(0);
      const user = await createTestUser({ email: 'me@test.com' });

      await profileService.updateProfile(user._id.toString(), { currentCountry: 'USA' });

      expect(await groupJoinedAt(user._id)).toBeInstanceOf(Date);
      expect(notify).toHaveBeenCalledWith({ homeCountry: 'France', currentCountry: 'USA' });
      notify.mockRestore();
    });

    it('completing a profile joins the group', async () => {
      const notify = vi.spyOn(newPeopleAlertService, 'notifyGroup').mockResolvedValue(0);
      const user = await createTestUser({ email: 'me@test.com', profileComplete: false });

      await profileService.updateProfile(user._id.toString(), { about: 'Hi' });

      expect(await groupJoinedAt(user._id)).toBeInstanceOf(Date);
      expect(notify).toHaveBeenCalledTimes(1);
      notify.mockRestore();
    });

    it('other edits, or saving the same countries, do not count as joining', async () => {
      const notify = vi.spyOn(newPeopleAlertService, 'notifyGroup').mockResolvedValue(0);
      const user = await createTestUser({ email: 'me@test.com' });

      await profileService.updateProfile(user._id.toString(), {
        about: 'New bio',
        homeCountry: 'France',
        currentCountry: 'Canada',
      });

      expect(await groupJoinedAt(user._id)).toBeUndefined();
      expect(notify).not.toHaveBeenCalled();
      notify.mockRestore();
    });
  });

  describe('updateProfile', () => {
    it('updates allowed fields', async () => {
      const user = await createTestUser({ email: 'me@test.com' });
      const updated = await profileService.updateProfile(user._id.toString(), {
        firstName: 'Updated',
        about: 'New bio',
        educationLevel: "Bachelor's Degree",
      });

      expect(updated.firstName).toBe('Updated');
      expect(updated.about).toBe('New bio');
      expect(updated.educationLevel).toBe("Bachelor's Degree");
    });

    it('strips sensitive fields (email, password, _id)', async () => {
      const user = await createTestUser({ email: 'me@test.com' });
      const updated = await profileService.updateProfile(user._id.toString(), {
        email: 'hacked@test.com',
        password: 'hacked',
        firstName: 'Safe',
      });

      expect(updated.email).toBe('me@test.com');
      expect(updated.firstName).toBe('Safe');
    });

    it('rejects future dateOfBirth', async () => {
      const user = await createTestUser({ email: 'future-dob-profile@test.com' });

      await expect(
        profileService.updateProfile(user._id.toString(), { dateOfBirth: '3000-01-01' }),
      ).rejects.toThrow('Invalid date of birth');
    });

    it('rejects dateOfBirth more than 120 years ago', async () => {
      const user = await createTestUser({ email: 'too-old-dob-profile@test.com' });
      const t = new Date();
      const y = t.getUTCFullYear() - 121;
      const tooOldStr = `${y}-06-15`;

      await expect(
        profileService.updateProfile(user._id.toString(), { dateOfBirth: tooOldStr }),
      ).rejects.toThrow('Invalid date of birth');
    });

    it('allows dateOfBirth on earliest allowed day (120 years ago, UTC)', async () => {
      const user = await createTestUser({ email: 'min-age-profile@test.com' });
      const t = new Date();
      const maxDob = new Date(
        Date.UTC(t.getUTCFullYear() - 120, t.getUTCMonth(), t.getUTCDate(), 12, 0, 0, 0),
      );
      const minStr = `${maxDob.getUTCFullYear()}-${String(maxDob.getUTCMonth() + 1).padStart(2, '0')}-${String(maxDob.getUTCDate()).padStart(2, '0')}`;

      const updated = await profileService.updateProfile(user._id.toString(), {
        dateOfBirth: minStr,
      });
      expect(updated.dateOfBirth!.toISOString().slice(0, 10)).toBe(minStr);
    });

    it('allows dateOfBirth today and in the past (UTC calendar)', async () => {
      const t = new Date();
      const todayStr = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;

      const userToday = await createTestUser({ email: 'dob-today@test.com' });
      const updatedToday = await profileService.updateProfile(userToday._id.toString(), {
        dateOfBirth: todayStr,
      });
      expect(updatedToday.dateOfBirth).toBeInstanceOf(Date);
      expect(updatedToday.dateOfBirth!.toISOString().slice(0, 10)).toBe(todayStr);

      const userPast = await createTestUser({ email: 'dob-past@test.com' });
      const updatedPast = await profileService.updateProfile(userPast._id.toString(), {
        dateOfBirth: '1990-06-15',
      });
      expect(updatedPast.dateOfBirth!.toISOString().slice(0, 10)).toBe('1990-06-15');
    });
  });

  describe('deleteProfile', () => {
    it('deletes user and cascades to connections, requests, messages', async () => {
      const userA = await createTestUser({ email: 'a@test.com' });
      const userB = await createTestUser({ email: 'b@test.com' });

      await Connection.create({ user1: userA._id, user2: userB._id });
      await ConnectionRequest.create({
        sender: userA._id,
        receiver: userB._id,
        status: 'pending',
      });
      await Message.create({
        sender: userA._id,
        receiver: userB._id,
        content: 'Goodbye',
      });

      await profileService.deleteProfile(userA._id.toString());

      expect(await User.findById(userA._id)).toBeNull();
      expect(await Connection.countDocuments({})).toBe(0);
      expect(await ConnectionRequest.countDocuments({})).toBe(0);
      expect(await Message.countDocuments({})).toBe(0);
    });
  });

  describe('uploadPhoto', () => {
    it('persists the signed crop, derives the full view only for its owner and retires old assets', async () => {
      const user = await createTestUser({ email: 'photo@test.com' });
      const id = user._id.toString();
      user.photo = `https://res.cloudinary.com/test-cloud/image/upload/v1/kinmeet-dev/avatars/${id}-123.jpg`;
      await user.save();
      const publicId = `kinmeet-dev/avatars/framed-${id}-00000000-0000-4000-8000-111111111111`;
      vi.spyOn(images, 'uploadAvatarOriginal').mockResolvedValue({ publicId, width: 800, height: 1200 });
      const destroy = vi.spyOn(cloudinary.uploader, 'destroy').mockResolvedValue({ result: 'ok' });
      const photos = await profileService.uploadPhoto(id, Buffer.from('fake'), { x: 0, y: 400, size: 800 });
      expect(photos.photo).toContain('/image/authenticated/s--');
      expect(photos.photo).toContain('c_crop,g_north_west,h_800,w_800,x_0,y_400/c_limit');
      expect(photos.photoFull).toContain('/q_90/');
      expect(await profileService.getProfile(id)).toMatchObject(photos);
      expect(images.getFullPhotoUrl(photos.photo, 'another-user')).toBeUndefined();
      expect(images.getFullPhotoUrl(photos.photo.replace('test-cloud', 'other-cloud'), id)).toBeUndefined();
      expect(destroy).toHaveBeenCalledWith(`kinmeet-dev/avatars/${id}-123`);
      await profileService.deletePhoto(id);
      expect(destroy).toHaveBeenCalledWith(publicId, { type: 'authenticated', invalidate: true });
      expect((await profileService.getProfile(id)).photoFull).toBeUndefined();
    });

    it.each(['invalid crop', 'save failure'])('keeps the previous photo after %s', async (failure) => {
      const user = await createTestUser({ email: 'replace@test.com' });
      user.photo = '/old.jpg';
      await user.save();
      vi.spyOn(images, 'uploadAvatarOriginal').mockResolvedValue({ publicId: 'new', width: 400, height: 600 });
      const destroy = vi.spyOn(cloudinary.uploader, 'destroy').mockResolvedValue({ result: 'ok' });
      const saveFails = failure === 'save failure';
      if (saveFails) vi.spyOn(User.prototype, 'save').mockRejectedValueOnce(new Error('save failed'));
      const crop = { x: 0, y: saveFails ? 200 : 201, size: 400 };
      await expect(profileService.uploadPhoto(user._id.toString(), Buffer.from('fake'), crop))
        .rejects.toThrow(saveFails ? 'save failed' : 'outside the photo');
      expect(destroy).toHaveBeenCalledExactlyOnceWith('new', { type: 'authenticated', invalidate: true });
      const saved = await profileService.getProfile(user._id.toString());
      expect(saved.photo).toBe('/old.jpg');
      expect(saved.photoFull).toBeUndefined();
    });
  });

  describe('deletePhoto', () => {
    it('removes photo from user', async () => {
      const user = await createTestUser({ email: 'photo@test.com' });
      user.photo = 'https://cloudinary.com/old.jpg';
      await user.save();

      await profileService.deletePhoto(user._id.toString());
      const updated = await User.findById(user._id);
      expect(updated?.photo).toBeUndefined();
    });
  });
});
