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
    <Header noPadding hideMobileBottomNav={mobileShowChat}>
      <div
        className={`${
          mobileShowChat ? 'h-[calc(100dvh-56px)]' : 'h-[calc(100dvh-56px-64px)] md:h-[calc(100dvh-56px)]'
        } w-full flex overflow-hidden bg-[#f7f7f9] dark:bg-[#09090b]`}
      >
        {/* Левая панель списка чатов */}
        <div
          className={`${
            mobileShowChat ? 'hidden lg:flex' : 'flex'
          } w-full lg:w-[340px] xl:w-[370px] flex-shrink-0 h-full border-r border-zinc-200 dark:border-zinc-800 flex-col min-h-0`}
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
