import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Header from '../../ui/Header';
import {
  FiArrowLeft,
  FiAward,
  FiClock,
  FiUsers,
  FiDownload,
  FiSend,
  FiTrash2,
  FiCheck,
  FiExternalLink,
} from 'react-icons/fi';
import { championshipsAPI, projectsAPI, normalizeAssetUrl, formatApiError } from '../../services/api';

export default function ChampionshipDetail() {
  const { championshipId } = useParams();
  const navigate = useNavigate();
  const { profile } = useSelector((state) => state.profile);
  const myUserId = profile?.user_id || profile?.id;

  const [champ, setChamp] = useState(null);
  const [solutions, setSolutions] = useState([]);
  const [myProjects, setMyProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Submit solution state
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  // Select winners state (for organizer)
  const [winnerIds, setWinnerIds] = useState([]);
  const [selectingWinners, setSelectingWinners] = useState(false);

  const loadData = useCallback(async () => {
    if (!championshipId) return;
    setLoading(true);
    setError('');
    try {
      const [cRes, sRes, pRes] = await Promise.allSettled([
        championshipsAPI.getChampionship(championshipId),
        championshipsAPI.getSolutions(championshipId),
        projectsAPI.getProjects({ limit: 50 }),
      ]);
      if (cRes.status === 'fulfilled') {
        setChamp(cRes.value.data);
      } else {
        throw cRes.reason;
      }
      if (sRes.status === 'fulfilled') {
        const raw = sRes.value.data;
        setSolutions(Array.isArray(raw) ? raw : raw?.items || []);
      }
      if (pRes.status === 'fulfilled') {
        setMyProjects(Array.isArray(pRes.value.data) ? pRes.value.data : []);
      }
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [championshipId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isOrganizer = champ && myUserId && String(champ.created_by) === String(myUserId);
  const isDeadlinePassed = champ?.deadline ? new Date(champ.deadline) <= new Date() : false;

  const handleSubmitSolution = async (e) => {
    e.preventDefault();
    if (!selectedProjectId || submitting) return;
    setSubmitting(true);
    setActionErr('');
    setActionMsg('');
    try {
      await championshipsAPI.submitSolution(championshipId, selectedProjectId);
      setActionMsg('Ваше решение успешно отправлено на чемпионат!');
      setSelectedProjectId('');
      await loadData();
    } catch (err) {
      setActionErr(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleWinnerSelection = (solId) => {
    setWinnerIds((prev) => {
      if (prev.includes(solId)) return prev.filter((id) => id !== solId);
      if (prev.length >= (champ?.max_winners || 3)) return prev;
      return [...prev, solId];
    });
  };

  const handleConfirmWinners = async () => {
    if (!winnerIds.length || selectingWinners) return;
    if (!window.confirm('Зафиксировать выбранных победителей и завершить чемпионат?')) return;
    setSelectingWinners(true);
    setActionErr('');
    try {
      await championshipsAPI.selectWinners(championshipId, winnerIds);
      setActionMsg('Победители объявлены!');
      setWinnerIds([]);
      await loadData();
    } catch (err) {
      setActionErr(formatApiError(err));
    } finally {
      setSelectingWinners(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!champ) return;
    const nextStatus = champ.status === 'active' ? 'completed' : 'active';
    try {
      await championshipsAPI.updateChampionship(championshipId, { status: nextStatus });
      await loadData();
    } catch (err) {
      setActionErr(formatApiError(err));
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Удалить чемпионат навсегда?')) return;
    try {
      await championshipsAPI.deleteChampionship(championshipId);
      navigate('/championships');
    } catch (err) {
      setActionErr(formatApiError(err));
    }
  };

  if (loading) {
    return (
      <Header>
        <div className="py-16 text-center text-gray-400">Загрузка чемпионата...</div>
      </Header>
    );
  }

  if (error || !champ) {
    return (
      <Header>
        <div className="max-w-lg mx-auto py-16 text-center">
          <p className="text-red-500 mb-4">{error || 'Чемпионат не найден'}</p>
          <button
            onClick={() => navigate('/championships')}
            className="px-5 py-2.5 rounded-xl bg-purple-600 text-white text-sm font-semibold"
          >
            Назад к хакатонам
          </button>
        </div>
      </Header>
    );
  }

  return (
    <Header>
      <div className="max-w-5xl mx-auto space-y-5">
        <button
          onClick={() => navigate('/championships')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <FiArrowLeft size={14} /> Все хакатоны
        </button>

        {/* Main Card */}
        <div className="rounded-xl p-5 sm:p-7 bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 space-y-5">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-xs font-medium px-2.5 py-0.5 rounded-md ${
                    champ.status === 'active'
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25'
                      : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  {champ.status === 'active' ? 'Активен' : champ.status === 'completed' ? 'Завершён' : champ.status}
                </span>
                {champ.prize_amount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold tabular-nums px-2.5 py-0.5 rounded-md bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20">
                    <FiAward size={12} /> Призовой фонд: {Number(champ.prize_amount).toLocaleString('ru-RU')} ₽
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100">{champ.title}</h1>
              {champ.creator && (
                <p className="text-xs text-zinc-500">
                  Организатор:{' '}
                  {[champ.creator.name, champ.creator.lastname].filter(Boolean).join(' ') || champ.creator.username}
                </p>
              )}
            </div>

            {isOrganizer && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleToggleStatus}
                  className="px-3.5 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors"
                >
                  {champ.status === 'active' ? 'Завершить приём' : 'Открыть снова'}
                </button>
                <button
                  onClick={handleDelete}
                  className="p-2 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-colors"
                  title="Удалить чемпионат"
                >
                  <FiTrash2 size={15} />
                </button>
              </div>
            )}
          </div>

          {champ.description && (
            <p className="text-sm text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
              {champ.description}
            </p>
          )}

          {/* Metrics strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800">
              <div className="text-[11px] text-zinc-500 mb-0.5 flex items-center gap-1">
                <FiClock size={12} /> Дедлайн
              </div>
              <div className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {new Date(champ.deadline).toLocaleDateString('ru-RU')}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800">
              <div className="text-[11px] text-zinc-500 mb-0.5 flex items-center gap-1">
                <FiUsers size={12} /> Решения
              </div>
              <div className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {solutions.length} / {champ.max_participants}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800">
              <div className="text-[11px] text-zinc-500 mb-0.5 flex items-center gap-1">
                <FiAward size={12} /> Призовых мест
              </div>
              <div className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {champ.max_winners}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800">
              <div className="text-[11px] text-zinc-500 mb-0.5">Распределение</div>
              <div className="text-xs font-mono tabular-nums text-zinc-800 dark:text-zinc-200 truncate">
                {(champ.prize_distribution || []).some((v) => v > 0)
                  ? champ.prize_distribution.map((v, i) => `#${i + 1}: ${v.toLocaleString('ru-RU')}`).join(' · ')
                  : 'Дипломы и рейтинг'}
              </div>
            </div>
          </div>

          {Array.isArray(champ.files) && champ.files.length > 0 && (
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <h4 className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 mb-2">Материалы кейса</h4>
              <div className="flex flex-wrap gap-2">
                {champ.files.map((f) => (
                  <a
                    key={f.id}
                    href={normalizeAssetUrl(f.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500 text-zinc-800 dark:text-zinc-200 text-xs font-medium"
                  >
                    <FiDownload size={12} /> {f.original_filename}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {(actionMsg || actionErr) && (
          <div
            className={`p-3.5 rounded-lg text-sm border ${
              actionErr
                ? 'bg-red-500/10 border-red-500/25 text-red-500'
                : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {actionErr || actionMsg}
          </div>
        )}

        {/* Submit Solution Card */}
        {champ.status === 'active' && !isDeadlinePassed && (
          <form
            onSubmit={handleSubmitSolution}
            className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#111114] border border-violet-500/35 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
          >
            <div className="flex-1">
              <label className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-1.5">
                Подать проект как решение
              </label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                required
                className="w-full px-3.5 py-2 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-violet-500"
              >
                <option value="">Выберите ваш проект...</option>
                {myProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={!selectedProjectId || submitting}
              className="px-4 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shrink-0"
            >
              <FiSend size={13} /> {submitting ? 'Отправка...' : 'Отправить решение'}
            </button>
          </form>
        )}

        {/* Solutions Leaderboard */}
        <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Поданные решения ({solutions.length})
            </h3>
            {isOrganizer && solutions.length > 0 && champ.status !== 'completed' && winnerIds.length > 0 && (
              <button
                onClick={handleConfirmWinners}
                disabled={selectingWinners}
                className="px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <FiAward size={13} /> Объявить победителей ({winnerIds.length}/{champ.max_winners})
              </button>
            )}
          </div>

          {solutions.length === 0 ? (
            <p className="text-xs text-zinc-500 py-6 text-center">Решений пока нет.</p>
          ) : (
            <div className="space-y-2.5">
              {solutions.map((sol) => {
                const pickedIdx = winnerIds.indexOf(sol.id);
                const isWinner = sol.status === 'winner' || sol.place != null;
                return (
                  <div
                    key={sol.id}
                    className={`p-4 rounded-lg border flex flex-wrap items-center justify-between gap-3 transition-colors ${
                      isWinner
                        ? 'bg-violet-500/5 border-violet-500/40'
                        : pickedIdx !== -1
                        ? 'bg-violet-500/10 border-violet-500'
                        : 'bg-zinc-50 dark:bg-[#18181b] border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {sol.place && (
                        <span className="w-8 h-8 rounded-lg bg-violet-600 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                          #{sol.place}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                          {sol.project_name || `Проект ${String(sol.project_id).slice(0, 8)}`}
                        </div>
                        <div className="text-xs text-zinc-500 tabular-nums">
                          Автор: {sol.submitter_name || `ID ${sol.submitted_by}`} ·{' '}
                          {sol.created_at ? new Date(sol.created_at).toLocaleDateString('ru-RU') : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => navigate(`/feed/projects/${sol.project_id}`)}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-violet-500 flex items-center gap-1"
                      >
                        Открыть <FiExternalLink size={11} />
                      </button>

                      {isOrganizer && champ.status !== 'completed' && (
                        <button
                          onClick={() => toggleWinnerSelection(sol.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors ${
                            pickedIdx !== -1
                              ? 'bg-violet-600 text-white'
                              : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-violet-500/15'
                          }`}
                        >
                          <FiCheck size={12} />
                          {pickedIdx !== -1 ? `Место #${pickedIdx + 1}` : 'Выбрать'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Header>
  );
}
