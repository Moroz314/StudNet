import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import Header from '../ui/Header';
import { FiBell, FiCheckCircle, FiClock, FiFolder, FiUser } from 'react-icons/fi';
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
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-violet-500/10 border border-violet-500/20 text-violet-600 dark:text-violet-400 flex items-center justify-center">
              <FiBell size={18} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">Уведомления</h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Приглашения в проекты и заявки в друзья</p>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-md bg-violet-500/10 border border-violet-500/20 text-violet-700 dark:text-violet-300 text-xs font-medium tabular-nums">
            Активных: {notifications.length}
          </span>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-sm flex items-center justify-between">
            <span>{error}</span>
            <button onClick={loadAll} className="text-xs font-medium underline">
              Обновить
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: `Все (${notifications.length})` },
            { id: 'project', label: `Проекты (${invitations.length})` },
            { id: 'friend', label: `Друзья (${friendRequests.incoming.length})` },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors tabular-nums ${
                filter === f.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-violet-500/60'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="py-12 text-center text-zinc-400 text-sm">Загрузка уведомлений...</div>
          ) : filtered.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 py-14 text-center">
              <FiCheckCircle className="w-9 h-9 mx-auto text-emerald-500 mb-2.5" />
              <div className="font-semibold text-zinc-900 dark:text-zinc-100">Все уведомления разобраны</div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Новые приглашения и заявки появятся здесь автоматически.
              </p>
            </div>
          ) : (
            filtered.map((n) => {
              const Icon = n.type === 'project' ? FiFolder : FiUser;
              const inv = n.invitation;
              const fr = n.friendRequest;
              const isBusy = Boolean((inv && responding[inv.id]) || (fr && responding[`fr-${fr.user_id}`]));

              return (
                <div
                  key={n.id}
                  className="p-4 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 flex items-start gap-3.5"
                >
                  <div className="w-9 h-9 rounded-lg bg-violet-500/10 border border-violet-500/20 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      {n.link ? (
                        <Link
                          to={n.link}
                          className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 hover:text-violet-600 dark:hover:text-violet-400 truncate"
                        >
                          {n.title}
                        </Link>
                      ) : (
                        <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                          {n.title}
                        </span>
                      )}
                      {n.time && (
                        <span className="text-[11px] font-mono text-zinc-400 flex items-center gap-1 shrink-0">
                          <FiClock size={11} /> {n.time}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-zinc-600 dark:text-zinc-300">{n.description}</p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {inv && (
                        <>
                          <button
                            disabled={isBusy}
                            onClick={() => handleRespondProject(inv.id, 'accept')}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-medium"
                          >
                            Принять
                          </button>
                          <button
                            disabled={isBusy}
                            onClick={() => handleRespondProject(inv.id, 'reject')}
                            className="px-3.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-[#18181b] hover:bg-red-500 hover:text-white text-zinc-700 dark:text-zinc-300 text-xs font-medium transition-colors"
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
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-medium"
                          >
                            Принять в друзья
                          </button>
                          <button
                            disabled={isBusy}
                            onClick={() => handleRespondFriend(fr.user_id, 'reject')}
                            className="px-3.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-[#18181b] hover:bg-red-500 hover:text-white text-zinc-700 dark:text-zinc-300 text-xs font-medium transition-colors"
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
