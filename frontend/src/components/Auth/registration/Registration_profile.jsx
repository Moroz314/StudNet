import React, { useState } from 'react';
import Header from '../../../ui/Header';
import { FaUser, FaGithub, FaTelegram, FaVk, FaInstagram, FaUniversity } from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { createProfile, fetchProfile, uploadAvatar } from '../../../store/slices/profile';
import { formatApiError } from '../../../services/api';

export default function Registration_profile() {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const [isDragOver, setIsDragOver] = useState(false);
  const [avatar, setAvatar] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    lastname: '',
    username: '',
    birth_date: '',
    university: '',
    faculty: '',
    course: 1,
    info: '',
    interests: [],
    skills: [],
  });

  const [tempLinks, setTempLinks] = useState({ github: '', telegram: '', vk: '', instagram: '' });
  const [newInterest, setNewInterest] = useState('');
  const [newSkill, setNewSkill] = useState('');

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Размер аватара не должен превышать 5 МБ');
      return;
    }
    setAvatar(file);
    const reader = new FileReader();
    reader.onload = (ev) => setAvatarPreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  const addTag = (field, value, setter) => {
    const cleaned = value.trim();
    if (!cleaned || formData[field].includes(cleaned)) return;
    setFormData((p) => ({ ...p, [field]: [...p[field], cleaned] }));
    setter('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.birth_date) {
      setError('Укажите дату рождения');
      return;
    }

    setSubmitting(true);
    try {
      const links = [tempLinks.github, tempLinks.telegram, tempLinks.vk, tempLinks.instagram]
        .map((s) => s.trim())
        .filter(Boolean);

      await dispatch(
        createProfile({
          name: formData.name.trim(),
          lastname: formData.lastname.trim(),
          username: formData.username.trim().replace(/^@+/, ''),
          birth_date: formData.birth_date,
          university: formData.university.trim(),
          faculty: formData.faculty.trim(),
          course: Number(formData.course) || 1,
          info: formData.info.trim(),
          links,
          interests: formData.interests,
          skills: formData.skills,
        })
      ).unwrap();

      if (avatar) {
        try {
          const fd = new FormData();
          fd.append('avatar', avatar);
          await dispatch(uploadAvatar(fd)).unwrap();
        } catch (avErr) {
          console.warn('Avatar upload warning:', avErr);
        }
      }

      await dispatch(fetchProfile()).unwrap();
      navigate('/profile', { replace: true });
    } catch (err) {
      setError(formatApiError(err, 'Ошибка при создании профиля'));
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-violet-500';

  return (
    <Header>
      <div className="max-w-3xl mx-auto py-4 space-y-6">
        <div className="text-center">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white mb-1">Создание профиля</h1>
          <p className="text-sm text-gray-500">Заполните данные, чтобы находить команды и участвовать в проектах</p>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-500 text-sm text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Basic */}
          <div className="rounded-2xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-6 space-y-4">
            <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <FaUser className="text-purple-500" /> Основная информация
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Имя *</label>
                <input
                  required
                  value={formData.name}
                  onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Иван"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Фамилия *</label>
                <input
                  required
                  value={formData.lastname}
                  onChange={(e) => setFormData((p) => ({ ...p, lastname: e.target.value }))}
                  placeholder="Иванов"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Никнейм *</label>
                <input
                  required
                  value={formData.username}
                  onChange={(e) => setFormData((p) => ({ ...p, username: e.target.value }))}
                  placeholder="ivan_dev"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Дата рождения *</label>
                <input
                  type="date"
                  required
                  value={formData.birth_date}
                  onChange={(e) => setFormData((p) => ({ ...p, birth_date: e.target.value }))}
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* Avatar */}
          <div className="rounded-2xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-6">
            <h2 className="font-bold text-gray-900 dark:text-white mb-4">Аватар (необязательно)</h2>
            <div className="flex flex-col sm:flex-row items-center gap-5">
              <div className="w-20 h-20 rounded-2xl bg-gray-100 dark:bg-gray-800 overflow-hidden flex items-center justify-center text-gray-400 shrink-0">
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Preview" className="w-full h-full object-cover" />
                ) : (
                  <FaUser size={28} />
                )}
              </div>
              <label
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOver(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f && f.type.startsWith('image/')) handleAvatarChange({ target: { files: [f] } });
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                className={`flex-1 w-full border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-colors ${
                  isDragOver ? 'border-purple-500 bg-purple-500/10' : 'border-gray-300 dark:border-gray-700'
                }`}
              >
                <input type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
                <div className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  {avatar ? `Выбран: ${avatar.name}` : 'Перетащите фото или нажмите для выбора (до 5 МБ)'}
                </div>
              </label>
            </div>
          </div>

          {/* Education */}
          <div className="rounded-2xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-6 space-y-4">
            <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <FaUniversity className="text-purple-500" /> Образование
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Университет *</label>
                <input
                  required
                  value={formData.university}
                  onChange={(e) => setFormData((p) => ({ ...p, university: e.target.value }))}
                  placeholder="МГУ / ИТМО / ВШЭ"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Факультет *</label>
                <input
                  required
                  value={formData.faculty}
                  onChange={(e) => setFormData((p) => ({ ...p, faculty: e.target.value }))}
                  placeholder="ФКН"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Курс *</label>
                <select
                  value={formData.course}
                  onChange={(e) => setFormData((p) => ({ ...p, course: Number(e.target.value) }))}
                  className={inputCls}
                >
                  {[1, 2, 3, 4, 5, 6].map((c) => (
                    <option key={c} value={c}>
                      {c} курс
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">О себе</label>
              <textarea
                rows={3}
                value={formData.info}
                onChange={(e) => setFormData((p) => ({ ...p, info: e.target.value }))}
                placeholder="Чем занимаетесь, какие проекты интересны..."
                className={inputCls}
              />
            </div>
          </div>

          {/* Links + Interests + Skills */}
          <div className="rounded-2xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-6 space-y-4">
            <h2 className="font-bold text-gray-900 dark:text-white">Соцсети и навыки</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-center gap-2">
                <FaGithub className="text-gray-400 shrink-0" />
                <input
                  type="url"
                  value={tempLinks.github}
                  onChange={(e) => setTempLinks((p) => ({ ...p, github: e.target.value }))}
                  placeholder="https://github.com/username"
                  className={inputCls}
                />
              </div>
              <div className="flex items-center gap-2">
                <FaTelegram className="text-sky-500 shrink-0" />
                <input
                  type="url"
                  value={tempLinks.telegram}
                  onChange={(e) => setTempLinks((p) => ({ ...p, telegram: e.target.value }))}
                  placeholder="https://t.me/username"
                  className={inputCls}
                />
              </div>
              <div className="flex items-center gap-2">
                <FaVk className="text-blue-500 shrink-0" />
                <input
                  type="url"
                  value={tempLinks.vk}
                  onChange={(e) => setTempLinks((p) => ({ ...p, vk: e.target.value }))}
                  placeholder="https://vk.com/username"
                  className={inputCls}
                />
              </div>
              <div className="flex items-center gap-2">
                <FaInstagram className="text-pink-500 shrink-0" />
                <input
                  type="url"
                  value={tempLinks.instagram}
                  onChange={(e) => setTempLinks((p) => ({ ...p, instagram: e.target.value }))}
                  placeholder="https://instagram.com/username"
                  className={inputCls}
                />
              </div>
            </div>

            {/* Interests */}
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1.5">Интересы</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {formData.interests.map((it) => (
                  <span key={it} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300 text-xs">
                    {it}
                    <button
                      type="button"
                      onClick={() => setFormData((p) => ({ ...p, interests: p.interests.filter((x) => x !== it) }))}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={newInterest}
                  onChange={(e) => setNewInterest(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag('interests', newInterest, setNewInterest);
                    }
                  }}
                  placeholder="Добавить интерес (Enter)..."
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={() => addTag('interests', newInterest, setNewInterest)}
                  className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold"
                >
                  +
                </button>
              </div>
            </div>

            {/* Skills */}
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1.5">Навыки</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {formData.skills.map((sk) => (
                  <span key={sk} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-300 text-xs">
                    {sk}
                    <button
                      type="button"
                      onClick={() => setFormData((p) => ({ ...p, skills: p.skills.filter((x) => x !== sk) }))}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag('skills', newSkill, setNewSkill);
                    }
                  }}
                  placeholder="Добавить навык (Enter)..."
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={() => addTag('skills', newSkill, setNewSkill)}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-2xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-sm shadow-lg shadow-purple-500/20"
          >
            {submitting ? 'Сохранение профиля...' : 'Завершить и создать профиль'}
          </button>
        </form>
      </div>
    </Header>
  );
}
