import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createTestApp, createTestUser, getAuthToken } from '../helpers';
import { Block } from '../../models/Block';
import { Connection } from '../../models/Connection';
import { User } from '../../models/User';

vi.mock('../../services/cloudinaryService', () => ({
  uploadImage: vi.fn().mockResolvedValue('https://cloudinary.com/test.jpg'),
  destroyImage: vi.fn().mockResolvedValue(undefined),
}));

const app = createTestApp();

describe('Profile Routes', () => {
  describe('GET /api/profile/me', () => {
    it('returns own profile when authenticated', async () => {
      const user = await createTestUser({ email: 'me@test.com', firstName: 'Me' });
      const token = getAuthToken(user);

      const res = await request(app)
        .get('/api/profile/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.firstName).toBe('Me');
    });

    it('returns 401 without token', async () => {
      const res = await request(app).get('/api/profile/me');
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/profile/:username', () => {
    const getByUsername = (viewer: Awaited<ReturnType<typeof createTestUser>>, username: string) =>
      request(app)
        .get(`/api/profile/${encodeURIComponent(username)}`)
        .set('Authorization', `Bearer ${getAuthToken(viewer)}`);

    it('finds the user, ignoring case, and hides lastName when not connected', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.com' });
      const target = await createTestUser({ email: 'target@test.com', username: 'albert', lastName: 'Hidden' });

      const res = await getByUsername(viewer, 'Albert');

      expect(res.status).toBe(200);
      expect(res.body.user._id).toBe(target._id.toString());
      expect(res.body.isConnected).toBe(false);
      expect(res.body.user.lastName).toBeUndefined();
      expect(res.body.user.password).toBeUndefined();
    });

    it('shows lastName for connected users', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.com' });
      const target = await createTestUser({ email: 'target@test.com', username: 'albert', lastName: 'Shown' });
      await Connection.create({ user1: viewer._id, user2: target._id });

      const res = await getByUsername(viewer, 'albert');

      expect(res.status).toBe(200);
      expect(res.body.isConnected).toBe(true);
      expect(res.body.user.lastName).toBe('Shown');
    });

    it('returns 404 for an unknown username', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.com' });

      const res = await getByUsername(viewer, 'nobody_here');

      expect(res.status).toBe(404);
    });

    it('returns 404 when the target has blocked the viewer, same as a missing user', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.com' });
      const target = await createTestUser({ email: 'target@test.com', username: 'albert' });
      await Block.create({ blocker: target._id, blocked: viewer._id });

      const blockedRes = await getByUsername(viewer, 'albert');
      const missingRes = await getByUsername(viewer, 'nobody_here');

      expect(blockedRes.status).toBe(404);
      expect(blockedRes.body).toEqual(missingRes.body);
    });

    it('returns 404 when the viewer has blocked the target', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.com' });
      const target = await createTestUser({ email: 'target@test.com', username: 'albert' });
      await Block.create({ blocker: viewer._id, blocked: target._id });

      const res = await getByUsername(viewer, 'albert');

      expect(res.status).toBe(404);
    });

    it('returns 404 for a deactivated account', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.com' });
      const target = await createTestUser({ email: 'target@test.com', username: 'albert' });
      await User.updateOne({ _id: target._id }, { accountStatus: 'deactivated' });

      const res = await getByUsername(viewer, 'albert');

      expect(res.status).toBe(404);
    });

    it('returns 400 for a username that breaks the rules', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.com' });

      const res = await getByUsername(viewer, 'no spaces!');

      expect(res.status).toBe(400);
    });

    it('still serves /api/profile/me as your own profile', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.com', username: 'viewer', firstName: 'Viewer' });

      const res = await request(app).get('/api/profile/me').set('Authorization', `Bearer ${getAuthToken(viewer)}`);

      expect(res.status).toBe(200);
      expect(res.body.user.firstName).toBe('Viewer');
    });
  });

  describe('PUT /api/profile/me', () => {
    it('updates profile fields', async () => {
      const user = await createTestUser({ email: 'me@test.com' });
      const token = getAuthToken(user);

      const res = await request(app)
        .put('/api/profile/me')
        .set('Authorization', `Bearer ${token}`)
        .send({
          firstName: 'Updated',
          about: 'New bio',
          gender: 'female',
          dateOfBirth: '1990-06-15',
        });

      expect(res.status).toBe(200);
      expect(res.body.user.firstName).toBe('Updated');
      expect(res.body.user.about).toBe('New bio');
      expect(res.body.user.gender).toBe('female');
      expect(String(res.body.user.dateOfBirth)).toContain('1990-06-15');
    });

    it('returns 400 when dateOfBirth is in the future', async () => {
      const user = await createTestUser({ email: 'future-dob-route@test.com' });
      const token = getAuthToken(user);

      const res = await request(app)
        .put('/api/profile/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ dateOfBirth: '3000-01-01' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Invalid date of birth');
    });

    it('returns 400 when dateOfBirth is more than 120 years ago', async () => {
      const user = await createTestUser({ email: 'too-old-dob-route@test.com' });
      const token = getAuthToken(user);
      const t = new Date();
      const y = t.getUTCFullYear() - 121;
      const tooOldStr = `${y}-06-15`;

      const res = await request(app)
        .put('/api/profile/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ dateOfBirth: tooOldStr });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Invalid date of birth');
    });

    it('returns 400 for invalid gender', async () => {
      const user = await createTestUser({ email: 'bad-gender@test.com' });
      const token = getAuthToken(user);

      const res = await request(app)
        .put('/api/profile/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ gender: 'invalid' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('does not update email when sent in the body', async () => {
      const user = await createTestUser({ email: 'protected@test.com' });
      const token = getAuthToken(user);

      const res = await request(app)
        .put('/api/profile/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ email: 'hacked@test.com', firstName: 'Safe' });

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe('protected@test.com');
      expect(res.body.user.firstName).toBe('Safe');
    });

    it('persists educationLevel', async () => {
      const user = await createTestUser({ email: 'education@test.com' });
      const token = getAuthToken(user);

      const res = await request(app)
        .put('/api/profile/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ educationLevel: "Bachelor's Degree" });

      expect(res.status).toBe(200);
      expect(res.body.user.educationLevel).toBe("Bachelor's Degree");
    });
  });

  describe('DELETE /api/profile/me', () => {
    it('deletes the account', async () => {
      const user = await createTestUser({ email: 'deleteme@test.com' });
      const token = getAuthToken(user);

      const res = await request(app)
        .delete('/api/profile/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('PUT /api/profile/me rate limit', () => {
    it('caps profile updates per user, since country changes alert a whole group', async () => {
      const user = await createTestUser({ email: 'hopper@test.com' });
      const token = getAuthToken(user);
      const update = (i: number) => request(app)
        .put('/api/profile/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ about: `Edit ${i}` });

      for (let i = 0; i < 20; i += 1) {
        expect((await update(i)).status).toBe(200);
      }
      const limited = await update(20);

      expect(limited.status).toBe(429);
    });
  });
});
