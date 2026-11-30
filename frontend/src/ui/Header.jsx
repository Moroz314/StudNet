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
  FiPlus,
  FiUser,
  FiArrowRight,
} from 'react-icons/fi';
import { useTheme } from '../hooks/useTheme';
import { selectIsAuth } from '../store/slices/auth';
import { normalizeAssetUrl, projectsAPI, relationshipsAPI, searchAPI } from '../services/api';

const NAV_ITEMS = [
  { to: '/', label: 'Главная', icon: FiHome, exact: true },
  { to: '/feed', label: 'Лента проектов', icon: FiCompass },
  { to: '/projects', label: 'Проекты', icon: FiFolder },
  { to: '/chats', label: 'Сообщения', icon: FiMessageCircle, badgeKey: 'chats' },
  { to: '/championships', label: 'Хакатоны', icon: FiAward },
  { to: '/announcements', label: 'Вакансии', icon: FiBriefcase },
  { to: '/friends', label: 'Контакты', icon: FiUsers },
  { to: '/faq', label: 'Справка', icon: FiHelpCircle },
];

const MOBILE_TAB_ITEMS = [
  { to: '/', label: 'Главная', icon: FiHome, exact: true },
  { to: '/projects', label: 'Проекты', icon: FiFolder },
  { to: '/chats', label: 'Чаты', icon: FiMessageCircle, badgeKey: 'chats' },
  { to: '/feed', label: 'Лента', icon: FiCompass },
];

