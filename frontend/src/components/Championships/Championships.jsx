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
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Editorial Scientific Competitions Header */}
        <div className="rounded-xl p-5 sm:p-6 bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="max-w-2xl space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-zinc-500">
              <FiAward size={13} className="text-violet-600 dark:text-violet-400" /> Академические хакатоны и кейс-чемпионаты
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              Хакатоны и конкурсы проектов
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
              Подавайте исследовательские и инженерные проекты из StudNet на межуниверситетские соревнования и грантовые треки.
            </p>
          </div>
          <button
            onClick={() => {
              setCreateError('');
              setModalOpen(true);
            }}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white font-semibold text-xs sm:text-sm transition-colors self-start md:self-auto"
          >
            <FiPlus size={16} /> Организовать хакатон
          </button>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { id: 'all', label: 'Все' },
              { id: 'active', label: 'Активные' },
              { id: 'completed', label: 'Завершённые' },
              { id: 'my', label: 'Мои' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  tab === t.id
                    ? 'bg-violet-600 text-white'
                    : 'bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-72">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск чемпионатов..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 outline-none focus:border-violet-500"
            />
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/25 text-red-500 text-sm">{error}</div>
        )}

        {/* List */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-56 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 animate-pulse"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800">
            <FiAward className="mx-auto text-3xl text-zinc-400 mb-3" />
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-1">Чемпионатов пока нет</h3>
            <p className="text-xs text-zinc-500 mb-4">
              Опубликуйте первый университетский хакатон или научный конкурс.
            </p>
            <button
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold"
            >
              Создать хакатон
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((c) => {
              const st = STATUS_BADGE[c.status] || STATUS_BADGE.active;
              return (
                <div
                  key={c.id}
                  onClick={() => navigate(`/championships/${c.id}`)}
                  className="group p-5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 transition-colors cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${st.cls}`}>{st.label}</span>
                      {c.prize_amount > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold tabular-nums px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200">
                          <FiAward size={12} className="text-violet-600 dark:text-violet-400" />
                          {Number(c.prize_amount).toLocaleString('ru-RU')} ₽
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors line-clamp-2 mb-2">
                      {c.title}
                    </h3>
                    {c.description && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-3 mb-4 leading-relaxed">
                        {c.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-xs text-zinc-500 tabular-nums">
                    <span className="flex items-center gap-1.5">
                      <FiUsers size={13} />
                      {c.solutions_count || 0} / {c.max_participants}
                    </span>
                    <span className="flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300">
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
