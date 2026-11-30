import React, { useState } from 'react';
import {
  FiChevronDown,
  FiChevronUp,
  FiMail,
  FiLayers,
  FiUsers,
  FiShield,
  FiClock,
  FiHelpCircle,
} from 'react-icons/fi';
import FAQSearch from './FAQSearch';
import Header from '../ui/Header';

export default function FAQ() {
  const [activeCategory, setActiveCategory] = useState('general');
  const [expandedItems, setExpandedItems] = useState(new Set(['g1']));

  const toggleItem = (itemId) => {
    const next = new Set(expandedItems);
    if (next.has(itemId)) next.delete(itemId);
    else next.add(itemId);
    setExpandedItems(next);
  };

  const handleSearchSelect = (category, itemId) => {
    setActiveCategory(category);
    setExpandedItems(new Set([itemId]));
  };

  const categories = [
    { id: 'general', name: 'О StudNet', icon: <FiHelpCircle size={18} /> },
    { id: 'projects', name: 'Workspace Studio', icon: <FiLayers size={18} /> },
    { id: 'collaboration', name: 'Чаты и команды', icon: <FiUsers size={18} /> },
    { id: 'technical', name: 'Хакатоны и профиль', icon: <FiShield size={18} /> },
  ];

  const faqData = {
    general: [
      {
        id: 'g1',
        question: 'Что такое StudNet?',
        answer:
          'StudNet — это рабочая среда для студенческих и исследовательских команд: Workspace Studio с интерактивной доской, Markdown-Wiki и Канбаном, мессенджер в реальном времени, витрина проектов, вакансии и студенческие хакатоны.',
        tags: ['платформа', 'возможности'],
      },
      {
        id: 'g2',
        question: 'Как быстро перемещаться по платформе?',
        answer:
          'Нажмите Ctrl+K (или Cmd+K на macOS) на любой странице, чтобы открыть глобальный поиск по разделам, проектам и исследователям.',
        tags: ['поиск', 'навигация'],
      },
      {
        id: 'g3',
        question: 'Бесплатно ли пользоваться StudNet?',
        answer: 'Да, все основные возможности StudNet полностью бесплатны для студентов, аспирантов и проектных команд.',
        tags: ['доступ', 'бесплатно'],
      },
    ],
    projects: [
      {
        id: 'p1',
        question: 'Что умеет встроенная интерактивная доска?',
        answer:
          'В каждом рабочем пространстве доступна бесконечная доска со стикерами, фигурами, фреймами, стрелками, свободным рисованием, импортом задач с Канбана, стартовыми шаблонами (брейншторм, архитектура, User Flow, SWOT, Mind Map), живой синхронизацией и экспортом в PNG.',
        tags: ['доска', 'whiteboard', 'схемы'],
      },
      {
        id: 'p2',
        question: 'Как вести документацию и код в пространстве?',
        answer:
          'Вкладка «Документы» — это Markdown-Wiki с шаблонами ТЗ, заметок встреч и API-спецификаций. Вкладка «Код & GitHub» позволяет просматривать ветки, коммиты и файлы GitHub-репозиториев и хранить командные сниппеты кода.',
        tags: ['wiki', 'github', 'сниппеты'],
      },
      {
        id: 'p3',
        question: 'Как работают Канбан, чек-листы и аналитика?',
        answer:
          'Перетаскивайте задачи между колонками на десктопе или переключайте статус в одно касание на смартфоне. Внутри задачи есть подзадачи, встроенный трекер времени и комментарии с вложениями. Вкладка «Аналитика» автоматически строит графики прогресса и нагрузки.',
        tags: ['канбан', 'задачи', 'аналитика'],
      },
    ],
    collaboration: [
      {
        id: 'c1',
        question: 'Какие функции есть в мессенджере?',
        answer:
          'Личные и групповые чаты, каналы проектов, голосовые сообщения с визуализацией волны и сменой скорости, реакции, ответы, пересылка, закрепление сообщений, поиск по истории, статусы «в сети» и «печатает...», превью изображений и управление участниками.',
        tags: ['чаты', 'голосовые', 'реакции'],
      },
      {
        id: 'c2',
        question: 'Как собрать команду в проект?',
        answer:
          'Создайте вакансию на странице проекта — она появится в общем разделе «Вакансии». Кандидаты смогут откликнуться с портфолио, а ваша команда примет решение и пригласит участников.',
        tags: ['команда', 'вакансии'],
      },
    ],
    technical: [
      {
        id: 't1',
        question: 'Как участвовать в хакатонах (Championships)?',
        answer:
          'Перейдите в раздел «Хакатоны», выберите активный кейс, изучите прикреплённые материалы и отправьте свой проект из StudNet как решение до дедлайна.',
        tags: ['хакатоны', 'кейсы'],
      },
      {
        id: 't2',
        question: 'Как изменить профиль, аватар или тему оформления?',
        answer:
          'Переключатель светлой и тёмной темы находится в верхней панели. Изменить данные о себе, навыки, ссылки и аватар можно в разделе «Профиль».',
        tags: ['профиль', 'тема'],
      },
    ],
  };

  return (
    <Header>
      <div className="max-w-4xl mx-auto space-y-6 py-2">
        <div className="text-center space-y-2.5">
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
            Документация платформы
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Справка и частые вопросы
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-xl mx-auto">
            Руководство по Workspace Studio, мессенджеру, проектным командам и хакатонам
          </p>
          <div className="flex justify-center pt-2">
            <FAQSearch faqData={faqData} onItemSelect={handleSearchSelect} />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {categories.map((category) => (
            <button
              key={category.id}
              onClick={() => setActiveCategory(category.id)}
              className={`p-3.5 rounded-xl border transition-colors flex flex-col items-center gap-2 ${
                activeCategory === category.id
                  ? 'border-violet-500 bg-violet-500/10 text-violet-700 dark:text-violet-300'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-zinc-600 dark:text-zinc-400 hover:border-violet-500/50'
              }`}
            >
              <div>{category.icon}</div>
              <span className="text-xs sm:text-sm font-medium">{category.name}</span>
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {faqData[activeCategory].map((item) => {
            const isOpen = expandedItems.has(item.id);
            return (
              <div
                key={item.id}
                className={`rounded-xl border transition-colors ${
                  isOpen
                    ? 'border-violet-500/60 bg-white dark:bg-[#111114]'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114]'
                }`}
              >
                <button
                  onClick={() => toggleItem(item.id)}
                  className="w-full p-4 sm:p-5 text-left flex items-center justify-between gap-4"
                >
                  <div>
                    <h3 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-1.5">
                      {item.question}
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {item.tags.map((tag, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 text-[11px] font-mono rounded-md bg-zinc-100 dark:bg-[#18181b] text-zinc-600 dark:text-zinc-400"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="text-violet-600 dark:text-violet-400 shrink-0">
                    {isOpen ? <FiChevronUp size={18} /> : <FiChevronDown size={18} />}
                  </div>
                </button>
                {isOpen && (
                  <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 mb-1">
              Остались вопросы или нашли ошибку?
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
              <FiClock size={13} /> Служба поддержки отвечает ежедневно с 09:00 до 20:00
            </p>
          </div>
          <a
            href="mailto:support@studnet.com?subject=StudNet%20Support"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white font-medium text-sm transition-colors shrink-0"
          >
            <FiMail size={15} /> Написать в поддержку
          </a>
        </div>
      </div>
    </Header>
  );
}
