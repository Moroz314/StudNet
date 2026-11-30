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

  const medals = ['🥇', '🥈', '🥉'];

  return (
    <Header>
      <div className="max-w-6xl mx-auto space-y-6">
        <button
          onClick={() => navigate('/championships')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-purple-600 dark:text-purple-400 hover:underline"
        >
          <FiArrowLeft /> Все хакатоны и чемпионаты
        </button>

        {/* Main Hero Card */}
        <div className="rounded-3xl p-6 sm:p-8 bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 shadow-lg space-y-5">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-xs font-bold px-3 py-1 rounded-full ${
                    champ.status === 'active'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                  }`}
                >
                  {champ.status === 'active' ? 'Активен' : champ.status === 'completed' ? 'Завершён' : champ.status}
                </span>
                {champ.prize_amount > 0 && (
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    🏆 Призовой фонд: {Number(champ.prize_amount).toLocaleString('ru-RU')} ₽
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white">{champ.title}</h1>
              {champ.creator && (
                <p className="text-xs text-gray-500">
                  Организатор: {[champ.creator.name, champ.creator.lastname].filter(Boolean).join(' ') || champ.creator.username}
                </p>
              )}
            </div>

            {isOrganizer && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleToggleStatus}
                  className="px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-purple-600 hover:text-white text-xs font-semibold transition-colors"
                >
                  {champ.status === 'active' ? 'Завершить приём' : 'Открыть снова'}
                </button>
                <button
                  onClick={handleDelete}
                  className="p-2 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-colors"
                  title="Удалить чемпионат"
                >
                  <FiTrash2 size={15} />
                </button>
              </div>
            )}
          </div>

          {champ.description && (
            <p className="text-sm sm:text-base text-gray-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed">
              {champ.description}
            </p>
          )}

          {/* Metrics strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/60">
              <div className="text-[11px] text-gray-500 mb-0.5 flex items-center gap-1">
                <FiClock size={12} /> Дедлайн
              </div>
              <div className="text-sm font-bold text-gray-900 dark:text-white">
                {new Date(champ.deadline).toLocaleDateString('ru-RU')}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/60">
              <div className="text-[11px] text-gray-500 mb-0.5 flex items-center gap-1">
                <FiUsers size={12} /> Решения
              </div>
              <div className="text-sm font-bold text-gray-900 dark:text-white">
                {solutions.length} / {champ.max_participants}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/60">
              <div className="text-[11px] text-gray-500 mb-0.5 flex items-center gap-1">
                <FiAward size={12} /> Призовых мест
              </div>
              <div className="text-sm font-bold text-gray-900 dark:text-white">{champ.max_winners}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/60">
              <div className="text-[11px] text-gray-500 mb-0.5">Распределение</div>
              <div className="text-xs font-bold text-amber-600 dark:text-amber-400 truncate">
                {(champ.prize_distribution || []).some((v) => v > 0)
                  ? champ.prize_distribution.map((v, i) => `${medals[i] || `#${i + 1}`} ${v.toLocaleString('ru-RU')}`).join(' • ')
                  : 'Дипломы и рейтинг'}
              </div>
            </div>
          </div>

          {/* Attached Case Files */}
          {Array.isArray(champ.files) && champ.files.length > 0 && (
            <div className="pt-3 border-t border-gray-200 dark:border-gray-800">
              <h4 className="text-xs font-bold uppercase text-gray-500 mb-2">Материалы кейса</h4>
              <div className="flex flex-wrap gap-2">
                {champ.files.map((f) => (
                  <a
                    key={f.id}
                    href={normalizeAssetUrl(f.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-300 text-xs font-semibold"
                  >
                    <FiDownload size={13} /> {f.original_filename}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {(actionMsg || actionErr) && (
          <div
            className={`p-3.5 rounded-2xl text-sm border ${
              actionErr
                ? 'bg-red-500/10 border-red-500/30 text-red-500'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {actionErr || actionMsg}
          </div>
        )}

        {/* Submit Solution Card */}
        {champ.status === 'active' && !isDeadlinePassed && (
          <form
            onSubmit={handleSubmitSolution}
            className="p-5 rounded-2xl bg-gradient-to-r from-purple-600/10 via-indigo-600/10 to-fuchsia-600/10 border border-purple-500/30 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
          >
            <div className="flex-1">
              <div className="text-sm font-bold text-gray-900 dark:text-white mb-1">Подать проект как решение</div>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                required
                className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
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
              className="sm:mt-5 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white text-sm font-semibold flex items-center justify-center gap-2 shrink-0"
            >
              <FiSend size={14} /> {submitting ? 'Отправка...' : 'Отправить решение'}
            </button>
          </form>
        )}

        {/* Solutions Leaderboard */}
        <div className="p-6 rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              Поданные решения ({solutions.length})
            </h3>
            {isOrganizer && solutions.length > 0 && champ.status !== 'completed' && winnerIds.length > 0 && (
              <button
                onClick={handleConfirmWinners}
                disabled={selectingWinners}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 shadow"
              >
                <FiAward size={14} /> Объявить победителей ({winnerIds.length}/{champ.max_winners})
              </button>
            )}
          </div>

          {solutions.length === 0 ? (
            <p className="text-sm text-gray-500 py-6 text-center">Решений пока нет. Станьте первой командой!</p>
          ) : (
            <div className="space-y-3">
              {solutions.map((sol) => {
                const pickedIdx = winnerIds.indexOf(sol.id);
                const isWinner = sol.status === 'winner' || sol.place != null;
                return (
                  <div
                    key={sol.id}
                    className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 transition-all ${
                      isWinner
                        ? 'bg-amber-500/10 border-amber-500/40'
                        : pickedIdx !== -1
                        ? 'bg-purple-500/10 border-purple-500'
                        : 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {sol.place && (
                        <span className="text-2xl shrink-0">{medals[sol.place - 1] || `#${sol.place}`}</span>
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-gray-900 dark:text-white truncate">
                          {sol.project_name || `Проект ${String(sol.project_id).slice(0, 8)}`}
                        </div>
                        <div className="text-xs text-gray-500">
                          Автор: {sol.submitter_name || `ID ${sol.submitted_by}`} •{' '}
                          {sol.created_at ? new Date(sol.created_at).toLocaleDateString('ru-RU') : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => navigate(`/feed/projects/${sol.project_id}`)}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:border-purple-500 flex items-center gap-1"
                      >
                        Смотреть <FiExternalLink size={11} />
                      </button>

                      {isOrganizer && champ.status !== 'completed' && (
                        <button
                          onClick={() => toggleWinnerSelection(sol.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors ${
                            pickedIdx !== -1
                              ? 'bg-amber-500 text-white'
                              : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-amber-500/20'
                          }`}
                        >
                          <FiCheck size={12} />
                          {pickedIdx !== -1 ? `Место #${pickedIdx + 1}` : 'В победители'}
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
