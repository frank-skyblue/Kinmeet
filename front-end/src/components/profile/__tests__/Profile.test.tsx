import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render } from '@testing-library/react';
import Profile from '../Profile';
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
  profileAPI: {
    getProfile: vi.fn(),
    getUserProfileByUsername: vi.fn(),
  },
}));

vi.mock('../../../contexts/useAuth', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      username: 'alex',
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
          <Route path="/profile/:username" element={<Profile />} />
        </Routes>
      </MemoryRouter>
    </ThemeContext.Provider>,
  );

describe('Profile', () => {
  beforeEach(() => {
    vi.mocked(profileAPI.getProfile).mockReset();
    vi.mocked(profileAPI.getUserProfileByUsername).mockReset();
  });

  it('loads own profile at /profile and shows manage actions', async () => {
    vi.mocked(profileAPI.getProfile).mockResolvedValue({ success: true, user: fullProfile });
    renderProfileAt('/profile');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /edit profile/i })).toBeInTheDocument();
    });
    expect(profileAPI.getProfile).toHaveBeenCalled();
    expect(profileAPI.getUserProfileByUsername).not.toHaveBeenCalled();
  });

  it('loads another user at /profile/:username and hides edit/delete', async () => {
    vi.mocked(profileAPI.getUserProfileByUsername).mockResolvedValue({
      success: true,
      user: otherProfile,
      isConnected: true,
    });
    renderProfileAt('/profile/samlee');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sam lee/i })).toBeInTheDocument();
    });
    expect(profileAPI.getUserProfileByUsername).toHaveBeenCalledWith('samlee');
    expect(profileAPI.getProfile).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /edit profile/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete account/i })).not.toBeInTheDocument();
  });

  it('uses getProfile when the URL username is the logged-in user, in any case', async () => {
    vi.mocked(profileAPI.getProfile).mockResolvedValue({ success: true, user: fullProfile });
    renderProfileAt('/profile/Alex');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /edit profile/i })).toBeInTheDocument();
    });
    expect(profileAPI.getProfile).toHaveBeenCalled();
    expect(profileAPI.getUserProfileByUsername).not.toHaveBeenCalled();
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
    vi.mocked(profileAPI.getUserProfileByUsername).mockResolvedValue({
      success: true,
      user: userWithDob,
      isConnected: true,
    });
    renderProfileAt('/profile/samlee');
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
    vi.mocked(profileAPI.getUserProfileByUsername).mockResolvedValue({
      success: true,
      user: otherProfile,
      isConnected: true,
    });
    const { container } = renderProfileAt('/profile/samlee');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sam lee/i })).toBeInTheDocument();
    });
    expect(container.querySelectorAll('.fi-us').length).toBeGreaterThanOrEqual(1);
  });
});
