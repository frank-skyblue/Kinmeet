import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render } from '@testing-library/react';
import Profile from '../Profile';
import AvatarCropDialog from '../AvatarCropDialog';
import { ThemeContext } from '../../../contexts/theme-context';
import type { UserProfile } from '../../../types';

const fullProfile: UserProfile = {
  _id: 'user-1',
  email: 'me@example.com',
  username: 'meuser',
  firstName: 'Alex',
  lastName: 'Rivera',
  about: 'Hello',
  homeCountry: 'Canada',
  currentProvince: 'ON',
  currentCountry: 'Canada',
  languages: ['English'],
  interests: ['Music'],
  lookingFor: ['Friends'],
  profileComplete: true,
  dateOfBirth: '1990-06-15',
};

const otherProfile: UserProfile = {
  _id: 'other-9',
  firstName: 'Sam',
  lastName: 'Lee',
  homeCountry: 'USA',
  currentProvince: 'CA',
  currentCountry: 'USA',
  languages: ['English'],
  interests: [],
  lookingFor: ['Networking'],
  profileComplete: true,
};

vi.mock('../../../services/api', () => ({
  getPhotoUrl: (path: string) => path.startsWith('/') ? `https://api.test${path}` : path,
  profileAPI: {
    getProfile: vi.fn(),
    getUserProfile: vi.fn(),
  },
}));

vi.mock('../../../contexts/useAuth', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      email: 'me@example.com',
      firstName: 'Alex',
      lastName: 'Rivera',
      profileComplete: true,
    },
    isLoading: false,
  }),
}));

import { profileAPI } from '../../../services/api';
import { calculateAgeFromDateOfBirth } from '../../../utils/age';

/**
 * Placeholder theme context: the page only reads `isDark()`, so a light-theme
 * stub satisfies the hook without localStorage or document side effects.
 */
const themeStub = {
  theme: 'light' as const,
  setTheme: vi.fn(),
  isDark: () => false,
  isLight: () => true,
};

const renderProfileAt = (path: string) =>
  render(
    <ThemeContext.Provider value={themeStub}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/profile" element={<Profile />} />
          <Route path="/profile/:userId" element={<Profile />} />
        </Routes>
      </MemoryRouter>
    </ThemeContext.Provider>,
  );

