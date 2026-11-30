import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { createWorkspace } from '../../store/slices/projects';
import Header from '../../ui/Header';
import { FiX } from 'react-icons/fi';

export default function CreateWorkspace() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { projectId } = useParams();
  const { workspaceLoading, error } = useSelector((state) => state.projects);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    create_chat: true,
  });

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const result = await dispatch(createWorkspace({ projectId, workspaceData: formData }));
      if (result.meta.requestStatus === 'fulfilled') {
        navigate(`/projects/${projectId}`);
      }
    } catch (err) {
      console.error('Error creating workspace:', err);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 outline-none focus:border-violet-500 transition-colors';

  return (
    <Header>
      <div className="max-w-2xl mx-auto">
        <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-7">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-zinc-200 dark:border-zinc-800">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-0.5">Workspace</div>
              <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                Новое рабочее пространство
              </h1>
            </div>
            <button
              onClick={() => navigate(`/projects/${projectId}`)}
              className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
              aria-label="Закрыть"
            >
              <FiX size={19} />
            </button>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-sm">
              {typeof error === 'string' ? error : error.detail || 'Ошибка при создании рабочего пространства'}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Название рабочего пространства *
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                required
                className={inputCls}
                placeholder="Например: ML-эксперименты или Frontend"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Описание</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                rows={4}
                className={`${inputCls} resize-none`}
                placeholder="Цели и область ответственности этого направления..."
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                name="create_chat"
                checked={formData.create_chat}
                onChange={handleInputChange}
                className="rounded border-zinc-300 dark:border-zinc-700 text-violet-600 focus:ring-violet-500"
              />
              <span>Создать отдельный чат пространства</span>
            </label>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => navigate(`/projects/${projectId}`)}
                className="px-5 py-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-medium transition-colors"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={workspaceLoading}
                className="flex-1 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {workspaceLoading ? 'Создание...' : 'Создать пространство'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Header>
  );
}
