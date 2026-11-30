import React from 'react';
import { Link } from 'react-router-dom';
import { FiLayers, FiBookOpen, FiMessageSquare, FiAward, FiArrowRight } from 'react-icons/fi';
import Header from '../ui/Header';

const CAPABILITIES = [
  {
    icon: FiLayers,
    title: 'Рабочие пространства',
    desc: 'Канбан-доски, интерактивные схемы, календарь дедлайнов и аналитика спринтов.',
  },
  {
    icon: FiBookOpen,
    title: 'База знаний и код',
    desc: 'Документация в Markdown, спецификации RFC, репозиторий сниппетов и интеграция с GitHub.',
  },
  {
    icon: FiMessageSquare,
    title: 'Командный мессенджер',
    desc: 'Обсуждения в реальном времени, голосовые сообщения, каналы проектов и реакции.',
  },
  {
    icon: FiAward,
    title: 'Хакатоны и гранты',
    desc: 'Участие в университетских чемпионатах, поиск команд и публикация научных проектов.',
  },
];

export default function NoAuth() {
  return (
    <Header noPadding>
      <div className="min-h-[calc(100dvh-56px)] w-full bg-[#f7f7f9] dark:bg-[#09090b] flex items-center justify-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          {/* Editorial Left Column */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs font-mono text-zinc-600 dark:text-zinc-400">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-600" />
              Академическая и инженерная платформа
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 leading-tight">
                Среда для совместных исследований и студенческих проектов
              </h1>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                Объединяйте команды из разных университетов, ведите документацию, проектируйте архитектуру на интерактивных досках и координируйте работу в одном пространстве.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <div
                    key={cap.title}
                    className="p-3.5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 space-y-1.5"
                  >
                    <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
                      <Icon size={15} className="text-violet-600 dark:text-violet-400 shrink-0" />
                      <span className="text-xs font-semibold">{cap.title}</span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{cap.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Auth Action Card */}
          <div className="lg:col-span-5">
            <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-6 sm:p-7 space-y-6">
              <div className="space-y-1.5">
                <div className="font-brand text-xl tracking-wide text-zinc-900 dark:text-zinc-100">STUDNET</div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Войдите в существующий аккаунт или создайте профиль исследователя.
                </p>
              </div>

              <div className="space-y-3">
                <Link
                  to="/login"
                  className="w-full py-3 px-4 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  Войти в аккаунт
                  <FiArrowRight size={15} />
                </Link>

                <Link
                  to="/registr"
                  className="w-full py-3 px-4 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm font-semibold flex items-center justify-center transition-colors"
                >
                  Зарегистрироваться
                </Link>
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Открытая платформа для вузов, лабораторий, хакатон-команд и научных коллективов.
              </div>
            </div>
          </div>
        </div>
      </div>
    </Header>
  );
}
