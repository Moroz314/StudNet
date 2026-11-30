import { useEffect, useState, useRef } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { websocketService } from '../../services/websocket';
import { fetchProfile } from '../../store/slices/profile';
import { logout } from '../../store/slices/auth';
import { isAuthTokenError, clearAuthSession, isProfileMissingError } from '../../services/api';

const PUBLIC_ROUTES = ['/auth', '/login', '/registr', '/registr_code', '/registr_profile'];

export const ProtectedRoute = () => {
  const location = useLocation();
  const dispatch = useDispatch();
  const { profile, isLoading } = useSelector((state) => state.profile);
  const authToken = useSelector((state) => state.auth.token);
  const token = authToken || localStorage.getItem('token') || localStorage.getItem('access_token');

  const [status, setStatus] = useState('checking'); // checking | ready | token_error | profile_missing | network_error
  const checkedForTokenRef = useRef(null);

  useEffect(() => {
    if (!token) {
      setStatus('ready');
      return;
    }
    if (profile) {
      setStatus('ready');
      return;
    }
    if (checkedForTokenRef.current === token) {
      return;
    }
    if (isLoading) return;

    let isMounted = true;
    checkedForTokenRef.current = token;

    dispatch(fetchProfile())
      .unwrap()
      .then(() => {
        if (isMounted) setStatus('ready');
      })
      .catch((err) => {
        if (!isMounted) return;
        if (isAuthTokenError(err)) {
          clearAuthSession();
          dispatch(logout());
          websocketService.disconnect();
          setStatus('token_error');
        } else if (isProfileMissingError(err)) {
          // Keep valid JWT token and redirect to complete profile setup!
          setStatus('profile_missing');
        } else {
          setStatus('network_error');
        }
      });

    return () => {
      isMounted = false;
    };
  }, [dispatch, token, profile, isLoading]);

  if (PUBLIC_ROUTES.includes(location.pathname)) {
    return <Outlet />;
  }

  if (!token) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  if (status === 'token_error') {
    return (
      <Navigate
        to="/login"
        state={{ from: location, message: 'Сессия истекла. Пожалуйста, войдите снова.' }}
        replace
      />
    );
  }

  if (status === 'profile_missing') {
    return <Navigate to="/registr_profile" state={{ from: location }} replace />;
  }

  if (!profile && (status === 'checking' || isLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-[#080a12]">
        <div className="text-center">
          <div className="w-11 h-11 rounded-full border-2 border-purple-600 border-t-transparent animate-spin mx-auto mb-3" />
          <p className="text-sm text-gray-500 dark:text-gray-400">Загрузка StudNet...</p>
        </div>
      </div>
    );
  }

  if (!profile && status === 'network_error') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-[#080a12] p-4">
        <div className="max-w-sm w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-center shadow-xl">
          <div className="text-3xl mb-2">⚠️</div>
          <h3 className="font-bold text-gray-900 dark:text-white mb-1">Нет связи с сервером</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
            Не удалось загрузить профиль. Проверьте подключение и попробуйте ещё раз.
          </p>
          <button
            onClick={() => {
              checkedForTokenRef.current = null;
              setStatus('checking');
            }}
            className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold"
          >
            Повторить
          </button>
        </div>
      </div>
    );
  }

  return <Outlet />;
};
