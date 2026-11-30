import React, { useState } from 'react';
import Header from '../../../ui/Header';
import { FaEnvelope, FaLock } from 'react-icons/fa';
import { authAPI, formatApiError } from '../../../services/api';
import { Link, useNavigate } from 'react-router-dom';

export default function Registration() {
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password || !confirmPassword) {
      setError('Пожалуйста, заполните все поля');
      return;
    }
    if (password.length < 6) {
      setError('Пароль должен содержать минимум 6 символов');
      return;
    }
    if (password !== confirmPassword) {
      setError('Пароли не совпадают');
      return;
    }

    setLoading(true);
    try {
      const cleanEmail = email.trim();
      const response = await authAPI.register({ email: cleanEmail, password });
      sessionStorage.setItem('studnet_reg_email', cleanEmail);
      navigate('/registr_code', {
        state: {
          email: cleanEmail,
          password,
          devNotice: response?.data?.message || '',
        },
      });
    } catch (err) {
      setError(formatApiError(err, 'Не удалось отправить код подтверждения'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Header>
      <div className="min-h-[calc(100dvh-110px)] flex items-center justify-center py-6 px-4">
        <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8">
          <div className="mb-6">
            <div className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-1">Новый аккаунт</div>
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">Регистрация в StudNet</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">Создайте профиль исследователя или разработчика</p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs">
              {error}
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Email</label>
              <div className="relative">
                <FaEnvelope className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 text-sm" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  placeholder="name@university.edu"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-violet-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Пароль (от 6 символов)</label>
              <div className="relative">
                <FaLock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 text-sm" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  placeholder="Придумайте пароль"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-violet-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Подтверждение пароля</label>
              <div className="relative">
                <FaLock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 text-sm" />
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={loading}
                  placeholder="Повторите пароль"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-violet-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white font-semibold text-sm transition-colors"
            >
              {loading ? 'Отправка кода...' : 'Продолжить'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-zinc-500">
            Уже есть аккаунт?{' '}
            <Link to="/login" className="text-violet-600 dark:text-violet-400 font-medium hover:underline">
              Войти
            </Link>
          </p>
        </div>
      </div>
    </Header>
  );
}
