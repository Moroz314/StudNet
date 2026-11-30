import React, { useState } from 'react';
import Header from '../../ui/Header';
import { FaEnvelope, FaLock } from 'react-icons/fa';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchAuth, clearError, selectAuthError, selectAuthLoading } from '../../store/slices/auth';
import { fetchProfile } from '../../store/slices/profile';
import { formatApiError, isProfileMissingError } from '../../services/api';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();

  const authError = useSelector(selectAuthError);
  const isLoading = useSelector(selectAuthLoading);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');

  const infoMessage = location.state?.message || '';

  async function handleSubmit(e) {
    e.preventDefault();
    setLocalError('');
    dispatch(clearError());

    if (!email.trim() || !password) {
      setLocalError('Пожалуйста, заполните email и пароль');
      return;
    }

    try {
      const data = await dispatch(fetchAuth({ email: email.trim(), password })).unwrap();
      if (!data?.access_token) {
        setLocalError('Сервер не вернул токен доступа');
        return;
      }
      try {
        await dispatch(fetchProfile()).unwrap();
        navigate('/');
      } catch (profErr) {
        if (isProfileMissingError(profErr)) {
          navigate('/registr_profile');
        } else {
          navigate('/');
        }
      }
    } catch (err) {
      setLocalError(formatApiError(err, 'Неверный email или пароль'));
    }
  }

  const displayError = localError || (authError ? formatApiError(authError, 'Неверные учётные данные') : '');

  return (
    <Header>
      <div className="min-h-[calc(100vh-140px)] flex items-center justify-center py-6 px-4">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-7 sm:p-8 shadow-xl">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white mb-1">Вход в StudNet</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">Войдите, чтобы продолжить работу над проектами</p>
          </div>

          {infoMessage && (
            <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-xs text-center">
              {infoMessage}
            </div>
          )}

          {displayError && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs text-center">
              {displayError}
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">Email *</label>
              <div className="relative">
                <FaEnvelope className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                  placeholder="email@example.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">Пароль *</label>
              <div className="relative">
                <FaLock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  placeholder="Введите пароль"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-sm shadow-lg shadow-purple-500/20 transition-all"
            >
              {isLoading ? 'Вход...' : 'Войти'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-gray-500">
            Ещё нет аккаунта?{' '}
            <Link to="/registr" className="text-purple-600 dark:text-purple-400 font-semibold hover:underline">
              Зарегистрироваться
            </Link>
          </p>
        </div>
      </div>
    </Header>
  );
}
