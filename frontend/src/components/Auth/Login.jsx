import React, { useState } from 'react';
import Header from '../../ui/Header';
import { FiMail, FiLock } from 'react-icons/fi';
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
      <div className="min-h-[calc(100dvh-110px)] flex items-center justify-center py-6 px-4">
        <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8">
          <div className="mb-6">
            <div className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-1">Авторизация</div>
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">Вход в StudNet</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Продолжите работу над проектами и исследованиями
            </p>
          </div>

          {infoMessage && (
            <div className="mb-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs">
              {infoMessage}
            </div>
          )}

          {displayError && (
            <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs">
              {displayError}
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Email</label>
              <div className="relative">
                <FiMail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                  placeholder="name@university.edu"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-violet-500 transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Пароль</label>
              <div className="relative">
                <FiLock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  placeholder="Введите пароль"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-violet-500 transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white font-semibold text-sm transition-colors"
            >
              {isLoading ? 'Выполняется вход...' : 'Войти'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-zinc-500">
            Нет учётной записи?{' '}
            <Link to="/registr" className="text-violet-600 dark:text-violet-400 font-medium hover:underline">
              Зарегистрироваться
            </Link>
          </p>
        </div>
      </div>
    </Header>
  );
}