describe('Profile photo dialogs', () => {
  beforeEach(() => {
    const prototype = HTMLDialogElement.prototype;
    const methods = Object.getOwnPropertyDescriptors(prototype);
    prototype.showModal = function () { this.open = true; };
    prototype.close = function () { this.open = false; };
    return () => {
      for (const key of ['showModal', 'close'] as const) {
        if (methods[key]) Object.defineProperty(prototype, key, methods[key]);
        else Reflect.deleteProperty(prototype, key);
      }
      vi.unstubAllGlobals();
    };
  });

  it.each(['missing decoder', 'missing context'])('prevents confirmation with a %s and allows cancellation', async (failure) => {
    const close = vi.fn();
    const decode = vi.fn().mockResolvedValue({ width: 200, height: 100, close });
    vi.stubGlobal('createImageBitmap', failure === 'missing decoder' ? undefined : decode);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const onCancel = vi.fn();
    const { unmount } = render(
      <AvatarCropDialog file={new File([], 'photo.jpg')} onCancel={onCancel} onConfirm={vi.fn()} />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not open this photo');
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
    unmount();
    if (failure === 'missing context') expect(close).toHaveBeenCalledOnce();
  });

  it.each([['https://images.test/full.jpg', 'https://images.test/full.jpg'], [undefined, 'https://api.test/old.jpg']])(
    'opens the full image or resolved legacy photo (photoFull: %s)', async (photoFull, expected) => {
      vi.mocked(profileAPI.getProfile).mockResolvedValue({
        success: true, user: { ...fullProfile, photo: '/old.jpg', photoFull },
      });
      renderProfileAt('/profile');
      fireEvent.click(await screen.findByRole('button', { name: /open alex's profile photo/i }));
      expect(screen.getByAltText('Profile Picture')).toHaveAttribute('src', expected);
      fireEvent.click(screen.getByRole('button', { name: 'Close profile picture' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    },
  );
});

describe('Profile', () => {
  beforeEach(() => {
    vi.mocked(profileAPI.getProfile).mockReset();
    vi.mocked(profileAPI.getUserProfile).mockReset();
  });

  it('loads own profile at /profile and shows manage actions', async () => {
    vi.mocked(profileAPI.getProfile).mockResolvedValue({ success: true, user: fullProfile });
    renderProfileAt('/profile');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /edit profile/i })).toBeInTheDocument();
    });
    expect(profileAPI.getProfile).toHaveBeenCalled();
    expect(profileAPI.getUserProfile).not.toHaveBeenCalled();
  });

  it('loads another user at /profile/:userId and hides edit/delete', async () => {
    vi.mocked(profileAPI.getUserProfile).mockResolvedValue({
      success: true,
      user: otherProfile,
      isConnected: true,
    });
    renderProfileAt('/profile/other-9');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sam lee/i })).toBeInTheDocument();
    });
    expect(profileAPI.getUserProfile).toHaveBeenCalledWith('other-9');
    expect(profileAPI.getProfile).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /edit profile/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete account/i })).not.toBeInTheDocument();
  });

  it('uses getProfile when URL userId matches logged-in user', async () => {
    vi.mocked(profileAPI.getProfile).mockResolvedValue({ success: true, user: fullProfile });
    renderProfileAt('/profile/user-1');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /edit profile/i })).toBeInTheDocument();
    });
    expect(profileAPI.getProfile).toHaveBeenCalled();
    expect(profileAPI.getUserProfile).not.toHaveBeenCalled();
  });

  it('shows age instead of raw date of birth on own profile', async () => {
    vi.mocked(profileAPI.getProfile).mockResolvedValue({ success: true, user: fullProfile });
    renderProfileAt('/profile');
    const expectedAge = calculateAgeFromDateOfBirth(fullProfile.dateOfBirth);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /alex rivera/i })).toBeInTheDocument();
    });
    expect(screen.getByText(String(expectedAge))).toBeInTheDocument();
    expect(screen.queryByText('1990-06-15')).not.toBeInTheDocument();
    expect(screen.queryByText(/birthday/i)).not.toBeInTheDocument();
  });

  it('shows education level without graduation year on profile view', async () => {
    const profileWithEducation = {
      ...fullProfile,
      educationLevel: "Bachelor's Degree",
      graduationYear: 2020,
    };
    vi.mocked(profileAPI.getProfile).mockResolvedValue({ success: true, user: profileWithEducation });
    renderProfileAt('/profile');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^education$/i })).toBeInTheDocument();
    });
    expect(screen.getByText("Bachelor's Degree")).toBeInTheDocument();
    expect(screen.queryByText(/class of 2020/i)).not.toBeInTheDocument();
  });

  it('shows age instead of raw date of birth on another user profile', async () => {
    const userWithDob = { ...otherProfile, dateOfBirth: '1990-06-15' };
    vi.mocked(profileAPI.getUserProfile).mockResolvedValue({
      success: true,
      user: userWithDob,
      isConnected: true,
    });
    renderProfileAt('/profile/other-9');
    const expectedAge = calculateAgeFromDateOfBirth(userWithDob.dateOfBirth);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sam lee/i })).toBeInTheDocument();
    });
    expect(screen.getByText(String(expectedAge))).toBeInTheDocument();
    expect(screen.queryByText('1990-06-15')).not.toBeInTheDocument();
  });

  it('shows country flags for home and current country', async () => {
    vi.mocked(profileAPI.getProfile).mockResolvedValue({ success: true, user: fullProfile });
    const { container } = renderProfileAt('/profile');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /edit profile/i })).toBeInTheDocument();
    });
    expect(container.querySelector('.fi-ca')).toBeInTheDocument();
    expect(screen.getByText('ON, Canada')).toBeInTheDocument();
  });

  it('shows flags for legacy USA country values', async () => {
    vi.mocked(profileAPI.getUserProfile).mockResolvedValue({
      success: true,
      user: otherProfile,
      isConnected: true,
    });
    const { container } = renderProfileAt('/profile/other-9');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sam lee/i })).toBeInTheDocument();
    });
    expect(container.querySelectorAll('.fi-us').length).toBeGreaterThanOrEqual(1);
  });
});
