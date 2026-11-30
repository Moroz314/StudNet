import React, { useState } from 'react';
import { GoChevronDown, GoChevronUp, GoMail, GoDeviceDesktop, GoPeople, GoShield, GoClock, GoQuestion } from 'react-icons/go';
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
    { id: 'general', name: 'О StudNet', icon: <GoQuestion /> },
    { id: 'projects', name: 'Workspace Studio', icon: <GoDeviceDesktop /> },
    { id: 'collaboration', name: 'Чаты и команды', icon: <GoPeople /> },
    { id: 'technical', name: 'Хакатоны и профиль', icon: <GoShield /> },
  ];

  const faqData = {
    general: [
      {
        id: 'g1',
        question: 'Что такое StudNet?',
        answer: 'StudNet — это платформа для студенческих команд и проектов: в одном месте объединены Workspace Studio с интерактивной доской, Wiki и Канбаном, мессенджер уровня Telegram, витрина проектов, вакансии и студенческие хакатоны.',
        tags: ['платформа', 'возможности'],
      },
      {
        id: 'g2',
        question: 'Как быстро перемещаться по платформе?',
        answer: 'Нажмите Ctrl+K (или Cmd+K на macOS) в любой точке сайта, чтобы открыть глобальный быстрый поиск по разделам, вашим проектам и пользователям.',
        tags: ['поиск', 'горячие клавиши'],
      },
      {
        id: 'g3',
        question: 'Бесплатно ли пользоваться StudNet?',
        answer: 'Да, все основные возможности StudNet полностью бесплатны для студентов и команд.',
        tags: ['доступ', 'бесплатно'],
      },
    ],
    projects: [
      {
        id: 'p1',
        question: 'Что умеет встроенная интерактивная доска?',
        answer: 'В каждом рабочем пространстве доступна бесконечная доска со стикерами, фигурами, фреймами, стрелками, свободным рисованием, импортом задач с Канбана, 6 стартовыми шаблонами (брейншторм, архитектура, User Flow, SWOT, Mind Map), живой синхронизацией и экспортом в PNG.',
        tags: ['доска', 'whiteboard', 'miro'],
      },
      {
        id: 'p2',
        question: 'Как вести документацию и код в пространстве?',
        answer: 'Вкладка «Документы» — это Markdown-Wiki с шаблонами ТЗ, заметок созвона и API-спецификаций. Вкладка «Код & GitHub» позволяет просматривать ветки, коммиты и файлы GitHub-репозиториев и хранить командные сниппеты кода.',
        tags: ['wiki', 'github', 'сниппеты'],
      },
      {
        id: 'p3',
        question: 'Как работают Канбан, чек-листы и аналитика?',
        answer: 'Перетаскивайте задачи между колонками drag-and-drop или переключайтесь в табличный вид. Внутри задачи есть подзадачи, встроенный трекер времени и комментарии с вложениями. Вкладка «Аналитика» автоматически строит графики прогресса и нагрузки по участникам.',
        tags: ['канбан', 'задачи', 'аналитика'],
      },
    ],
    collaboration: [
      {
        id: 'c1',
        question: 'Какие функции есть в мессенджере?',
        answer: 'Личные и групповые чаты, каналы проектов, голосовые сообщения с визуализацией волны и сменой скорости, реакции эмодзи, ответы, пересылка, закрепление сообщений, поиск по истории, статусы «онлайн» и «печатает...», превью изображений и управление участниками.',
        tags: ['чаты', 'голосовые', 'реакции'],
      },
      {
        id: 'c2',
        question: 'Как собрать команду в проект?',
        answer: 'Создайте вакансию (объявление) на странице проекта — она появится в общем разделе «Вакансии». Кандидаты смогут откликнуться с портфолио, а ваша команда проголосует и пригласит лучших.',
        tags: ['команда', 'вакансии'],
      },
    ],
    technical: [
      {
        id: 't1',
        question: 'Как участвовать в хакатонах (Championships)?',
        answer: 'Перейдите в раздел «Хакатоны», выберите активный кейс, изучите прикреплённые материалы и отправьте свой проект из StudNet как решение до дедлайна.',
        tags: ['хакатоны', 'кейсы'],
      },
      {
        id: 't2',
        question: 'Как изменить профиль, аватар или тему оформления?',
        answer: 'Переключатель тёмной и светлой темы находится в правом верхнем углу. Изменить данные о себе, навыки, ссылки и аватар можно в разделе «Профиль».',
        tags: ['профиль', 'тема'],
      },
    ],
  };

  return (
    <Header>
      <div className="max-w-5xl mx-auto space-y-8 py-2">
        <div className="text-center space-y-3">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white">
            Справка и частые вопросы
          </h1>
          <p className="text-sm sm:text-base text-gray-500 max-w-2xl mx-auto">
            Всё о возможностях StudNet: Workspace Studio, чаты, проекты и хакатоны
          </p>
          <div className="flex justify-center pt-2">
            <FAQSearch faqData={faqData} onItemSelect={handleSearchSelect} />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {categories.map((category) => (
            <button
              key={category.id}
              onClick={() => setActiveCategory(category.id)}
              className={`p-4 rounded-2xl border transition-all flex flex-col items-center gap-2 ${
                activeCategory === category.id
                  ? 'border-purple-500 bg-purple-500/12 text-purple-600 dark:text-purple-400 shadow-sm'
                  : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-[#101423] text-gray-600 dark:text-gray-400 hover:border-purple-400'
              }`}
            >
              <div className="text-2xl">{category.icon}</div>
              <span className="text-xs sm:text-sm font-semibold">{category.name}</span>
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {faqData[activeCategory].map((item) => {
            const isOpen = expandedItems.has(item.id);
            return (
              <div
                key={item.id}
                className={`rounded-2xl border transition-all ${
                  isOpen
                    ? 'border-purple-500 bg-purple-50/50 dark:bg-purple-900/15'
                    : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-[#101423]'
                }`}
              >
                <button
                  onClick={() => toggleItem(item.id)}
                  className="w-full p-5 text-left flex items-center justify-between gap-4"
                >
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white mb-1.5">
                      {item.question}
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {item.tags.map((tag, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 text-[11px] rounded-full bg-purple-500/12 text-purple-600 dark:text-purple-300"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="text-purple-500 shrink-0">
                    {isOpen ? <GoChevronUp size={20} /> : <GoChevronDown size={20} />}
                  </div>
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 pt-2 border-t border-gray-200/70 dark:border-gray-800 text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="rounded-3xl bg-gradient-to-r from-purple-700 to-indigo-700 p-7 text-white flex flex-col sm:flex-row items-center justify-between gap-5">
          <div>
            <h2 className="text-xl font-bold mb-1">Остались вопросы или нашли баг?</h2>
            <p className="text-sm text-purple-100 flex items-center gap-2">
              <GoClock /> Отвечаем каждый день с 9:00 до 20:00
            </p>
          </div>
          <a
            href="mailto:support@studnet.com?subject=StudNet%20Support"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-purple-700 hover:bg-purple-50 font-bold text-sm shadow-lg shrink-0"
          >
            <GoMail size={16} /> Написать в поддержку
          </a>
        </div>
      </div>
    </Header>
  );
}
