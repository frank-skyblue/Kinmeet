import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createTestApp, createTestUser, getAuthToken } from '../helpers';
import { Block } from '../../models/Block';
import { Connection } from '../../models/Connection';

vi.mock('../../services/cloudinaryService', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../services/cloudinaryService')>(),
  uploadAvatarOriginal: vi.fn().mockResolvedValue({ publicId: 'fixture', width: 900, height: 600 }),
  destroyAvatarOriginal: vi.fn(),
  destroyAvatar: vi.fn(),
}));

const app = createTestApp();

describe('Profile Routes', () => {
  describe('POST /api/profile/photo', () => {
    it('accepts integer pixels or centers the avatar for file-only clients', async () => {
      const user = await createTestUser({ email: 'crop@test.com' });
      const upload = () => request(app).post('/api/profile/photo')
        .set('Authorization', `Bearer ${getAuthToken(user)}`);
      const centered = await upload().attach('photo', Buffer.from('fake'), 'photo.jpg').expect(200);
      expect(centered.body.photo).toContain('h_600,w_600,x_150,y_0');
      const framed = await upload().field({ x: '10', y: '20', size: '300' })
        .attach('photo', Buffer.from('fake'), 'photo.jpg').expect(200);
      expect(framed.body.photo).toContain('h_300,w_300,x_10,y_20');
    });

    it('rejects incomplete and invalid multipart crop fields', async () => {
      const user = await createTestUser({ email: 'invalidcrop@test.com' });
      for (const fields of [{ x: '1' }, ...['-1', '1.5', 'Infinity', '0', ''].map(size => ({ x: '0', y: '0', size }))]) {
        await request(app).post('/api/profile/photo')
          .set('Authorization', `Bearer ${getAuthToken(user)}`)
          .field(fields).attach('photo', Buffer.from('fake'), 'photo.jpg').expect(400);
      }
    });
  });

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

  describe('GET /api/profile/:userId', () => {
    it('hides lastName for non-connected users', async () => {
      const requester = await createTestUser({ email: 'a@test.com' });
      const target = await createTestUser({ email: 'b@test.com', lastName: 'Hidden' });
      const token = getAuthToken(requester);

      const res = await request(app)
        .get(`/api/profile/${target._id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.isConnected).toBe(false);
      expect(res.body.user.lastName).toBeUndefined();
    });

    it('shows lastName for connected users', async () => {
      const requester = await createTestUser({ email: 'a@test.com' });
      const target = await createTestUser({ email: 'b@test.com', lastName: 'Shown' });
      await Connection.create({ user1: requester._id, user2: target._id });
      const token = getAuthToken(requester);

      const res = await request(app)
        .get(`/api/profile/${target._id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.isConnected).toBe(true);
      expect(res.body.user.lastName).toBe('Shown');
    });

    it('returns 404 when the viewer has blocked the target', async () => {
      const viewer = await createTestUser({ email: 'blocker@test.com' });
      const target = await createTestUser({ email: 'blocked@test.com' });
      await Block.create({ blocker: viewer._id, blocked: target._id });

      const res = await request(app)
        .get(`/api/profile/${target._id}`)
        .set('Authorization', `Bearer ${getAuthToken(viewer)}`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it('returns 404 when the target has blocked the viewer', async () => {
      const viewer = await createTestUser({ email: 'viewer@test.com' });
      const target = await createTestUser({ email: 'blocker2@test.com' });
      // reverse direction: the target is the blocker
      await Block.create({ blocker: target._id, blocked: viewer._id });

      const res = await request(app)
        .get(`/api/profile/${target._id}`)
        .set('Authorization', `Bearer ${getAuthToken(viewer)}`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it('does not leak that a block exists (same shape as a missing user)', async () => {
      const viewer = await createTestUser({ email: 'viewer2@test.com' });
      const target = await createTestUser({ email: 'blocked2@test.com' });
      await Block.create({ blocker: target._id, blocked: viewer._id });
      const token = getAuthToken(viewer);

      const blockedRes = await request(app)
        .get(`/api/profile/${target._id}`)
        .set('Authorization', `Bearer ${token}`);
      const missingRes = await request(app)
        .get('/api/profile/000000000000000000000000')
        .set('Authorization', `Bearer ${token}`);

      expect(blockedRes.status).toBe(missingRes.status);
      expect(blockedRes.body.message).toBe(missingRes.body.message);
    });

    it('still returns the profile when no block exists', async () => {
      const viewer = await createTestUser({ email: 'viewer3@test.com' });
      const target = await createTestUser({ email: 'target3@test.com', firstName: 'Visible' });

      const res = await request(app)
        .get(`/api/profile/${target._id}`)
        .set('Authorization', `Bearer ${getAuthToken(viewer)}`);

      expect(res.status).toBe(200);
      expect(res.body.user.firstName).toBe('Visible');
    });

    it('returns 400 for invalid userId format', async () => {
      const user = await createTestUser({ email: 'a@test.com' });
      const token = getAuthToken(user);

      const res = await request(app)
        .get('/api/profile/not-an-id')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(400);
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
