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
      <div className="min-h-[calc(100vh-140px)] flex items-center justify-center py-6 px-4">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-7 sm:p-8 shadow-xl">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white mb-1">Код подтверждения</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Введите 6-значный код, отправленный на <strong className="text-gray-800 dark:text-gray-200">{email}</strong>
            </p>
          </div>

          {info && (
            <div className="mb-4 p-3 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-600 dark:text-purple-300 text-xs text-center">
              {info}
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs text-center">
              {error}
            </div>
          )}

          <div className="flex justify-between gap-2 mb-6" onPaste={handlePaste}>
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
                className="w-12 h-12 text-center bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white text-xl font-bold outline-none focus:border-purple-500"
              />
            ))}
          </div>

          <button
            onClick={() => handleSubmit(code.join(''))}
            disabled={submitting || !code.every((d) => d !== '')}
            className="w-full py-3 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white font-bold text-sm transition-all mb-4"
          >
            {submitting ? 'Проверка...' : 'Подтвердить'}
          </button>

          <div className="text-center text-xs text-gray-500">
            {!canResend ? (
              <span>
                Отправить повторно через <strong className="text-purple-500">{timeLeft}</strong> сек.
              </span>
            ) : (
              <button onClick={handleResendCode} className="text-purple-600 dark:text-purple-400 font-semibold hover:underline">
                Отправить код повторно
              </button>
            )}
          </div>
        </div>
      </div>
    </Header>
  );
}
