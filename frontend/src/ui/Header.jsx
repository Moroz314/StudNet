import React, { useState, useEffect, useMemo, useRef } from 'react';
import logo from '../assets/image.png';
import { useSelector } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  FiHome,
  FiCompass,
  FiFolder,
  FiMessageCircle,
  FiUsers,
  FiBriefcase,
  FiHelpCircle,
  FiBell,
  FiSearch,
  FiSun,
  FiMoon,
  FiMenu,
  FiX,
  FiAward,
  FiPlusCircle,
} from 'react-icons/fi';
import { useTheme } from '../hooks/useTheme';
import { selectIsAuth } from '../store/slices/auth';
import { normalizeAssetUrl, projectsAPI, relationshipsAPI, searchAPI } from '../services/api';

const NAV_ITEMS = [
  { to: '/', label: 'Главная', icon: FiHome, exact: true },
  { to: '/feed', label: 'Лента проектов', icon: FiCompass },
  { to: '/projects', label: 'Мои проекты', icon: FiFolder },
  { to: '/chats', label: 'Мессенджер', icon: FiMessageCircle, badgeKey: 'chats' },
  { to: '/championships', label: 'Хакатоны', icon: FiAward },
  { to: '/announcements', label: 'Вакансии', icon: FiBriefcase },
  { to: '/friends', label: 'Друзья', icon: FiUsers },
  { to: '/faq', label: 'Помощь / FAQ', icon: FiHelpCircle },
];

