import React, { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import Header from '../../ui/Header';
import ProjectWorkspace from './Project/ProjectWorkspace';
import {
  fetchProject,
  fetchProjectParticipants,
  fetchTasks,
  fetchWorkspaceParticipants,
  setCurrentWorkspace,
  clearProjectsError,
} from '../../store/slices/projects';
import { formatApiError } from '../../services/api';

export default function WorkspaceDetail() {
  const { projectId, workspaceId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const {
    currentProject,
    currentWorkspace,
    tasks,
    isLoading,
    workspaceLoading,
    error,
  } = useSelector((state) => state.projects);

  useEffect(() => {
    dispatch(clearProjectsError());
    if (projectId) {
      dispatch(fetchProject(projectId));
      dispatch(fetchProjectParticipants(projectId));
    }
  }, [dispatch, projectId]);

  useEffect(() => {
    if (!currentProject?.workspaces || !workspaceId) return;
    const found = currentProject.workspaces.find((w) => String(w.id) === String(workspaceId));
    if (found) {
      dispatch(
        setCurrentWorkspace({
          ...found,
          participants: found.participants || (String(currentWorkspace?.id) === String(found.id) ? currentWorkspace?.participants : []),
        })
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProject, workspaceId, dispatch]);

  useEffect(() => {
    if (!projectId || !workspaceId) return;
    dispatch(fetchTasks({ projectId, workspaceId, params: {} }));
    dispatch(fetchWorkspaceParticipants({ projectId, workspaceId }));
  }, [dispatch, projectId, workspaceId]);

  const initialLoading = (isLoading || workspaceLoading) && (!currentProject || String(currentProject.id) !== String(projectId));

  if (initialLoading) {
    return (
      <Header>
        <div className="max-w-7xl mx-auto py-16 text-center">
          <div className="w-12 h-12 rounded-2xl border-2 border-purple-500 border-t-transparent animate-spin mx-auto mb-4" />
          <p className="text-gray-500 dark:text-gray-400">Загрузка рабочего пространства...</p>
        </div>
      </Header>
    );
  }

  if (!currentProject || String(currentProject.id) !== String(projectId)) {
    return (
      <Header>
        <div className="max-w-lg mx-auto py-16 text-center bg-white dark:bg-gray-900/70 rounded-2xl border border-gray-200 dark:border-gray-800 p-8 mt-8">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
            {error ? 'Ошибка загрузки пространства' : 'Проект не найден'}
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
            {error ? formatApiError(error) : 'Возможно, у вас нет доступа к этому проекту или он был удалён.'}
          </p>
          <button
            onClick={() => navigate('/projects')}
            className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-medium transition-colors"
          >
            Вернуться к проектам
          </button>
        </div>
      </Header>
    );
  }

  const resolvedWorkspace =
    (currentWorkspace && String(currentWorkspace.id) === String(workspaceId) ? currentWorkspace : null) ||
    currentProject.workspaces?.find((w) => String(w.id) === String(workspaceId)) ||
    null;

  if (!resolvedWorkspace) {
    return (
      <Header>
        <div className="max-w-lg mx-auto py-16 text-center bg-white dark:bg-gray-900/70 rounded-2xl border border-gray-200 dark:border-gray-800 p-8 mt-8">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Рабочее пространство не найдено</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
            Пространство было удалено или у вас нет прав на его просмотр.
          </p>
          <button
            onClick={() => navigate(`/projects/${projectId}`)}
            className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-medium transition-colors"
          >
            Вернуться к проекту
          </button>
        </div>
      </Header>
    );
  }

  return (
    <Header noPadding>
      <div className="w-full px-3 sm:px-6 py-4">
        <ProjectWorkspace
          workspace={resolvedWorkspace}
          project={currentProject}
          tasks={Array.isArray(tasks) ? tasks : []}
        />
      </div>
    </Header>
  );
}
