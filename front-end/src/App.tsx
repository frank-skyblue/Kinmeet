import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ChatInboxProvider } from './contexts/ChatInboxProvider';
import { ConnectionRequestsProvider } from './contexts/ConnectionRequestsProvider';
import { SocketProvider } from './contexts/SocketContext';
import Login from './components/auth/Login';
import Signup from './components/auth/Signup';
import ForgotPassword from './components/auth/ForgotPassword';
import ResetPassword from './components/auth/ResetPassword';
import ReactivateAccount from './components/auth/ReactivateAccount';
import ProtectedRoute from './components/auth/ProtectedRoute';
import Layout from './components/dashboard/Layout';
import Discover from './components/matching/Discover';
import ConnectionsHub from './components/connections/ConnectionsHub';
import Chat from './components/chat/Chat';
import Profile from './components/profile/Profile';
import SettingsPrivacy from './components/settings/SettingsPrivacy';
import AccountSettings from './components/settings/AccountSettings';
import CommunitySafety from './components/settings/CommunitySafety';
import Support from './components/settings/Support';
import GiveFeedback from './components/settings/GiveFeedback';
import ContactSupport from './components/settings/ContactSupport';
import PrivacyManagement from './components/settings/PrivacyManagement';
import BlockedAccounts from './components/settings/BlockedAccounts';
import AdminPage from './components/admin/AdminPage';
import AppearanceSettings from './components/settings/ApperanceSettings';
import { ThemeProvider } from './contexts/ThemeProvider';
import NotificationSettings from './components/settings/NotificationSettings';
import PushNotifications from './components/settings/PushNotifications';
import EmailNotifications from './components/settings/EmailNotifications';

const UserProviders = () => (
  <AuthProvider>
		<ThemeProvider>
			<SocketProvider>
				<ChatInboxProvider>
					<ConnectionRequestsProvider>
						<Outlet />
					</ConnectionRequestsProvider>
				</ChatInboxProvider>
			</SocketProvider>
		</ThemeProvider>
  </AuthProvider>
);

const App = () => {
  return (
    <Router>
      <Routes>
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/reports" element={<AdminPage section="reports" />} />
        <Route element={<UserProviders />}>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/reactivate" element={<ReactivateAccount />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/discover" element={<Discover />} />
              <Route path="/connections" element={<ConnectionsHub />} />
              <Route
                path="/requests"
                element={<Navigate to="/connections?tab=requests" replace />}
              />
              <Route path="/profile" element={<Profile />} />
              <Route path="/profile/:userId" element={<Profile />} />
              <Route path="/settings" element={<SettingsPrivacy />} />
              <Route path="/settings/account" element={<AccountSettings />} />
							<Route path="/settings/appearance" element={<AppearanceSettings />} />
							<Route path="/settings/notifications" element={<NotificationSettings />} />
							<Route path="/settings/notifications/push" element={<PushNotifications />} />
							<Route path="/settings/notifications/email" element={<EmailNotifications />} />
              <Route path="/settings/community-safety" element={<CommunitySafety />} />
              <Route path="/settings/support" element={<Support />} />
              <Route path="/settings/support/contact" element={<ContactSupport />} />
              <Route path="/settings/support/feedback" element={<GiveFeedback />} />
              <Route path="/settings/privacy" element={<PrivacyManagement />} />
              <Route path="/settings/privacy/blocked-accounts" element={<BlockedAccounts />} />
              <Route path="/chat" element={<Chat />} />
              <Route path="/chat/:userId" element={<Chat />} />
            </Route>
          </Route>

          <Route path="/" element={<Navigate to="/discover" replace />} />
          <Route path="*" element={<Navigate to="/discover" replace />} />
        </Route>
      </Routes>
    </Router>
  );
};

export default App;