export default function Header({ children, noPadding = false }) {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [avatarErr, setAvatarErr] = useState(false);
  const [notifCount, setNotifCount] = useState(0);

  // Ctrl+K Global Command Palette
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [paletteProjects, setPaletteProjects] = useState([]);
  const [paletteUsers, setPaletteUsers] = useState([]);
  const [paletteLoading, setPaletteLoading] = useState(false);
  const paletteInputRef = useRef(null);

  const isAuth = useSelector(selectIsAuth);
  const profile = useSelector((state) => state.profile.profile);
  const chats = useSelector((state) => state.chat.chats || []);

  const totalUnreadChats = useMemo(
    () => chats.reduce((sum, c) => sum + (Number(c.unread_count) || 0), 0),
    [chats]
  );

  const fullName = [profile?.name, profile?.lastname].filter(Boolean).join(' ') || profile?.username || '';
  const username = profile?.username || '';
  const avatar = normalizeAssetUrl(profile?.avatar_url || profile?.avatar_path || '');
  const initials = (fullName || 'SN').slice(0, 2).toUpperCase();

  useEffect(() => {
    setAvatarErr(false);
  }, [avatar]);

  // Fetch notification count (friend requests + project invitations)
  useEffect(() => {
    if (!isAuth) return;
    let mounted = true;
    const fetchCounts = async () => {
      const [frRes, invRes] = await Promise.allSettled([
        relationshipsAPI.getPendingRequests(0, 50),
        projectsAPI.getMyProjectInvitations('pending'),
      ]);
      if (!mounted) return;
      const frCount =
        frRes.status === 'fulfilled'
          ? (frRes.value.data?.incoming || frRes.value.data?.requests || []).length
          : 0;
      const invCount =
        invRes.status === 'fulfilled'
          ? (Array.isArray(invRes.value.data) ? invRes.value.data : invRes.value.data?.invitations || []).length
          : 0;
      setNotifCount(frCount + invCount);
    };
    fetchCounts();

    const onNotif = () => fetchCounts();
    window.addEventListener('studnet:notification', onNotif);
    return () => {
      mounted = false;
      window.removeEventListener('studnet:notification', onNotif);
    };
  }, [isAuth, location.pathname]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (paletteOpen) {
      setTimeout(() => paletteInputRef.current?.focus(), 40);
    } else {
      setPaletteQuery('');
      setPaletteProjects([]);
      setPaletteUsers([]);
    }
  }, [paletteOpen]);

  // Live search inside Command Palette
  useEffect(() => {
    if (!paletteOpen) return;
    const q = paletteQuery.trim();
    if (!q) {
      setPaletteProjects([]);
      setPaletteUsers([]);
      return;
    }
    const timer = setTimeout(async () => {
      setPaletteLoading(true);
      try {
        const [pRes, uRes] = await Promise.allSettled([
          projectsAPI.getProjects({ search: q, limit: 5 }),
          searchAPI.searchUsers(q, 1, 5),
        ]);
        if (pRes.status === 'fulfilled') {
          setPaletteProjects(Array.isArray(pRes.value.data) ? pRes.value.data : []);
        }
        if (uRes.status === 'fulfilled') {
          const raw = uRes.value.data;
          setPaletteUsers(Array.isArray(raw) ? raw : raw?.items || raw?.users || []);
        }
      } finally {
        setPaletteLoading(false);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [paletteQuery, paletteOpen]);

  const isActivePath = (item) => {
    if (item.exact) return location.pathname === item.to;
    return location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
  };

  const filteredNavForPalette = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    const extra = [{ to: '/projects/create', label: 'Создать новый проект', icon: FiPlusCircle }];
    const all = [...NAV_ITEMS, ...extra];
    if (!q) return all;
    return all.filter((i) => i.label.toLowerCase().includes(q));
  }, [paletteQuery]);

  return (
    <div className="flex h-screen relative overflow-hidden bg-gray-50 dark:bg-[#080a12] text-gray-900 dark:text-gray-100">
      {/* Mobile Left Drawer */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="w-64 max-w-[82vw] bg-white dark:bg-[#0d101c] border-r border-gray-200 dark:border-gray-800 flex flex-col p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-6 pb-3 border-b border-gray-200 dark:border-gray-800">
              <Link
                to="/"
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex items-center gap-2.5"
              >
                <img src={logo} alt="StudNet" className="w-9 h-9 rounded-xl object-contain" />
                <span className="font-brand text-lg tracking-wide text-gray-900 dark:text-white">StudNet</span>
              </Link>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-2 rounded-xl text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <FiX size={20} />
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isActivePath(item);
                const badge = item.badgeKey === 'chats' ? totalUnreadChats : 0;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                      active
                        ? 'bg-purple-600 text-white shadow-md shadow-purple-500/25'
                        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800/80'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon size={18} />
                      {item.label}
                    </span>
                    {badge > 0 && (
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          active ? 'bg-white text-purple-700' : 'bg-purple-600 text-white'
                        }`}
                      >
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex-1 bg-black/60 backdrop-blur-xs" onClick={() => setIsMobileMenuOpen(false)} />
        </div>
      )}

      {/* Desktop Left Sidebar */}
      <aside className="fixed top-0 left-0 w-[72px] h-screen bg-white dark:bg-[#0c0f1a] border-r border-gray-200 dark:border-gray-800/90 hidden md:flex flex-col items-center py-3.5 z-40">
        <Link
          to="/"
          title="StudNet — Главная"
          className="w-11 h-11 rounded-2xl flex items-center justify-center mb-5 hover:scale-105 transition-transform"
        >
          <img src={logo} alt="StudNet" className="w-10 h-10 object-contain rounded-xl" />
        </Link>

        <nav className="flex-1 flex flex-col items-center gap-2 overflow-y-auto w-full px-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActivePath(item);
            const badge = item.badgeKey === 'chats' ? totalUnreadChats : 0;
            return (
              <Link
                key={item.to}
                to={item.to}
                title={item.label}
                className={`relative w-12 h-12 rounded-2xl flex items-center justify-center transition-all group ${
                  active
                    ? 'bg-gradient-to-br from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/30'
                    : 'text-gray-500 dark:text-gray-400 hover:bg-purple-500/12 hover:text-purple-600 dark:hover:text-purple-400'
                }`}
              >
                <Icon size={21} />
                {badge > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#0c0f1a]">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <Link
          to="/projects/create"
          title="Создать проект"
          className="mt-2 w-11 h-11 rounded-2xl bg-purple-600/15 hover:bg-purple-600 text-purple-600 dark:text-purple-400 hover:text-white flex items-center justify-center transition-all"
        >
          <FiPlusCircle size={20} />
        </Link>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col md:ml-[72px] ml-0 min-w-0 overflow-hidden">
        {/* Top Header Bar */}
        <header className="fixed top-0 left-0 right-0 z-30 h-[64px] bg-white/90 dark:bg-[#0c0f1a]/90 backdrop-blur-md border-b border-gray-200 dark:border-gray-800/90 flex items-center justify-between px-3 sm:px-5 md:ml-[72px] md:w-[calc(100%-72px)]">
          {/* Left: Mobile Menu + Brand + Global Search Trigger */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
              aria-label="Меню"
            >
              <FiMenu size={21} />
            </button>

            <Link to="/" className="md:hidden flex items-center gap-2 shrink-0">
              <img src={logo} alt="StudNet" className="w-7 h-7 rounded-lg object-contain" />
              <span className="font-brand text-sm text-gray-900 dark:text-white">StudNet</span>
            </Link>

            {isAuth && (
              <button
                onClick={() => setPaletteOpen(true)}
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800/80 hover:bg-gray-200/80 dark:hover:bg-gray-800 border border-gray-200/80 dark:border-gray-700/70 text-gray-500 dark:text-gray-400 text-xs sm:text-sm transition-colors w-auto sm:w-64 md:w-80"
              >
                <FiSearch size={15} className="shrink-0" />
                <span className="hidden sm:inline truncate flex-1 text-left">Быстрый поиск...</span>
                <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-500">
                  Ctrl K
                </kbd>
              </button>
            )}
          </div>

          {/* Right: Quick links, Theme, Notifications, Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {isAuth && (
              <Link
                to="/championships"
                className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/12 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 transition-colors"
              >
                <FiAward size={14} /> Хакатоны
              </Link>
            )}

            <button
              onClick={toggleTheme}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            >
              {theme === 'dark' ? <FiSun size={18} className="text-amber-400" /> : <FiMoon size={18} className="text-indigo-600" />}
            </button>

            {isAuth && (
              <Link
                to="/notifications"
                title="Уведомления"
                className="relative w-9 h-9 rounded-xl flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              >
                <FiBell size={18} />
                {notifCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-purple-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#0c0f1a]">
                    {notifCount > 99 ? '99+' : notifCount}
                  </span>
                )}
              </Link>
            )}

            {isAuth ? (
              <Link
                to="/profile"
                className="flex items-center gap-2.5 pl-1.5 pr-2 py-1 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800/80 transition-colors"
              >
                {fullName && (
                  <div className="hidden sm:flex flex-col text-right max-w-[140px]">
                    <span className="text-xs font-bold text-gray-900 dark:text-white truncate">{fullName}</span>
                    {username && <span className="text-[11px] text-gray-500 truncate">@{username}</span>}
                  </div>
                )}
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white text-xs font-bold flex items-center justify-center overflow-hidden shrink-0 ring-2 ring-purple-500/20">
                  {avatar && !avatarErr ? (
                    <img
                      src={avatar}
                      alt={fullName}
                      onError={() => setAvatarErr(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </div>
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-3.5 py-1.5 text-sm font-semibold text-purple-600 dark:text-purple-400 hover:bg-purple-500/10 rounded-xl transition-colors"
                >
                  Войти
                </Link>
                <Link
                  to="/registr"
                  className="px-3.5 py-1.5 text-sm font-semibold bg-purple-600 hover:bg-purple-700 text-white rounded-xl transition-colors"
                >
                  Регистрация
                </Link>
              </div>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main
          className={`flex-1 mt-[64px] min-h-0 overflow-x-hidden overflow-y-auto ${
            noPadding ? '' : 'p-3 sm:p-5 md:p-6'
          }`}
        >
          {children}
        </main>
      </div>

      {/* GLOBAL COMMAND PALETTE (Ctrl+K) */}
      {paletteOpen && (
        <div
          onClick={() => setPaletteOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-[12vh] p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#111524] border border-gray-200 dark:border-gray-700 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-800">
              <FiSearch className="text-purple-500 shrink-0" size={18} />
              <input
                ref={paletteInputRef}
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Перейти в раздел, найти проект или человека..."
                className="flex-1 bg-transparent text-sm text-gray-900 dark:text-white outline-none placeholder-gray-400"
              />
              <button onClick={() => setPaletteOpen(false)} className="text-gray-400 hover:text-gray-600">
                <FiX size={18} />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
              {/* Navigation */}
              {filteredNavForPalette.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[11px] font-bold uppercase text-gray-400">Разделы</div>
                  {filteredNavForPalette.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.to}
                        onClick={() => {
                          setPaletteOpen(false);
                          navigate(item.to);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-purple-500/10 text-left text-sm text-gray-800 dark:text-gray-200 transition-colors"
                      >
                        <Icon className="text-purple-500" size={16} />
                        <span className="font-medium">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Projects search results */}
              {paletteProjects.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[11px] font-bold uppercase text-gray-400">Проекты</div>
                  {paletteProjects.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setPaletteOpen(false);
                        navigate(`/projects/${p.id}`);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-purple-500/10 text-left"
                    >
                      <span className="text-sm font-medium text-gray-900 dark:text-white truncate">{p.name}</span>
                      <span className="text-xs text-gray-400 shrink-0">Проект →</span>
                    </button>
                  ))}
                </div>
              )}

              {/* People search results */}
              {paletteUsers.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[11px] font-bold uppercase text-gray-400">Люди</div>
                  {paletteUsers.map((u) => {
                    const uid = u.user_id || u.id;
                    const uname = [u.name, u.lastname].filter(Boolean).join(' ') || u.username;
                    return (
                      <button
                        key={uid}
                        onClick={() => {
                          setPaletteOpen(false);
                          navigate(`/user_profile/${uid}`);
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-purple-500/10 text-left"
                      >
                        <div>
                          <div className="text-sm font-medium text-gray-900 dark:text-white">{uname}</div>
                          {u.username && <div className="text-xs text-gray-500">@{u.username}</div>}
                        </div>
                        <span className="text-xs text-purple-500">Профиль →</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {paletteLoading && (
                <div className="py-4 text-center text-xs text-gray-400">Поиск...</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
