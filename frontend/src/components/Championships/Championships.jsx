import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../ui/Header';
import {
  FiAward,
  FiPlus,
  FiSearch,
  FiUsers,
  FiClock,
  FiX,
  FiPaperclip,
  FiCheckCircle,
} from 'react-icons/fi';
import { championshipsAPI, filesAPI, formatApiError } from '../../services/api';

const STATUS_BADGE = {
  active: { label: 'Идёт приём', cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  completed: { label: 'Завершён', cls: 'bg-blue-500/15 text-blue-600 dark:text-blue-400' },
  draft: { label: 'Черновик', cls: 'bg-gray-500/15 text-gray-600 dark:text-gray-400' },
  cancelled: { label: 'Отменён', cls: 'bg-red-500/15 text-red-500' },
};

function computePrizeDistribution(total, winners) {
  const n = Math.max(1, Number(winners) || 1);
  const amt = Math.max(0, Math.round(Number(total) || 0));
  if (amt === 0) return Array(n).fill(0);
  if (n === 1) return [amt];
  const weights =
    n === 2
      ? [60, 40]
      : n === 3
      ? [50, 30, 20]
      : Array.from({ length: n }, (_, i) => Math.max(1, n - i));
  const sumW = weights.reduce((a, b) => a + b, 0);
  const arr = weights.map((w) => Math.floor((amt * w) / sumW));
  arr[0] += amt - arr.reduce((a, b) => a + b, 0);
  return arr;
}

export default function Championships() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('all'); // all | active | completed | my
  const [search, setSearch] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create modal
  const [modalOpen, setModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    max_winners: 3,
    max_participants: 50,
    prize_amount: 100000,
    deadline: '',
  });

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let res;
      if (tab === 'my') {
        res = await championshipsAPI.getMyChampionships(null, 50, 0);
      } else {
        const params = { limit: 50, offset: 0 };
        if (tab === 'active' || tab === 'completed') params.status = tab;
        if (search.trim()) params.search = search.trim();
        res = await championshipsAPI.getChampionships(params);
      }
      const data = res.data;
      setItems(Array.isArray(data) ? data : data?.items || []);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [tab, search]);

  useEffect(() => {
    const timer = setTimeout(loadList, 200);
    return () => clearTimeout(timer);
  }, [loadList]);

  const handleUploadCaseFile = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setUploadingFile(true);
    try {
      for (const f of files) {
        const { data } = await filesAPI.uploadFile(f, 'championship_file');
        if (data?.file_id) {
          setUploadedFiles((prev) => [...prev, { id: data.file_id, name: data.original_filename || f.name }]);
        }
      }
    } catch (err) {
      setCreateError(formatApiError(err));
    } finally {
      setUploadingFile(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.deadline || creating) return;
    setCreating(true);
    setCreateError('');
    try {
      const winners = Math.max(1, Math.min(10, Number(form.max_winners) || 3));
      const prizeAmount = Math.max(0, Math.round(Number(form.prize_amount) || 0));
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        max_winners: winners,
        max_participants: Math.max(1, Number(form.max_participants) || 50),
        prize_amount: prizeAmount,
        prize_distribution: computePrizeDistribution(prizeAmount, winners),
        deadline: new Date(form.deadline).toISOString(),
        file_ids: uploadedFiles.map((f) => f.id),
      };
      const { data } = await championshipsAPI.createChampionship(payload);
      setModalOpen(false);
      setForm({ title: '', description: '', max_winners: 3, max_participants: 50, prize_amount: 100000, deadline: '' });
      setUploadedFiles([]);
      navigate(`/championships/${data.id}`);
    } catch (err) {
      setCreateError(formatApiError(err));
    } finally {
      setCreating(false);
    }
  };

  const getTimeLeft = (iso) => {
    if (!iso) return '—';
    const diff = new Date(iso).getTime() - Date.now();
    if (diff <= 0) return 'Дедлайн прошёл';
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    if (days > 0) return `Осталось ${days} дн. ${hours} ч.`;
    return `Осталось ${hours} ч.`;
  };

  return (
    <Header>
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Hero */}
        <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-br from-purple-700 via-indigo-700 to-fuchsia-700 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-xs font-semibold mb-3">
              <FiAward size={14} /> Студенческие хакатоны и кейс-чемпионаты
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold mb-2">Соревнуйтесь, решайте реальные кейсы и побеждайте</h1>
            <p className="text-sm sm:text-base text-purple-100">
              Отправляйте свои проекты из StudNet на хакатоны, соревнуйтесь с командами других вузов и пополняйте портфолио наградами.
            </p>
          </div>
          <button
            onClick={() => {
              setCreateError('');
              setModalOpen(true);
            }}
            className="shrink-0 flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white text-purple-700 hover:bg-purple-50 font-bold text-sm shadow-lg transition-all"
          >
            <FiPlus size={18} /> Организовать хакатон
          </button>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'all', label: 'Все' },
              { id: 'active', label: 'Активные' },
              { id: 'completed', label: 'Завершённые' },
              { id: 'my', label: 'Мои хакатоны' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                  tab === t.id
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-purple-500'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-72">
            <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск чемпионатов..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
            />
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-500 text-sm">{error}</div>
        )}

        {/* List */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-60 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 animate-pulse"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-14 text-center rounded-2xl bg-white dark:bg-gray-900/70 border border-gray-200 dark:border-gray-800">
            <FiAward className="mx-auto text-5xl text-purple-500/40 mb-3" />
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-1">Чемпионатов пока нет</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-5">
              Запустите первый студенческий хакатон или кейс-чемпионат прямо сейчас!
            </p>
            <button
              onClick={() => setModalOpen(true)}
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold"
            >
              Создать хакатон
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((c) => {
              const st = STATUS_BADGE[c.status] || STATUS_BADGE.active;
              return (
                <div
                  key={c.id}
                  onClick={() => navigate(`/championships/${c.id}`)}
                  className="group p-5 rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 hover:border-purple-500/70 hover:shadow-xl transition-all cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${st.cls}`}>{st.label}</span>
                      {c.prize_amount > 0 && (
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                          🏆 {Number(c.prize_amount).toLocaleString('ru-RU')} ₽
                        </span>
                      )}
                    </div>

                    <h3 className="text-lg font-bold text-gray-900 dark:text-white group-hover:text-purple-500 transition-colors line-clamp-2 mb-2">
                      {c.title}
                    </h3>
                    {c.description && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-3 mb-4">{c.description}</p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                    <span className="flex items-center gap-1.5">
                      <FiUsers size={13} className="text-purple-500" />
                      {c.solutions_count || 0} / {c.max_participants} решений
                    </span>
                    <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                      <FiClock size={12} /> {getTimeLeft(c.deadline)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CREATE CHAMPIONSHIP MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <FiAward className="text-purple-500" /> Организовать хакатон / чемпионат
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-gray-400">
                <FiX size={20} />
              </button>
            </div>

            {createError && (
              <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Название *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Например: StudNet AI Hackathon 2026"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Описание задачи и критерии оценки</label>
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Опишите кейс, требования к прототипу и критерии жюри..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Призовой фонд (₽)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.prize_amount}
                    onChange={(e) => setForm((p) => ({ ...p, prize_amount: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Победителей (1–10)</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={form.max_winners}
                    onChange={(e) => setForm((p) => ({ ...p, max_winners: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Макс. команд</label>
                  <input
                    type="number"
                    min={1}
                    value={form.max_participants}
                    onChange={(e) => setForm((p) => ({ ...p, max_participants: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Дедлайн подачи решений *</label>
                <input
                  type="datetime-local"
                  required
                  value={form.deadline}
                  onChange={(e) => setForm((p) => ({ ...p, deadline: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1.5">Материалы кейса (PDF, презентации)</label>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-xs font-medium cursor-pointer">
                  <FiPaperclip size={13} /> {uploadingFile ? 'Загрузка...' : 'Прикрепить файл'}
                  <input type="file" multiple className="hidden" onChange={handleUploadCaseFile} />
                </label>
                {uploadedFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {uploadedFiles.map((f) => (
                      <span
                        key={f.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-500/15 text-purple-600 dark:text-purple-300 text-xs"
                      >
                        <FiCheckCircle size={11} /> {f.name}
                        <button
                          type="button"
                          onClick={() => setUploadedFiles((prev) => prev.filter((x) => x.id !== f.id))}
                        >
                          <FiX size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-sm"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={creating || uploadingFile}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold"
                >
                  {creating ? 'Публикация...' : 'Опубликовать'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Header>
  );
}