export default function Header({ children, noPadding = false, hideMobileBottomNav = false }) {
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

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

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
    if (!isAuth) return;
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
  }, [isAuth]);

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
          setPaletteUsers(Array.isArray(raw) ? raw : raw?.profiles || raw?.items || raw?.users || []);
        }
      } finally {
        setPaletteLoading(false);
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [paletteQuery, paletteOpen]);

  const isActivePath = (item) => {
    if (item.exact) return location.pathname === item.to;
    return location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
  };

  const filteredNavForPalette = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    const extra = [
      { to: '/projects/create', label: 'Создать новый проект', icon: FiPlus },
      { to: '/profile', label: 'Мой профиль', icon: FiUser },
    ];
    const all = [...NAV_ITEMS, ...extra];
    if (!q) return all;
    return all.filter((i) => i.label.toLowerCase().includes(q));
  }, [paletteQuery]);

  const showMobileBottomBar = isAuth && !hideMobileBottomNav;

  return (
    <div className="flex h-[100dvh] relative overflow-hidden bg-[#f7f7f9] dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100">
      {/* Mobile Slide-Over Drawer (Authenticated) */}
      {isAuth && isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="w-72 max-w-[84vw] bg-white dark:bg-[#111114] border-r border-zinc-200 dark:border-zinc-800 flex flex-col p-4 shadow-xl">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <Link
                to="/"
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex items-center gap-2.5"
              >
                <img src={logo} alt="StudNet" className="w-8 h-8 rounded-lg object-contain" />
                <div className="leading-tight">
                  <span className="font-brand text-base tracking-wide text-zinc-900 dark:text-zinc-100 block">
                    StudNet
                  </span>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    Research &amp; Labs
                  </span>
                </div>
              </Link>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                aria-label="Закрыть меню"
              >
                <FiX size={18} />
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
                    className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-violet-600 text-white'
                        : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon size={17} />
                      {item.label}
                    </span>
                    {badge > 0 && (
                      <span
                        className={`text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-full ${
                          active ? 'bg-white/20 text-white' : 'bg-violet-600 text-white'
                        }`}
                      >
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </Link>
                );
              })}

              <div className="pt-3 mt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-1">
                <Link
                  to="/projects/create"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-500/10 hover:bg-violet-100 dark:hover:bg-violet-500/15"
                >
                  <FiPlus size={17} />
                  Новый проект
                </Link>
                <Link
                  to="/profile"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <FiUser size={17} />
                  Профиль
                </Link>
              </div>
            </nav>

            <div className="pt-3 mt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-xs text-zinc-500">Тема оформления</span>
              <button
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {theme === 'dark' ? <FiSun size={14} /> : <FiMoon size={14} />}
                {theme === 'dark' ? 'Светлая' : 'Тёмная'}
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/50 backdrop-blur-[1px]" onClick={() => setIsMobileMenuOpen(false)} />
        </div>
      )}

      {/* Desktop Left Navigation Rail (Authenticated Only) */}
      {isAuth && (
        <aside className="fixed top-0 left-0 w-[64px] h-screen bg-white dark:bg-[#0d0d10] border-r border-zinc-200 dark:border-zinc-800 hidden md:flex flex-col items-center py-3 z-40">
          <Link
            to="/"
            title="StudNet — Главная"
            className="w-10 h-10 rounded-lg flex items-center justify-center mb-4 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors"
          >
            <img src={logo} alt="StudNet" className="w-8 h-8 object-contain rounded-md" />
          </Link>

          <nav className="flex-1 flex flex-col items-center gap-1.5 overflow-y-auto w-full px-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActivePath(item);
              const badge = item.badgeKey === 'chats' ? totalUnreadChats : 0;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={`relative w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                    active
                      ? 'bg-violet-600 text-white'
                      : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon size={19} />
                  {badge > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-600 text-white text-[10px] font-semibold tabular-nums flex items-center justify-center ring-2 ring-white dark:ring-[#0d0d10]">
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
            className="mt-2 w-10 h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:border-violet-500 hover:text-violet-600 dark:hover:text-violet-400 text-zinc-600 dark:text-zinc-300 flex items-center justify-center transition-colors"
          >
            <FiPlus size={18} />
          </Link>
        </aside>
      )}

      {/* Main Column */}
      <div className={`flex-1 flex flex-col ${isAuth ? 'md:ml-[64px]' : ''} ml-0 min-w-0 overflow-hidden`}>
        {/* Top Header Bar */}
        <header
          className={`fixed top-0 left-0 right-0 z-30 h-[56px] bg-white/95 dark:bg-[#0d0d10]/95 backdrop-blur-sm border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between px-3 sm:px-5 ${
            isAuth ? 'md:ml-[64px] md:w-[calc(100%-64px)]' : 'w-full'
          }`}
        >
          {/* Left */}
          <div className="flex items-center gap-2.5 min-w-0">
            {isAuth ? (
              <>
                <button
                  onClick={() => setIsMobileMenuOpen(true)}
                  className="md:hidden p-2 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  aria-label="Открыть навигацию"
                >
                  <FiMenu size={19} />
                </button>

                <Link to="/" className="md:hidden flex items-center gap-2 shrink-0">
                  <img src={logo} alt="StudNet" className="w-6 h-6 rounded object-contain" />
                  <span className="font-brand text-sm text-zinc-900 dark:text-zinc-100">StudNet</span>
                </Link>

                <button
                  onClick={() => setPaletteOpen(true)}
                  className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 text-xs sm:text-sm transition-colors w-auto sm:w-64 md:w-80"
                >
                  <FiSearch size={14} className="shrink-0" />
                  <span className="hidden sm:inline truncate flex-1 text-left">Поиск проектов, людей, разделов...</span>
                  <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-500">
                    Ctrl K
                  </kbd>
                </button>
              </>
            ) : (
              <Link to="/auth" className="flex items-center gap-2.5 shrink-0">
                <img src={logo} alt="StudNet" className="w-7 h-7 rounded-md object-contain" />
                <span className="font-brand text-base tracking-wide text-zinc-900 dark:text-zinc-100">StudNet</span>
              </Link>
            )}
          </div>

          {/* Right */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={toggleTheme}
              data-testid="theme-toggle"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 transition-colors"
              title={theme === 'dark' ? 'Переключить на светлую тему' : 'Переключить на тёмную тему'}
              aria-label={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            >
              {theme === 'dark' ? <FiSun size={17} /> : <FiMoon size={17} />}
            </button>

            {isAuth && (
              <Link
                to="/notifications"
                title="Уведомления"
                className="relative w-9 h-9 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <FiBell size={17} />
                {notifCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-violet-600 text-white text-[10px] font-semibold tabular-nums flex items-center justify-center ring-2 ring-white dark:ring-[#0d0d10]">
                    {notifCount > 99 ? '99+' : notifCount}
                  </span>
                )}
              </Link>
            )}

            {isAuth ? (
              <Link
                to="/profile"
                className="flex items-center gap-2 pl-1.5 pr-1.5 py-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors"
              >
                {fullName && (
                  <div className="hidden sm:flex flex-col text-right max-w-[140px]">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate leading-tight">
                      {fullName}
                    </span>
                    {username && <span className="text-[11px] text-zinc-500 truncate leading-tight">@{username}</span>}
                  </div>
                )}
                <div className="w-8 h-8 rounded-lg bg-violet-600 text-white text-xs font-semibold flex items-center justify-center overflow-hidden shrink-0">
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
                  className="px-3 py-1.5 text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors"
                >
                  Войти
                </Link>
                <Link
                  to="/registr"
                  className="px-3 py-1.5 text-xs sm:text-sm font-medium bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors"
                >
                  Регистрация
                </Link>
              </div>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main
          className={`flex-1 mt-[56px] min-h-0 overflow-x-hidden overflow-y-auto ${
            noPadding
              ? showMobileBottomBar
                ? 'pb-16 md:pb-0'
                : ''
              : showMobileBottomBar
                ? 'p-3 sm:p-5 md:p-6 pb-20 md:pb-6'
                : 'p-3 sm:p-5 md:p-6'
          }`}
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Thumb-friendly navigation for phones) */}
      {showMobileBottomBar && (
        <nav
          aria-label="Мобильная навигация"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 dark:bg-[#0d0d10]/95 backdrop-blur-sm border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-5 px-1"
        >
          {MOBILE_TAB_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActivePath(item);
            const badge = item.badgeKey === 'chats' ? totalUnreadChats : 0;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active ? 'text-violet-600 dark:text-violet-400' : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <span className="relative">
                  <Icon size={20} />
                  {badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-violet-600 text-white text-[9px] font-semibold tabular-nums flex items-center justify-center">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
          >
            <FiMenu size={20} />
            <span>Ещё</span>
          </button>
        </nav>
      )}

      {/* GLOBAL COMMAND PALETTE (Ctrl+K) */}
      {isAuth && paletteOpen && (
        <div
          onClick={() => setPaletteOpen(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-start justify-center pt-[10vh] p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <FiSearch className="text-zinc-400 shrink-0" size={16} />
              <input
                ref={paletteInputRef}
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Перейти в раздел, найти проект или исследователя..."
                className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 outline-none placeholder-zinc-400"
              />
              <button onClick={() => setPaletteOpen(false)} className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200">
                <FiX size={17} />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
              {filteredNavForPalette.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                    Навигация
                  </div>
                  {filteredNavForPalette.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.to}
                        onClick={() => {
                          setPaletteOpen(false);
                          navigate(item.to);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 text-left text-sm text-zinc-800 dark:text-zinc-200 transition-colors"
                      >
                        <Icon className="text-zinc-500 dark:text-zinc-400" size={15} />
                        <span className="font-medium">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {paletteProjects.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                    Проекты
                  </div>
                  {paletteProjects.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setPaletteOpen(false);
                        navigate(`/projects/${p.id}`);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 text-left"
                    >
                      <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">{p.name}</span>
                      <span className="inline-flex items-center gap-1 text-xs text-zinc-400 shrink-0">
                        Проект <FiArrowRight size={12} />
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {paletteUsers.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                    Участники
                  </div>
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
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 text-left"
                      >
                        <div>
                          <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{uname}</div>
                          {u.username && <div className="text-xs text-zinc-500">@{u.username}</div>}
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs text-violet-600 dark:text-violet-400">
                          Профиль <FiArrowRight size={12} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {paletteLoading && <div className="py-4 text-center text-xs text-zinc-400">Поиск...</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
