# KinMeet - Connect with Your Homeland Community Abroad

KinMeet is a social networking application that connects people from the same home country who are living in another country. It helps expatriates find friendship, networking opportunities, and support from people who share their cultural background.

## 🌟 Features

### Core MVP Features

1. **Signup & Profile Setup**
   - Multi-step registration process
   - Profile includes: First name, last name (hidden until connected), home country, current location (province/state + country)
   - Languages spoken, personal interests, and what you're looking for (Friendship, Networking, Support)

2. **Matching & Discovery**
   - Discover people from your home country living in the same destination country
   - View profile cards with essential information
   - Meet or Pass on potential connections

3. **Connection Requests**
   - Silent Meet request system
   - Accept or ignore requests
   - Last names revealed only after connection acceptance

4. **Connections & Chat**
   - View full profiles of connected users
   - 1-to-1 text messaging
   - Real-time conversation updates

5. **Community Guidelines & Safety**
   - Privacy-first approach (no city-level details)
   - Block and report functionality
   - Respectful and inclusive community standards

## 🛠️ Tech Stack

### Back-end
- **Node.js** with **Express**
- **TypeScript**
- **MongoDB** with **Mongoose**
- **JWT** for authentication
- **bcryptjs** for password hashing
- **Zod** for request validation
- **Socket.io** for real-time chat
- **Cloudinary** for profile images

### Front-end
- **React 19** with **TypeScript**
- **Vite** for build tooling
- **React Router** for navigation
- **Tailwind CSS** (v4 via PostCSS) for styling
- **Axios** for API calls
- **Socket.io** client for real-time updates

### Mobile
- **Expo** (SDK 58) with **React Native** and **TypeScript**
- **React Navigation** for native stacks and tabs
- **NativeWind** (Tailwind) for styling
- **Axios** for API calls
- **expo-secure-store** for the session
- **Socket.io** client for real-time updates (not connected on launch yet)

iOS is the first release target. The Android package is already set in `mobile/app.config.ts`.

## 📋 Prerequisites

