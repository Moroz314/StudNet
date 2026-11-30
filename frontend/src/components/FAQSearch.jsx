import React, { useState, useMemo } from 'react';
import { FiSearch } from 'react-icons/fi';

export default function FAQSearch({ faqData, onItemSelect }) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredResults = useMemo(() => {
    if (!searchTerm.trim()) return [];

    const results = [];
    const term = searchTerm.toLowerCase();

    Object.keys(faqData).forEach((category) => {
      faqData[category].forEach((item) => {
        if (
          item.question.toLowerCase().includes(term) ||
          item.answer.toLowerCase().includes(term) ||
          item.tags.some((tag) => tag.toLowerCase().includes(term))
        ) {
          results.push({ ...item, category });
        }
      });
    });

    return results.slice(0, 5);
  }, [searchTerm, faqData]);

  return (
    <div className="relative w-full max-w-md">
      <div className="relative">
        <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 w-4 h-4" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Поиск по справке..."
          className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-violet-500 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 transition-colors"
        />
      </div>

      {searchTerm && filteredResults.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl z-50 max-h-96 overflow-y-auto text-left">
          {filteredResults.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                onItemSelect(item.category, item.id);
                setSearchTerm('');
              }}
              className="w-full p-3.5 text-left hover:bg-zinc-50 dark:hover:bg-[#18181b] transition-colors border-b border-zinc-100 dark:border-zinc-800 last:border-b-0"
            >
              <div className="font-medium text-sm text-zinc-900 dark:text-zinc-100 mb-1">{item.question}</div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2">{item.answer}</div>
              <div className="flex flex-wrap gap-1 mt-2">
                {item.tags.slice(0, 2).map((tag, index) => (
                  <span
                    key={index}
                    className="px-2 py-0.5 text-[11px] font-mono rounded-md bg-violet-500/10 text-violet-700 dark:text-violet-300"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>
      )}

      {searchTerm && filteredResults.length === 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl z-50 p-4">
          <p className="text-center text-sm text-zinc-500 dark:text-zinc-400">
            Ничего не найдено по запросу «{searchTerm}»
          </p>
        </div>
      )}
    </div>
  );
}
