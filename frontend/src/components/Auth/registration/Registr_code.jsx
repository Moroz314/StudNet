import React, { useState, useRef, useEffect } from 'react';
import Header from '../../../ui/Header';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { setAuthToken } from '../../../store/slices/auth';
import { authAPI, formatApiError } from '../../../services/api';

export default function Registr_code() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();

  const email = location.state?.email || sessionStorage.getItem('studnet_reg_email') || '';
  const savedPassword = location.state?.password || '';

  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [timeLeft, setTimeLeft] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState(location.state?.devNotice || '');
  const inputsRef = useRef([]);

  useEffect(() => {
    if (!email) {
      navigate('/registr', { replace: true });
    }
  }, [email, navigate]);

  useEffect(() => {
    if (timeLeft > 0) {
      const timer = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
      return () => clearTimeout(timer);
    }
    setCanResend(true);
  }, [timeLeft]);

  useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  const handleSubmit = async (fullCode) => {
    if (submitting || fullCode.length !== 6) return;
    setSubmitting(true);
    setError('');
    try {
      const response = await authAPI.register_code({ email, code: fullCode });
      if (response.data?.access_token) {
        dispatch(
          setAuthToken({
            token: response.data.access_token,
            user_id: response.data.user_id,
          })
        );
        sessionStorage.removeItem('studnet_reg_email');
        navigate('/registr_profile', { replace: true });
      } else {
        setError('Не удалось получить токен подтверждения');
      }
    } catch (err) {
      setError(formatApiError(err, 'Неверный код подтверждения. Попробуйте ещё раз.'));
      setCode(['', '', '', '', '', '']);
      inputsRef.current[0]?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (index, value) => {
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      const next = [...code];
      next[index] = '';
      setCode(next);
      return;
    }

    if (clean.length > 1) {
      const digits = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      digits.forEach((d, i) => {
        next[i] = d;
      });
      setCode(next);
      if (digits.length === 6) handleSubmit(next.join(''));
      else inputsRef.current[Math.min(5, digits.length)]?.focus();
      return;
    }

    const next = [...code];
    next[index] = clean;
    setCode(next);

    if (index < 5) inputsRef.current[index + 1]?.focus();
    if (next.every((d) => d !== '')) {
      handleSubmit(next.join(''));
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((d, i) => {
      next[i] = d;
    });
    setCode(next);
    if (pasted.length === 6) handleSubmit(pasted);
    else inputsRef.current[Math.min(5, pasted.length)]?.focus();
  };

  const handleResendCode = async () => {
    if (!savedPassword) {
      navigate('/registr');
      return;
    }
    setError('');
    try {
      await authAPI.register({ email, password: savedPassword });
      setTimeLeft(60);
      setCanResend(false);
      setInfo('Новый код отправлен на вашу почту');
    } catch (err) {
      setError(formatApiError(err, 'Не удалось отправить код повторно'));
    }
  };

  return (
    <Header>
      <div className="min-h-[calc(100dvh-110px)] flex items-center justify-center py-6 px-4">
        <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8">
          <div className="mb-6">
            <div className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-1">Подтверждение</div>
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">Код подтверждения</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Введите 6-значный код, отправленный на <strong className="text-zinc-800 dark:text-zinc-200">{email}</strong>
            </p>
          </div>

          {info && (
            <div className="mb-4 p-3 rounded-lg bg-violet-500/10 border border-violet-500/25 text-violet-700 dark:text-violet-300 text-xs text-center">
              {info}
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs text-center">
              {error}
            </div>
          )}

          <div className="grid grid-cols-6 gap-2 mb-6" onPaste={handlePaste}>
            {code.map((digit, index) => (
              <input
                key={index}
                ref={(el) => (inputsRef.current[index] = el)}
                type="text"
                inputMode="numeric"
                value={digit}
                disabled={submitting}
                onChange={(e) => handleChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                maxLength={6}
                className="w-full h-12 text-center bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 text-xl font-mono font-semibold outline-none focus:border-violet-500"
              />
            ))}
          </div>

          <button
            onClick={() => handleSubmit(code.join(''))}
            disabled={submitting || !code.every((d) => d !== '')}
            className="w-full py-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-40 text-white font-semibold text-sm transition-colors mb-4"
          >
            {submitting ? 'Проверка...' : 'Подтвердить'}
          </button>

          <div className="text-center text-xs text-zinc-500">
            {!canResend ? (
              <span>
                Отправить повторно через <strong className="text-violet-600 dark:text-violet-400 tabular-nums">{timeLeft}</strong> сек.
              </span>
            ) : (
              <button onClick={handleResendCode} className="text-violet-600 dark:text-violet-400 font-medium hover:underline">
                Отправить код повторно
              </button>
            )}
          </div>
        </div>
      </div>
    </Header>
  );
}
