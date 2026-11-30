import React from 'react'
import { useSelector } from 'react-redux'

const TypingIndicator = ({ chatId }) => {
  const typingUsers = useSelector(state => 
    state.chat.typingUsers?.[chatId] || []
  )

  if (typingUsers.length === 0) return null

  return (
    <div className="flex justify-start mb-3">
      <div className="bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3.5 py-2 rounded-tl-none max-w-[70%]">
        <div className="flex items-center gap-2">
          <div className="flex space-x-1">
            <div className="w-1.5 h-1.5 bg-violet-500 rounded-full animate-bounce" />
            <div className="w-1.5 h-1.5 bg-violet-500 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }} />
            <div className="w-1.5 h-1.5 bg-violet-500 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
          </div>
          <span className="text-zinc-500 dark:text-zinc-400 text-xs">
            {typingUsers.length === 1
              ? 'Печатает...'
              : `${typingUsers.length} участника печатают...`}
          </span>
        </div>
      </div>
    </div>
  );
}

export default TypingIndicator