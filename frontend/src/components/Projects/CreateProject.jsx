import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { createProject } from '../../store/slices/projects';
import Header from '../../ui/Header';
import { FiX, FiPlus } from 'react-icons/fi';

const CATEGORY_OPTIONS = [
  { value: 'technology', label: 'Технологии и IT' },
  { value: 'science', label: 'Наука' },
  { value: 'mathematics', label: 'Математика' },
  { value: 'physics', label: 'Физика' },
  { value: 'chemistry', label: 'Химия' },
  { value: 'biology', label: 'Биология' },
  { value: 'medicine', label: 'Медицина' },
  { value: 'engineering', label: 'Инженерия' },
  { value: 'art', label: 'Искусство' },
  { value: 'design', label: 'Дизайн' },
  { value: 'music', label: 'Музыка' },
  { value: 'literature', label: 'Литература' },
  { value: 'linguistics', label: 'Лингвистика' },
  { value: 'history', label: 'История' },
  { value: 'philosophy', label: 'Философия' },
  { value: 'economics', label: 'Экономика' },
  { value: 'business', label: 'Бизнес' },
  { value: 'marketing', label: 'Маркетинг' },
  { value: 'education', label: 'Образование' },
  { value: 'environment', label: 'Экология' },
  { value: 'social', label: 'Социальные проекты' },
  { value: 'other', label: 'Другое' },
];

export default function CreateProject() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { createLoading, error } = useSelector((state) => state.projects);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    tags: [],
    create_chat: true,
    category: '',
  });
  const [newTag, setNewTag] = useState('');

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const addTag = () => {
    const cleaned = newTag.trim();
    if (cleaned && !formData.tags.includes(cleaned)) {
      setFormData((prev) => ({ ...prev, tags: [...prev.tags, cleaned] }));
      setNewTag('');
    }
  };

  const removeTag = (tagToRemove) => {
    setFormData((prev) => ({
      ...prev,
      tags: prev.tags.filter((tag) => tag !== tagToRemove),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const result = await dispatch(createProject(formData));
      if (result.meta.requestStatus === 'fulfilled') {
        navigate('/projects');
      }
    } catch (err) {
      console.error('Error creating project:', err);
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
              <div className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-0.5">Новый проект</div>
              <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100">Создание проекта</h1>
            </div>
            <button
              onClick={() => navigate('/projects')}
              className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
              aria-label="Закрыть"
            >
              <FiX size={19} />
            </button>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-sm">
              {typeof error === 'string' ? error : error.detail || 'Ошибка при создании проекта'}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Название проекта *
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                required
                className={inputCls}
                placeholder="Например: Нейросетевой классификатор ЭЭГ"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Направление / категория *
              </label>
              <select
                name="category"
                value={formData.category}
                onChange={handleInputChange}
                required
                className={inputCls}
              >
                <option value="" disabled>
                  Выберите категорию
                </option>
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Описание *
              </label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                required
                rows={4}
                className={`${inputCls} resize-none`}
                placeholder="Опишите цель исследования, стек технологий и ожидаемые результаты..."
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Ключевые слова и теги
              </label>
              <div className="flex gap-2 mb-2.5">
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  className={inputCls}
                  placeholder="Добавить тег (Enter)..."
                />
                <button
                  type="button"
                  onClick={addTag}
                  className="px-3.5 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 text-sm font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <FiPlus size={15} />
                  <span className="hidden sm:inline">Добавить</span>
                </button>
              </div>
              {formData.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {formData.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20 text-xs font-medium"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        className="hover:text-zinc-900 dark:hover:text-white"
                      >
                        <FiX size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-1">
              <label className="flex items-center gap-2.5 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  name="create_chat"
                  checked={formData.create_chat}
                  onChange={handleInputChange}
                  className="rounded border-zinc-300 dark:border-zinc-700 text-violet-600 focus:ring-violet-500"
                />
                <span>Создать командный чат для проекта</span>
              </label>
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => navigate('/projects')}
                className="px-5 py-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-medium transition-colors"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={createLoading}
                className="flex-1 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {createLoading ? 'Создание...' : 'Создать проект'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Header>
  );
}
