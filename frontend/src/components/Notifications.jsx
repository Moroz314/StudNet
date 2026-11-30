import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import Header from '../ui/Header';
import { GoBell, GoCheck, GoClock, GoProject, GoPerson } from 'react-icons/go';
import { projectsAPI, relationshipsAPI, formatApiError } from '../services/api';

function formatRuDateTime(value) {
  if (!value) return '';
  try {
    return new Date(value).toLocaleString('ru-RU');
  } catch {
    return '';
  }
}

export default function Notifications() {
  const [filter, setFilter] = useState('all'); // all | project | friend
  const [invitations, setInvitations] = useState([]);
  const [friendRequests, setFriendRequests] = useState({ incoming: [], outgoing: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [responding, setResponding] = useState({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    const [invRes, frRes] = await Promise.allSettled([
      projectsAPI.getMyProjectInvitations('pending'),
      relationshipsAPI.getPendingRequests(),
    ]);

    if (invRes.status === 'fulfilled') {
      const d = invRes.value.data;
      setInvitations(Array.isArray(d) ? d : d?.invitations || []);
    } else {
      setError(formatApiError(invRes.reason, 'Ошибка загрузки приглашений'));
    }

    if (frRes.status === 'fulfilled') {
      const d = frRes.value.data || {};
      setFriendRequests({
        incoming: d.incoming || [],
        outgoing: d.outgoing || [],
      });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
    const onNotif = () => loadAll();
    window.addEventListener('studnet:notification', onNotif);
    return () => window.removeEventListener('studnet:notification', onNotif);
  }, [loadAll]);

  const handleRespondProject = async (invitationId, action) => {
    setResponding((prev) => ({ ...prev, [invitationId]: true }));
    try {
      await projectsAPI.respondToProjectInvitation(invitationId, action);
      setInvitations((prev) => prev.filter((i) => i.id !== invitationId));
      window.dispatchEvent(new CustomEvent('studnet:notification'));
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setResponding((prev) => {
        const next = { ...prev };
        delete next[invitationId];
        return next;
      });
    }
  };

  const handleRespondFriend = async (userId, action) => {
    setResponding((prev) => ({ ...prev, [`fr-${userId}`]: true }));
    try {
      if (action === 'accept') await relationshipsAPI.acceptFriendRequest(userId);
      else await relationshipsAPI.rejectFriendRequest(userId);
      await loadAll();
      window.dispatchEvent(new CustomEvent('studnet:notification'));
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setResponding((prev) => {
        const next = { ...prev };
        delete next[`fr-${userId}`];
        return next;
      });
    }
  };

  const notifications = useMemo(() => {
    const projectInvites = invitations.map((inv) => {
      const inviterName = [inv?.inviter?.name, inv?.inviter?.lastname].filter(Boolean).join(' ').trim();
      const inviterUser = inv?.inviter?.username ? `@${inv.inviter.username}` : '';
      return {
        id: `inv-${inv.id}`,
        type: 'project',
        title: `Приглашение в проект${inv?.project?.name ? ` «${inv.project.name}»` : ''}`,
        description: `${inviterName || 'Пользователь'} ${inviterUser} приглашает вас присоединиться.${
          inv?.message ? ` Сообщение: «${inv.message}»` : ''
        }`.trim(),
        time: formatRuDateTime(inv?.invited_at || inv?.created_at),
        link: inv?.project_id ? `/projects/${inv.project_id}` : null,
        invitation: inv,
      };
    });

    const friendNotifs = (friendRequests.incoming || []).map((req) => {
      // Backend returns flat user fields on incoming requests (name, lastname, username, user_id)
      const u = req.user || req;
      const fromName = [u?.name, u?.lastname].filter(Boolean).join(' ').trim();
      const fromUser = u?.username ? `@${u.username}` : '';
      const uid = u?.user_id ?? req.user_id;
      return {
        id: `friend-${uid}`,
        type: 'friend',
        title: 'Заявка в друзья',
        description: `${fromName || 'Пользователь'} ${fromUser} хочет добавить вас в друзья`.trim(),
        time: formatRuDateTime(req?.created_at || req?.sent_at),
        link: uid ? `/user_profile/${uid}` : null,
        friendRequest: { ...req, user_id: uid },
      };
    });

    return [...projectInvites, ...friendNotifs];
  }, [invitations, friendRequests]);

  const filtered = useMemo(
    () => (filter === 'all' ? notifications : notifications.filter((n) => n.type === filter)),
    [notifications, filter]
  );

  return (
    <Header>
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-purple-600/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <GoBell className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white">Уведомления</h1>
              <p className="text-xs text-gray-500">Приглашения в проекты и заявки в друзья</p>
            </div>
          </div>

          <span className="px-3 py-1 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300 text-xs font-bold">
            Активных: {notifications.length}
          </span>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-sm flex items-center justify-between">
            <span>{error}</span>
            <button onClick={loadAll} className="text-xs font-semibold underline">
              Обновить
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: `Все (${notifications.length})` },
            { id: 'project', label: `Проекты (${invitations.length})` },
            { id: 'friend', label: `Друзья (${friendRequests.incoming.length})` },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                filter === f.id
                  ? 'bg-purple-600 text-white'
                  : 'bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="py-12 text-center text-gray-400 text-sm">Загрузка уведомлений...</div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 py-14 text-center">
              <GoCheck className="w-10 h-10 mx-auto text-emerald-500 mb-2" />
              <div className="font-bold text-gray-900 dark:text-white">Все уведомления разобраны</div>
              <p className="text-xs text-gray-500 mt-1">Новые приглашения и заявки появятся здесь автоматически.</p>
            </div>
          ) : (
            filtered.map((n) => {
              const Icon = n.type === 'project' ? GoProject : GoPerson;
              const inv = n.invitation;
              const fr = n.friendRequest;
              const isBusy = Boolean((inv && responding[inv.id]) || (fr && responding[`fr-${fr.user_id}`]));

              return (
                <div
                  key={n.id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#101423] border border-purple-500/35 shadow-sm flex items-start gap-3.5"
                >
                  <div className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      {n.link ? (
                        <Link to={n.link} className="font-bold text-sm text-gray-900 dark:text-white hover:text-purple-500 truncate">
                          {n.title}
                        </Link>
                      ) : (
                        <span className="font-bold text-sm text-gray-900 dark:text-white truncate">{n.title}</span>
                      )}
                      {n.time && (
                        <span className="text-[11px] text-gray-400 flex items-center gap-1 shrink-0">
                          <GoClock size={11} /> {n.time}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-300">{n.description}</p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {inv && (
                        <>
                          <button
                            disabled={isBusy}
                            onClick={() => handleRespondProject(inv.id, 'accept')}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
                          >
                            Принять
                          </button>
                          <button
                            disabled={isBusy}
                            onClick={() => handleRespondProject(inv.id, 'reject')}
                            className="px-3.5 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-red-500 hover:text-white text-gray-700 dark:text-gray-300 text-xs font-semibold"
                          >
                            Отклонить
                          </button>
                        </>
                      )}
                      {fr && (
                        <>
                          <button
                            disabled={isBusy}
                            onClick={() => handleRespondFriend(fr.user_id, 'accept')}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
                          >
                            Принять в друзья
                          </button>
                          <button
                            disabled={isBusy}
                            onClick={() => handleRespondFriend(fr.user_id, 'reject')}
                            className="px-3.5 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-red-500 hover:text-white text-gray-700 dark:text-gray-300 text-xs font-semibold"
                          >
                            Отклонить
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Header>
  );
}