- **Node.js 22** (managed via `.nvmrc` — see below)
- **npm** (ships with Node)
- **MongoDB** (local installation or MongoDB Atlas account)
- **nvm** ([Node Version Manager](https://github.com/nvm-sh/nvm)) — recommended for managing Node versions

## 🚀 Getting Started

New contributors should read **[Contributor onboarding](onboard.md)** for team workflow, CI expectations, and **`npm ci` vs `npm install`**.

### 1. Clone the Repository

```bash
git clone <repo-url>
cd Kinmeet
```

### 2. Set the Correct Node Version

The repo includes an `.nvmrc` file pinned to Node 22. Run:

```bash
nvm install   # first time only — installs the version from .nvmrc
nvm use        # switches to the correct version
```

Verify with `node -v` — it should show `v22.x.x`.

### 3. Set Up the Back-end

```bash
cd back-end
npm ci
```

(Use `npm install` when you are adding or changing dependencies; see [onboard.md](onboard.md).)

Create a `back-end/.env` file:

```env
PORT=8080
MONGODB_URI=mongodb://localhost:27017/kinmeet
JWT_SECRET=your_super_secret_jwt_key_change_this_in_production
WEB_APP_URL=http://localhost:5173
ADMIN_PASS_KEY=replace_with_15+_admin_password

CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
# Optional: Cloudinary upload notifications for chat media (must be publicly reachable)
# CLOUDINARY_NOTIFICATION_URL=https://api.example.com/api/chat/attachments/upload-notification
```

> `ADMIN_PASS_KEY` is required at backend startup. It must be at least 15 characters and must not be blank or whitespace-only. The configured value is used as-is (not trimmed). Do not commit real values.

> For MongoDB Atlas, replace `MONGODB_URI` with your Atlas connection string.

### 4. Set Up the Front-end

```bash
cd ../front-end
npm ci
```

(Use `npm install` when you are adding or changing dependencies; see [onboard.md](onboard.md).)

Create a `front-end/.env` file (optional):

```env
VITE_API_URL=http://localhost:8080/api
```

### Mobile app (iOS first)

```bash
cd mobile
npm ci
```

Copy `mobile/.env.example` to `mobile/.env`:

```env
EXPO_PUBLIC_API_URL=http://localhost:8080/api
```

On an iPhone, install Expo Go and follow [mobile/README.md](mobile/README.md). `npm start` serves the JavaScript bundle. Set `EXPO_PUBLIC_API_URL` to the LAN address Metro prints (`exp://<lan-ip>:8081`), on port 8080, then restart Metro. `localhost` on the phone is the phone. `npm run ios` opens the Simulator. The Android emulator uses `http://10.0.2.2:8080/api`.

### 5. Start MongoDB

If using a local installation:

```bash
sudo systemctl start mongod
```

To run MongoDB in **Docker** instead, see [onboard.md](onboard.md) (Local MongoDB with Docker).

If using MongoDB Atlas, ensure your connection string is set in `back-end/.env`.

### 6. Run the Application

Open two terminals (both from the repo root):

**Terminal 1 — Back-end:**

```bash
cd back-end
npm run dev
```

Runs on `http://localhost:8080`

**Terminal 2 — Front-end:**

```bash
cd front-end
npm run dev
```

Runs on `http://localhost:5173`

### 7. Open the App

Navigate to `http://localhost:5173` in your browser.

## 🧪 Testing

### Back-end Tests (Vitest + Supertest)

```bash
cd back-end
npm test              # single run
npm run test:watch    # watch mode
npm run test:coverage # with coverage report
```

Uses an in-memory MongoDB instance — no running database required.

### Front-end Tests (Vitest + React Testing Library)

```bash
cd front-end
npm test              # single run
npm run test:watch    # watch mode
npm run test:coverage # with coverage report
```

### Mobile Tests (Jest + React Native Testing Library)

```bash
cd mobile
npm test              # single run
npm run test:watch    # watch mode
npm run typecheck
```

### E2E Tests (Playwright)

Requires a running MongoDB instance on `localhost:27017`.

```bash
cd front-end
npx playwright install --with-deps chromium   # first time only
npx playwright test                            # headless
npx playwright test --ui                       # interactive UI mode
```

Playwright starts both the back-end and front-end servers automatically via `playwright.config.ts`.

### CI/CD

Tests run automatically via GitHub Actions:

- **CI workflow** (`.github/workflows/ci.yml`) — on pushes to `main` and on pull requests targeting `main`: TypeScript check (`tsc --noEmit`), unit tests, and a production **front-end build**
- **E2E workflow** (`.github/workflows/e2e.yml`) — Playwright tests with a MongoDB service container: on **pull requests targeting `main`** (so you can require **E2E / e2e-tests** before merge), on **push to `main`** (post-merge), and on pushes to any extra branch listed in that file.

## 📱 Usage

### Creating an Account

1. Click "Sign up" on the login page
2. **Step 1:** Enter your email and password
3. **Step 2:** Enter your profile information (name, home country, current location)
4. **Step 3:** Add languages, interests, and what you're looking for
5. Complete signup and you'll be redirected to the Discover page

### Discovering People

1. Navigate to the **Discover** page
2. View profiles of people from your home country
3. Click **Meet** to send a connection request
4. Click **Pass** to skip to the next profile

### Managing Connection Requests

1. Navigate to the **Requests** page
2. View pending Meet requests from other users
3. **Accept** to form a connection (last names will be revealed)
4. **Ignore** to decline the request silently

### Chatting with Connections

1. Navigate to the **Connections** page
2. Click **Send Message** on a connection
3. Start chatting in the 1-to-1 conversation

### Viewing Your Profile

1. Click your avatar in the top navigation
2. Select **My Profile** from the dropdown
3. View your profile information and community guidelines

## 🗂️ Project Structure

```
Kinmeet/
├── .github/workflows/   # CI (ci.yml) and E2E (e2e.yml)
├── back-end/
│   ├── src/
│   │   ├── __tests__/        # Vitest tests (routes, services, socket)
│   │   ├── config/           # env, CORS
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── socket/           # Socket.io server
│   │   └── app.ts            # Express + HTTP server entry
│   ├── package.json
│   └── tsconfig.json
│
├── front-end/
│   ├── e2e/                  # Playwright specs
│   ├── src/
│   │   ├── components/       # auth, chat, common, connections, matching, profile, dashboard
│   │   ├── contexts/         # Auth, Socket
│   │   ├── constants/
│   │   ├── services/         # API + socket client
│   │   ├── types/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── postcss.config.js     # Tailwind v4 (@tailwindcss/postcss)
│   ├── playwright.config.ts
│   └── vite.config.ts
│
├── onboard.md           # Contributor onboarding
└── README.md
```

## 🔌 API Endpoints

### Authentication
- `POST /api/auth/register` - Register a new user (`username` optional; one is generated when blank)
- `POST /api/auth/check-email` - Check whether an email is already registered
- `POST /api/auth/check-username` - Check whether a username is available (case-insensitive; rate-limited per IP). Returns `{ available, username }` with the lowercase form
- `POST /api/auth/login` - Login user
- `POST /api/auth/logout` - Logout user

### Profile
- `GET /api/profile/me` - Get current user's profile
- `GET /api/profile/:userId` - Get user profile by ID
- `PUT /api/profile/me` - Update current user's profile
- `DELETE /api/profile/me` - Delete current user's account
- `POST /api/profile/photo` - Upload profile photo (multipart)
- `DELETE /api/profile/photo` - Remove profile photo

### Matching
- `GET /api/matching` - Get potential matches. When there are none, `emptyState` says why: `community_growing` (no one else shares your home and current country) or `all_caught_up` (you've seen everyone who does)
- `POST /api/matching/meet` - Send a Meet request
- `POST /api/matching/pass` - Pass on a user (`{ userId }`); passed users are not shown again

### Notifications
- `POST /api/notifications/devices` / `DELETE /api/notifications/devices` - Register or remove this browser for push
- `GET /api/notifications/preferences` - "New people nearby" alert settings: `{ newPeopleNearby: { email, push } }` (both off by default)
- `PATCH /api/notifications/preferences` - Change one or both channels; only the channels sent are saved. Turning push on needs a registered device (409 otherwise)

**New people nearby alerts:** when someone joins your group (same home and current country), you get an email and/or push straight away, on the channels you turned on. After that, one 6-hour cooldown covers both channels; people who join during it are sent together as one "N new people" alert. Alerts never name the person or say exactly where they live, and open Discover. Email is sent through Resend (`RESEND_API_KEY`, `EMAIL_FROM`; in development also `ENABLE_DEVELOPMENT_EMAIL=true`), push through Firebase.

### Connections
- `GET /api/connections` - Get all connections
- `GET /api/connections/requests` - Get pending connection requests
- `POST /api/connections/requests/:requestId/accept` - Accept a connection request
- `POST /api/connections/requests/:requestId/ignore` - Ignore a connection request

### Chat
- `GET /api/chat/conversations` - Get all conversations
- `GET /api/chat/conversations/:userId` - Get conversation with a user (media includes signed viewing URLs)
- `POST /api/chat/messages` - Send a message: text, an image (optional caption), or a voice message
- `POST /api/chat/messages/read` - Mark messages as read
- `POST /api/chat/attachments/sign` - Get a one-file upload pass (`kind: image | voice`); the browser then uploads straight to Cloudinary and sends the message with Cloudinary's receipt
- `POST /api/chat/attachments/upload-notification` - Called by Cloudinary (signed), not the app: confirms each upload's real size and duration

**Chat media flow:** the server never handles the file. It signs a pass for one private (`authenticated`) file; the browser uploads to Cloudinary and forwards the signed receipt with the message; the server verifies the receipt and returns signed viewing links. Limits: images up to 5 MB (resized to 2048 px before upload), voice messages up to 2 minutes.

### Settings
- `PATCH /api/settings/email` - Change email (requires current password)
- `PATCH /api/settings/username` - Change username
- `PATCH /api/settings/password` - Change password (requires current password)
- `POST /api/settings/account/deactivate` - Deactivate the account (requires current password); signs out every device
- `POST /api/settings/account/reactivate` - Reactivate a deactivated account

### Block/Report
- `POST /api/block/block` - Block a user
- `DELETE /api/block/unblock/:userId` - Unblock a user
- `GET /api/block/blocked` - Get blocked users
- `POST /api/block/report` - Report a user

## 🔒 Security Features

- Password hashing with bcryptjs
- JWT-based authentication with server-side revocation: each token carries the user's `tokenVersion`, and incrementing it (on account deactivation) signs out every device
- Protected API routes
- Per-user token bucket on protected routes (60 tokens, 1 per second, shared, in-process)
- Push-device unregister does not consume that quota
- CORS configuration
- Privacy-first design (no city-level location sharing)

## 🎨 Design Principles

- **Modern UI/UX**: Clean, intuitive interface with Tailwind CSS
- **Mobile-Responsive**: Works seamlessly on all devices
- **Accessibility**: Proper ARIA labels and keyboard navigation
- **Privacy-Focused**: Minimal data exposure, graduated information disclosure

## 🚧 Future Enhancements

- Group conversations
- Events and meetups
- Email notifications
- Multi-language support
- In-app reporting dashboard

## 📝 License

Copyright (c) 2025 frank-skyblue. All rights reserved.

This project is proprietary. No license is granted to use, copy, modify, or distribute it without prior written permission from the copyright holder. See [LICENSE](LICENSE).

## 🤝 Contributing

Contributions, issues, and feature requests are welcome. Start with **[onboard.md](onboard.md)** for branching, reviews, CI, and testing expectations.

## 👥 Support

For support, please open an issue in the repository.

---

**Built with ❤️ for connecting expatriate communities worldwide**
