import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Header from '../../ui/Header';
import ListsChats from './ListsChats';
import ScreenChat from './ScreenChat';
import { fetchChats } from '../../store/slices/chatSlice';

export default function ChatsMain() {
  const dispatch = useDispatch();
  const currentChat = useSelector((state) => state.chat.currentChat);
  const [mobileShowChat, setMobileShowChat] = useState(Boolean(currentChat?.id));

  // Загружаем список чатов при входе в раздел (один раз)
  useEffect(() => {
    dispatch(fetchChats());
  }, [dispatch]);

  const handleSelectChat = () => {
    setMobileShowChat(true);
  };

  const handleBackToList = () => {
    setMobileShowChat(false);
  };

  return (
    <Header noPadding>
      <div className="h-[calc(100dvh-70px)] w-full flex overflow-hidden bg-gray-50 dark:bg-[#0b0d14]">
        {/* Левая панель списка чатов */}
        <div
          className={`${
            mobileShowChat ? 'hidden lg:flex' : 'flex'
          } w-full lg:w-[340px] xl:w-[370px] flex-shrink-0 h-full border-r border-gray-200 dark:border-gray-800/80 flex-col min-h-0`}
        >
          <ListsChats onChatSelect={handleSelectChat} />
        </div>

        {/* Правая панель активного диалога */}
        <div
          className={`${
            mobileShowChat ? 'flex' : 'hidden lg:flex'
          } flex-1 h-full min-w-0 min-h-0 flex-col`}
        >
          <ScreenChat onBack={handleBackToList} />
        </div>
      </div>
    </Header>
  );
}
