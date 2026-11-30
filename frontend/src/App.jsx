import { useEffect, useRef } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import Main from './components/Main';
import Profile from './components/Profile';
import Registration from './components/Auth/registration/Registration';
import Registr_code from './components/Auth/registration/Registr_code';
import Registration_profile from './components/Auth/registration/Registration_profile';
import Login from './components/Auth/Login';
import Chats from './components/Chats/ChatsMain';
import AddChat from './components/Chats/AddChat';
import FAQ from './components/FAQ';
import Friends from './components/Friends';
import Notifications from './components/Notifications';
import { ProtectedRoute } from './components/Auth/ProtectedRoute';
import NoAuth from './components/NoAuth.jsx';
import { fetchProfile } from './store/slices/profile.js';
import { fetchChats } from './store/slices/chatSlice.js';
import { logout } from './store/slices/auth.js';
import { useGlobalWebSocket } from './hooks/useWebSocket';
import { isAuthTokenError, clearAuthSession } from './services/api';
import PMenu from './components/Projects/Proj_menu/PMenu.jsx';
import CreateProject from './components/Projects/CreateProject.jsx';
import ProjectDetail from './components/Projects/ProjectDetail.jsx';
import CreateWorkspace from './components/Projects/CreateWorkspace.jsx';
import WorkspaceDetail from './components/Projects/WorkspaceDetail.jsx';
import ProjectsFeed from './components/Feed/ProjectsFeed.jsx';
import FeedProjectDetails from './components/Feed/FeedProjectDetails.jsx';
import PublishToFeed from './components/Projects/PublishToFeed.jsx';
import UserProfile from './components/UserProfile.jsx';
import AnnouncementsFeed from './components/Feed/AnnouncementsFeed.jsx';
import AnnouncementDetail from './components/Projects/AnnouncementDetail.jsx';
import Championships from './components/Championships/Championships.jsx';
import ChampionshipDetail from './components/Championships/ChampionshipDetail.jsx';

function App() {
  const dispatch = useDispatch();
  const location = useLocation();
  const { profile, isLoading } = useSelector((state) => state.profile);
  const authToken = useSelector((state) => state.auth.token);
  const token = authToken || localStorage.getItem('token') || localStorage.getItem('access_token');
  const userId = profile?.user_id || profile?.id || null;

  const loadedTokenRef = useRef(null);
  const loadedChatsForUserRef = useRef(null);

  // Single global WebSocket lifecycle for the entire app (chats, presence, typing, notifications, Workspace Studio)
  useGlobalWebSocket(token && userId ? userId : null);

  // Load personal profile once per token
  useEffect(() => {
    if (!token) {
      loadedTokenRef.current = null;
      return;
    }
    if (profile || isLoading || loadedTokenRef.current === token) return;
    if (location.pathname === '/registr_profile') return;

    loadedTokenRef.current = token;
    dispatch(fetchProfile())
      .unwrap()
      .catch((error) => {
        if (isAuthTokenError(error)) {
          clearAuthSession();
          dispatch(logout());
        }
      });
  }, [dispatch, token, profile, isLoading, location.pathname]);

  // Preload chats once user is authenticated so sidebar unread badge stays live everywhere
  useEffect(() => {
    if (!token || !userId) {
      loadedChatsForUserRef.current = null;
      return;
    }
    if (loadedChatsForUserRef.current === userId) return;
    loadedChatsForUserRef.current = userId;
    dispatch(fetchChats());
  }, [dispatch, token, userId]);

  const isAuthenticated = Boolean(token && userId);

  return (
    <Routes>
      {/* Публичные маршруты */}
      <Route path="/auth" element={<NoAuth />} />
      <Route path="/login" element={<Login />} />
      <Route path="/registr" element={<Registration />} />
      <Route path="/register" element={<Navigate to="/registr" replace />} />
      <Route path="/registr_code" element={<Registr_code />} />
      <Route path="/registr_profile" element={<Registration_profile />} />

      {/* Защищённые маршруты */}
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<Main />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/user_profile/:userId?" element={<UserProfile />} />
        <Route path="/user/:userId" element={<UserProfile />} />
        <Route path="/chats" element={<Chats />} />
        <Route path="/add_chat" element={<AddChat />} />
        <Route path="/projects" element={<PMenu />} />
        <Route path="/projects/create" element={<CreateProject />} />
        <Route path="/projects/:projectId" element={<ProjectDetail />} />
        <Route path="/projects/:projectId/workspaces/create" element={<CreateWorkspace />} />
        <Route path="/projects/:projectId/workspaces/:workspaceId" element={<WorkspaceDetail />} />
        <Route path="/projects/:projectId/publish-feed" element={<PublishToFeed />} />
        <Route path="/projects/:projectId/announcements/:announcementId" element={<AnnouncementDetail />} />
        <Route path="/feed" element={<ProjectsFeed />} />
        <Route path="/feed/projects/:projectId" element={<FeedProjectDetails />} />
        <Route path="/announcements" element={<AnnouncementsFeed />} />
        <Route path="/announcements/:announcementId" element={<AnnouncementDetail />} />
        <Route path="/championships" element={<Championships />} />
        <Route path="/championships/:championshipId" element={<ChampionshipDetail />} />
        <Route path="/friends" element={<Friends />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/faq" element={<FAQ />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to={isAuthenticated ? '/' : '/auth'} replace />} />
    </Routes>
  );
}

export default App;
