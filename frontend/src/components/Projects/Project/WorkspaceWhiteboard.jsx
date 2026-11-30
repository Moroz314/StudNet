import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  FiMousePointer,
  FiMove,
  FiSquare,
  FiCircle,
  FiType,
  FiArrowUpRight,
  FiEdit2,
  FiTrash2,
  FiPlus,
  FiDownload,
  FiZoomIn,
  FiZoomOut,
  FiMaximize2,
  FiMinimize2,
  FiRotateCcw,
  FiRotateCw,
  FiCopy,
  FiGrid,
  FiLayers,
  FiSave,
  FiCheck,
  FiX,
  FiFileText,
  FiLayout,
  FiCpu,
  FiGitBranch,
  FiBarChart2,
  FiShare2,
  FiZap,
} from 'react-icons/fi';
import { FaStickyNote, FaEraser, FaTasks } from 'react-icons/fa';
import { studioAPI } from '../../../services/api';

const STICKY_COLORS = [
  { fill: '#fef08a', text: '#1f2937', label: 'Жёлтый' },
  { fill: '#bfdbfe', text: '#1e3a8a', label: 'Голубой' },
  { fill: '#bbf7d0', text: '#14532d', label: 'Зелёный' },
  { fill: '#fbcfe8', text: '#831843', label: 'Розовый' },
  { fill: '#fed7aa', text: '#7c2d12', label: 'Оранжевый' },
  { fill: '#ddd6fe', text: '#4c1d95', label: 'Сиреневый' },
];

const SHAPE_PALETTES = [
  { fill: '#312e81', stroke: '#818cf8', text: '#ffffff' },
  { fill: '#4c1d95', stroke: '#a78bfa', text: '#ffffff' },
  { fill: '#064e3b', stroke: '#34d399', text: '#ffffff' },
  { fill: '#1e3a8a', stroke: '#60a5fa', text: '#ffffff' },
  { fill: '#7c2d12', stroke: '#fb923c', text: '#ffffff' },
  { fill: '#881337', stroke: '#fb7185', text: '#ffffff' },
  { fill: '#1e293b', stroke: '#94a3b8', text: '#ffffff' },
  { fill: '#ffffff', stroke: '#6366f1', text: '#111827' },
];

const PEN_COLORS = ['#a855f7', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#ffffff', '#111827'];

const BOARD_TEMPLATES = [
  { id: 'blank', name: 'Чистый холст', desc: 'Пустая бесконечная доска', icon: FiSquare },
  { id: 'brainstorm', name: 'Брейншторм', desc: 'Идеи, MVP и риски со стикерами', icon: FiZap },
  { id: 'architecture', name: 'Архитектура', desc: 'Схема сервисов, БД и связей', icon: FiCpu },
  { id: 'user_flow', name: 'User Flow', desc: 'Сценарий пути пользователя', icon: FiGitBranch },
  { id: 'swot', name: 'SWOT-анализ', desc: '4 квадранта стратегии продукта', icon: FiBarChart2 },
  { id: 'mindmap', name: 'Mind Map', desc: 'Интеллект-карта идеи проекта', icon: FiShare2 },
];

const STATUS_BADGE = {
  idea: { label: 'Идея', color: '#60a5fa' },
  todo: { label: 'К выполнению', color: '#facc15' },
  in_progress: { label: 'В работе', color: '#a78bfa' },
  review: { label: 'На проверке', color: '#fb923c' },
  done: { label: 'Готово', color: '#34d399' },
  cancelled: { label: 'Отменено', color: '#f87171' },
};

function uid(prefix = 'el') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function pointsToSvgPath(points = []) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y} L ${points[0].x + 0.5} ${points[0].y + 0.5}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const mx = (prev.x + curr.x) / 2;
    const my = (prev.y + curr.y) / 2;
    d += ` Q ${prev.x} ${prev.y} ${mx} ${my}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

export default function WorkspaceWhiteboard({ projectId, workspaceId, tasks = [] }) {
  const [boards, setBoards] = useState([]);
  const [activeBoardId, setActiveBoardId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState('saved'); // saved | saving | synced | error

  // Elements & History
  const [elements, setElements] = useState([]);
  const [gridMode, setGridMode] = useState('dots'); // dots | lines | none
  const [history, setHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // Tool & Style
  const [tool, setTool] = useState('select');
  const [selectedId, setSelectedId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [activeStickyColor, setActiveStickyColor] = useState(STICKY_COLORS[0]);
  const [activeShapePalette, setActiveShapePalette] = useState(SHAPE_PALETTES[0]);
  const [penColor, setPenColor] = useState('#a855f7');
  const [strokeWidth, setStrokeWidth] = useState(3);

  // Viewport (pan + zoom)
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const [zoom, setZoom] = useState(1);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Modals / Popovers
  const [showNewBoardModal, setShowNewBoardModal] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [newBoardTemplate, setNewBoardTemplate] = useState('brainstorm');
  const [creatingBoard, setCreatingBoard] = useState(false);
  const [showTaskImport, setShowTaskImport] = useState(false);
  const [renamingBoard, setRenamingBoard] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  // Interaction refs
  const containerRef = useRef(null);
  const svgRef = useRef(null);
  const interactionRef = useRef(null);
  const saveTimeoutRef = useRef(null);
  const latestDataRef = useRef({ elements: [], grid: 'dots' });
  const activeBoardIdRef = useRef(null);
  const skipNextSaveRef = useRef(false);

  const activeBoard = useMemo(
    () => boards.find((b) => String(b.id) === String(activeBoardId)) || null,
    [boards, activeBoardId]
  );

  const selectedElement = useMemo(
    () => elements.find((el) => el.id === selectedId) || null,
    [elements, selectedId]
  );

  useEffect(() => {
    activeBoardIdRef.current = activeBoardId;
  }, [activeBoardId]);

  useEffect(() => {
    latestDataRef.current = { elements, grid: gridMode };
  }, [elements, gridMode]);

  const loadBoardIntoCanvas = useCallback((board) => {
    skipNextSaveRef.current = true;
    const els = Array.isArray(board?.data?.elements) ? board.data.elements : [];
    const gr = board?.data?.grid || 'dots';
    setElements(els);
    setGridMode(gr);
    setHistory([els]);
    setHistoryIndex(0);
    setSelectedId(null);
    setEditingId(null);
    setSaveState('saved');
  }, []);

  // Fetch boards
  useEffect(() => {
    if (!projectId || !workspaceId) return;
    let mounted = true;
    setLoading(true);
    studioAPI
      .listBoards(projectId, workspaceId)
      .then(({ data }) => {
        if (!mounted) return;
        const list = Array.isArray(data) ? data : [];
        setBoards(list);
        if (list.length > 0) {
          setActiveBoardId(list[0].id);
          loadBoardIntoCanvas(list[0]);
        } else {
          setActiveBoardId(null);
          setElements([]);
        }
      })
      .catch((err) => {
        console.error('Failed to load boards:', err);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [projectId, workspaceId, loadBoardIntoCanvas]);

  // Real-time WebSocket sync for boards
  useEffect(() => {
    const onStudioEvent = (e) => {
      const { event, data } = e.detail || {};
      if (!data || String(data.workspace_id) !== String(workspaceId)) return;

      if (event === 'workspace_board_updated' && data.board) {
        const updated = data.board;
        setBoards((prev) => {
          const exists = prev.some((b) => String(b.id) === String(updated.id));
          return exists ? prev.map((b) => (String(b.id) === String(updated.id) ? updated : b)) : [updated, ...prev];
        });
        if (String(activeBoardIdRef.current) === String(updated.id) && !interactionRef.current) {
          skipNextSaveRef.current = true;
          const els = Array.isArray(updated.data?.elements) ? updated.data.elements : [];
          setElements(els);
          setGridMode(updated.data?.grid || 'dots');
          setSaveState('synced');
        }
      } else if (event === 'workspace_board_deleted' && data.board_id) {
        setBoards((prev) => prev.filter((b) => String(b.id) !== String(data.board_id)));
        if (String(activeBoardIdRef.current) === String(data.board_id)) {
          setActiveBoardId(null);
          setElements([]);
        }
      }
    };
    window.addEventListener('studnet:studio_event', onStudioEvent);
    return () => window.removeEventListener('studnet:studio_event', onStudioEvent);
  }, [workspaceId]);

  // Save to backend
  const persistBoard = useCallback(
    async (boardId, payloadData) => {
      if (!projectId || !workspaceId || !boardId) return;
      setSaveState('saving');
      try {
        const { data } = await studioAPI.updateBoard(projectId, workspaceId, boardId, {
          data: payloadData,
        });
        setBoards((prev) => prev.map((b) => (String(b.id) === String(data.id) ? data : b)));
        setSaveState('saved');
      } catch (err) {
        console.error('Failed to save board:', err);
        setSaveState('error');
      }
    },
    [projectId, workspaceId]
  );

  const scheduleSave = useCallback(
    (nextElements, nextGrid = gridMode) => {
      const boardId = activeBoardIdRef.current;
      if (!boardId) return;
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      setSaveState('saving');
      saveTimeoutRef.current = setTimeout(() => {
        persistBoard(boardId, { grid: nextGrid, elements: nextElements });
      }, 750);
    },
    [gridMode, persistBoard]
  );

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, []);

  const commitElements = useCallback(
    (nextElements, recordHistory = true) => {
      setElements(nextElements);
      if (recordHistory) {
        setHistory((prev) => {
          const sliced = prev.slice(0, historyIndex + 1);
          const next = [...sliced, nextElements].slice(-40);
          setHistoryIndex(next.length - 1);
          return next;
        });
      }
      scheduleSave(nextElements);
    },
    [historyIndex, scheduleSave]
  );

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    const prevIdx = historyIndex - 1;
    const snapshot = history[prevIdx];
    setHistoryIndex(prevIdx);
    setElements(snapshot);
    scheduleSave(snapshot);
  }, [history, historyIndex, scheduleSave]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    const snapshot = history[nextIdx];
    setHistoryIndex(nextIdx);
    setElements(snapshot);
    scheduleSave(snapshot);
  }, [history, historyIndex, scheduleSave]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedId) return;
    const next = elements.filter((el) => el.id !== selectedId);
    setSelectedId(null);
    setEditingId(null);
    commitElements(next);
  }, [selectedId, elements, commitElements]);

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedElement) return;
    const clone =
      selectedElement.type === 'arrow'
        ? {
            ...selectedElement,
            id: uid('el'),
            x: selectedElement.x + 28,
            y: selectedElement.y + 28,
            x2: selectedElement.x2 + 28,
            y2: selectedElement.y2 + 28,
          }
        : selectedElement.type === 'path'
        ? {
            ...selectedElement,
            id: uid('el'),
            points: (selectedElement.points || []).map((pt) => ({ x: pt.x + 28, y: pt.y + 28 })),
          }
        : {
            ...selectedElement,
            id: uid('el'),
            x: (selectedElement.x || 0) + 28,
            y: (selectedElement.y || 0) + 28,
          };
    const next = [...elements, clone];
    setSelectedId(clone.id);
    commitElements(next);
  }, [selectedElement, elements, commitElements]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      const inInput = tag === 'input' || tag === 'textarea' || e.target?.isContentEditable;

      if (e.code === 'Space' && !inInput) {
        e.preventDefault();
        setIsSpacePressed(true);
        return;
      }
      if (inInput) {
        if (e.key === 'Escape') {
          setEditingId(null);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (activeBoardIdRef.current) persistBoard(activeBoardIdRef.current, latestDataRef.current);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedId) {
          e.preventDefault();
          handleDeleteSelected();
        }
        return;
      }
      if (e.key === 'Escape') {
        setSelectedId(null);
        setEditingId(null);
        setTool('select');
        return;
      }

      const keyMap = {
        v: 'select',
        h: 'hand',
        s: 'sticky',
        r: 'rect',
        o: 'ellipse',
        d: 'diamond',
        f: 'frame',
        t: 'text',
        a: 'arrow',
        p: 'pen',
        e: 'eraser',
      };
      const mapped = keyMap[e.key.toLowerCase()];
      if (mapped && !e.ctrlKey && !e.metaKey && !e.altKey) {
        setTool(mapped);
      }
    };

    const onKeyUp = (e) => {
      if (e.code === 'Space') setIsSpacePressed(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleUndo, handleRedo, handleDuplicateSelected, handleDeleteSelected, persistBoard, selectedId]);

  // Convert client pointer coords -> canvas world coords
  const clientToWorld = useCallback(
    (clientX, clientY) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  // Create new board
  const handleCreateBoard = async (e) => {
    e?.preventDefault();
    if (!newBoardName.trim() || creatingBoard) return;
    setCreatingBoard(true);
    try {
      const { data } = await studioAPI.createBoard(projectId, workspaceId, {
        name: newBoardName.trim(),
        template: newBoardTemplate,
      });
      setBoards((prev) => [data, ...prev]);
      setActiveBoardId(data.id);
      loadBoardIntoCanvas(data);
      setNewBoardName('');
      setShowNewBoardModal(false);
    } catch (err) {
      console.error('Failed to create board:', err);
    } finally {
      setCreatingBoard(false);
    }
  };

  const handleQuickCreateTemplate = async (templateId, defaultName) => {
    setCreatingBoard(true);
    try {
      const { data } = await studioAPI.createBoard(projectId, workspaceId, {
        name: defaultName,
        template: templateId,
      });
      setBoards((prev) => [data, ...prev]);
      setActiveBoardId(data.id);
      loadBoardIntoCanvas(data);
    } catch (err) {
      console.error('Failed to create board:', err);
    } finally {
      setCreatingBoard(false);
    }
  };

  const handleSelectBoard = (board) => {
    if (String(board.id) === String(activeBoardId)) return;
    if (saveTimeoutRef.current && activeBoardIdRef.current) {
      clearTimeout(saveTimeoutRef.current);
      persistBoard(activeBoardIdRef.current, latestDataRef.current);
    }
    setActiveBoardId(board.id);
    loadBoardIntoCanvas(board);
    setPan({ x: 40, y: 40 });
    setZoom(1);
  };

  const handleRenameBoard = async () => {
    if (!activeBoard || !renameValue.trim()) {
      setRenamingBoard(false);
      return;
    }
    try {
      const { data } = await studioAPI.updateBoard(projectId, workspaceId, activeBoard.id, {
        name: renameValue.trim(),
      });
      setBoards((prev) => prev.map((b) => (String(b.id) === String(data.id) ? data : b)));
    } catch (err) {
      console.error('Rename failed:', err);
    } finally {
      setRenamingBoard(false);
    }
  };

  const handleDeleteBoard = async (boardId) => {
    if (!window.confirm('Удалить эту доску навсегда?')) return;
    try {
      await studioAPI.deleteBoard(projectId, workspaceId, boardId);
      const remaining = boards.filter((b) => String(b.id) !== String(boardId));
      setBoards(remaining);
      if (String(activeBoardId) === String(boardId)) {
        if (remaining.length > 0) {
          setActiveBoardId(remaining[0].id);
          loadBoardIntoCanvas(remaining[0]);
        } else {
          setActiveBoardId(null);
          setElements([]);
        }
      }
    } catch (err) {
      console.error('Delete board failed:', err);
    }
  };

  // Update single element property
  const updateElement = (id, patch, record = true) => {
    const next = elements.map((el) => (el.id === id ? { ...el, ...patch } : el));
    commitElements(next, record);
  };

  // Z-order
  const moveLayer = (direction) => {
    if (!selectedId) return;
    const idx = elements.findIndex((el) => el.id === selectedId);
    if (idx === -1) return;
    const copy = [...elements];
    const [item] = copy.splice(idx, 1);
    if (direction === 'front') copy.push(item);
    else copy.unshift(item);
    commitElements(copy);
  };

  // Import Kanban Task as visual card
  const handleImportTask = (task) => {
    const rect = containerRef.current?.getBoundingClientRect();
    const cx = rect ? (rect.width / 2 - pan.x) / zoom - 110 : 200;
    const cy = rect ? (rect.height / 2 - pan.y) / zoom - 55 : 200;
    const jitter = (Math.random() - 0.5) * 80;
    const st = STATUS_BADGE[task.status] || { label: task.status, color: '#a855f7' };
    const newEl = {
      id: uid('task'),
      type: 'task_card',
      x: Math.round(cx + jitter),
      y: Math.round(cy + jitter),
      w: 230,
      h: 112,
      text: task.title,
      status: st.label,
      priority: task.priority,
      taskId: task.id,
      fill: '#1e1b4b',
      stroke: st.color,
      textColor: '#ffffff',
    };
    commitElements([...elements, newEl]);
    setSelectedId(newEl.id);
    setTool('select');
    setShowTaskImport(false);
  };

  // Canvas pointer handlers
  const handleCanvasPointerDown = (e) => {
    if (e.button === 1 || tool === 'hand' || isSpacePressed) {
      e.preventDefault();
      interactionRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPan: { ...pan },
      };
      return;
    }

    if (e.button !== 0) return;

    const pt = clientToWorld(e.clientX, e.clientY);

    if (tool === 'select') {
      setSelectedId(null);
      setEditingId(null);
      return;
    }

    if (tool === 'eraser') {
      interactionRef.current = { mode: 'erase' };
      return;
    }

    if (tool === 'sticky') {
      const el = {
        id: uid('sticky'),
        type: 'sticky',
        x: Math.round(pt.x - 85),
        y: Math.round(pt.y - 65),
        w: 170,
        h: 130,
        text: 'Новая заметка',
        fill: activeStickyColor.fill,
        textColor: activeStickyColor.text,
      };
      commitElements([...elements, el]);
      setSelectedId(el.id);
      setEditingId(el.id);
      setTool('select');
      return;
    }

    if (tool === 'text') {
      const el = {
        id: uid('text'),
        type: 'text',
        x: Math.round(pt.x - 10),
        y: Math.round(pt.y - 16),
        w: 220,
        h: 44,
        text: 'Введите текст...',
        textColor: '#e2e8f0',
        fontSize: 18,
      };
      commitElements([...elements, el]);
      setSelectedId(el.id);
      setEditingId(el.id);
      setTool('select');
      return;
    }

    if (tool === 'rect' || tool === 'ellipse' || tool === 'diamond' || tool === 'frame') {
      const id = uid(tool);
      const isFrame = tool === 'frame';
      const newEl = {
        id,
        type: tool,
        x: Math.round(pt.x),
        y: Math.round(pt.y),
        w: 10,
        h: 10,
        text: isFrame ? 'Секция' : '',
        fill: isFrame ? 'rgba(139, 92, 246, 0.08)' : activeShapePalette.fill,
        stroke: isFrame ? '#8b5cf6' : activeShapePalette.stroke,
        textColor: isFrame ? '#c4b5fd' : activeShapePalette.text,
      };
      setElements((prev) => [...prev, newEl]);
      setSelectedId(id);
      interactionRef.current = { mode: 'draw_box', id, startPt: pt };
      return;
    }

    if (tool === 'arrow') {
      const id = uid('arrow');
      const newEl = {
        id,
        type: 'arrow',
        x: Math.round(pt.x),
        y: Math.round(pt.y),
        x2: Math.round(pt.x + 1),
        y2: Math.round(pt.y + 1),
        stroke: penColor,
        strokeWidth,
      };
      setElements((prev) => [...prev, newEl]);
      setSelectedId(id);
      interactionRef.current = { mode: 'draw_arrow', id };
      return;
    }

    if (tool === 'pen') {
      const id = uid('path');
      const newEl = {
        id,
        type: 'path',
        points: [{ x: Math.round(pt.x), y: Math.round(pt.y) }],
        stroke: penColor,
        strokeWidth,
      };
      setElements((prev) => [...prev, newEl]);
      interactionRef.current = { mode: 'draw_pen', id };
    }
  };

  const handleElementPointerDown = (e, el) => {
    if (tool === 'hand' || isSpacePressed || e.button === 1) return;
    e.stopPropagation();

    if (tool === 'eraser') {
      const next = elements.filter((item) => item.id !== el.id);
      commitElements(next);
      return;
    }

    if (tool !== 'select') return;
    if (editingId === el.id) return;

    setSelectedId(el.id);
    setEditingId(null);

    const pt = clientToWorld(e.clientX, e.clientY);
    interactionRef.current = {
      mode: 'move',
      id: el.id,
      startPt: pt,
      origEl: JSON.parse(JSON.stringify(el)),
      moved: false,
    };
  };

  const handleResizePointerDown = (e, el, handle = 'se') => {
    e.stopPropagation();
    const pt = clientToWorld(e.clientX, e.clientY);
    interactionRef.current = {
      mode: 'resize',
      handle,
      id: el.id,
      startPt: pt,
      origEl: JSON.parse(JSON.stringify(el)),
    };
  };

  const handleCanvasPointerMove = (e) => {
    const inter = interactionRef.current;
    if (!inter) return;

    if (inter.mode === 'pan') {
      const dx = e.clientX - inter.startX;
      const dy = e.clientY - inter.startY;
      setPan({ x: inter.origPan.x + dx, y: inter.origPan.y + dy });
      return;
    }

    const pt = clientToWorld(e.clientX, e.clientY);

    if (inter.mode === 'move') {
      const dx = Math.round(pt.x - inter.startPt.x);
      const dy = Math.round(pt.y - inter.startPt.y);
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) inter.moved = true;
      setElements((prev) =>
        prev.map((el) => {
          if (el.id !== inter.id) return el;
          if (el.type === 'arrow') {
            return {
              ...el,
              x: inter.origEl.x + dx,
              y: inter.origEl.y + dy,
              x2: inter.origEl.x2 + dx,
              y2: inter.origEl.y2 + dy,
            };
          }
          if (el.type === 'path') {
            return {
              ...el,
              points: (inter.origEl.points || []).map((p) => ({ x: p.x + dx, y: p.y + dy })),
            };
          }
          return { ...el, x: inter.origEl.x + dx, y: inter.origEl.y + dy };
        })
      );
      return;
    }

    if (inter.mode === 'resize') {
      const dx = Math.round(pt.x - inter.startPt.x);
      const dy = Math.round(pt.y - inter.startPt.y);
      setElements((prev) =>
        prev.map((el) => {
          if (el.id !== inter.id) return el;
          if (el.type === 'arrow') {
            if (inter.handle === 'start') return { ...el, x: Math.round(pt.x), y: Math.round(pt.y) };
            return { ...el, x2: Math.round(pt.x), y2: Math.round(pt.y) };
          }
          return {
            ...el,
            w: Math.max(60, inter.origEl.w + dx),
            h: Math.max(40, inter.origEl.h + dy),
          };
        })
      );
      return;
    }

    if (inter.mode === 'draw_box') {
      const x = Math.min(inter.startPt.x, pt.x);
      const y = Math.min(inter.startPt.y, pt.y);
      const w = Math.abs(pt.x - inter.startPt.x);
      const h = Math.abs(pt.y - inter.startPt.y);
      setElements((prev) =>
        prev.map((el) =>
          el.id === inter.id ? { ...el, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) } : el
        )
      );
      return;
    }

    if (inter.mode === 'draw_arrow') {
      setElements((prev) =>
        prev.map((el) => (el.id === inter.id ? { ...el, x2: Math.round(pt.x), y2: Math.round(pt.y) } : el))
      );
      return;
    }

    if (inter.mode === 'draw_pen') {
      setElements((prev) =>
        prev.map((el) => {
          if (el.id !== inter.id) return el;
          const pts = el.points || [];
          const last = pts[pts.length - 1];
          if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 3) return el;
          return { ...el, points: [...pts, { x: Math.round(pt.x), y: Math.round(pt.y) }] };
        })
      );
    }
  };

  const handleCanvasPointerUp = () => {
    const inter = interactionRef.current;
    if (!inter) return;
    interactionRef.current = null;

    if (inter.mode === 'pan' || inter.mode === 'erase') return;

    setElements((current) => {
      let normalized = current;
      if (inter.mode === 'draw_box') {
        normalized = current.map((el) => {
          if (el.id !== inter.id) return el;
          if ((el.w || 0) < 24 && (el.h || 0) < 24) {
            return {
              ...el,
              w: el.type === 'frame' ? 320 : 180,
              h: el.type === 'frame' ? 240 : 90,
            };
          }
          return el;
        });
        setTool('select');
      } else if (inter.mode === 'draw_arrow') {
        normalized = current.filter((el) => {
          if (el.id !== inter.id) return true;
          return Math.hypot((el.x2 || 0) - (el.x || 0), (el.y2 || 0) - (el.y || 0)) > 8;
        });
        setTool('select');
      }

      if (inter.mode === 'move' && !inter.moved) return normalized;

      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const next = [...sliced, normalized].slice(-40);
        setHistoryIndex(next.length - 1);
        return next;
      });
      scheduleSave(normalized);
      return normalized;
    });
  };

  const handleWheel = (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom((z) => Math.min(2.5, Math.max(0.25, Number((z + delta).toFixed(2)))));
    } else {
      setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
    }
  };

  const handleFitView = () => {
    if (!elements.length || !containerRef.current) {
      setPan({ x: 40, y: 40 });
      setZoom(1);
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    elements.forEach((el) => {
      if (el.type === 'arrow') {
        minX = Math.min(minX, el.x, el.x2);
        minY = Math.min(minY, el.y, el.y2);
        maxX = Math.max(maxX, el.x, el.x2);
        maxY = Math.max(maxY, el.y, el.y2);
      } else if (el.type === 'path') {
        (el.points || []).forEach((p) => {
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        });
      } else {
        minX = Math.min(minX, el.x || 0);
        minY = Math.min(minY, el.y || 0);
        maxX = Math.max(maxX, (el.x || 0) + (el.w || 160));
        maxY = Math.max(maxY, (el.y || 0) + (el.h || 100));
      }
    });
    if (!isFinite(minX)) return;
    const rect = containerRef.current.getBoundingClientRect();
    const contentW = Math.max(200, maxX - minX + 120);
    const contentH = Math.max(200, maxY - minY + 120);
    const nextZoom = Math.min(1.3, Math.max(0.3, Math.min(rect.width / contentW, rect.height / contentH)));
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({
      x: Math.round((rect.width - (maxX - minX) * nextZoom) / 2 - minX * nextZoom),
      y: Math.round((rect.height - (maxY - minY) * nextZoom) / 2 - minY * nextZoom),
    });
  };

  // Export board to PNG
  const handleExportPng = () => {
    if (!elements.length) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    elements.forEach((el) => {
      if (el.type === 'arrow') {
        minX = Math.min(minX, el.x, el.x2);
        minY = Math.min(minY, el.y, el.y2);
        maxX = Math.max(maxX, el.x, el.x2);
        maxY = Math.max(maxY, el.y, el.y2);
      } else if (el.type === 'path') {
        (el.points || []).forEach((p) => {
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        });
      } else {
        minX = Math.min(minX, el.x || 0);
        minY = Math.min(minY, el.y || 0);
        maxX = Math.max(maxX, (el.x || 0) + (el.w || 160));
        maxY = Math.max(maxY, (el.y || 0) + (el.h || 100));
      }
    });
    const pad = 60;
    const w = Math.max(600, Math.round(maxX - minX + pad * 2));
    const h = Math.max(400, Math.round(maxY - minY + pad * 2));
    const ox = -minX + pad;
    const oy = -minY + pad;

    const escapeXml = (s = '') =>
      String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const renderTextLines = (text, cx, cy, color, fontSize = 14) => {
      const lines = String(text || '').split('\n');
      const startY = cy - ((lines.length - 1) * (fontSize + 4)) / 2;
      return lines
        .map(
          (line, idx) =>
            `<text x="${cx}" y="${startY + idx * (fontSize + 4)}" text-anchor="middle" dominant-baseline="middle" fill="${color}" font-family="Inter, sans-serif" font-size="${fontSize}" font-weight="600">${escapeXml(line)}</text>`
        )
        .join('');
    };

    const shapesSvg = elements
      .map((el) => {
        if (el.type === 'frame') {
          return `<g><rect x="${el.x + ox}" y="${el.y + oy}" width="${el.w}" height="${el.h}" rx="16" fill="${el.fill || 'rgba(139,92,246,0.08)'}" stroke="${el.stroke || '#8b5cf6'}" stroke-width="2" stroke-dasharray="8 4"/><text x="${el.x + ox + 16}" y="${el.y + oy + 28}" fill="${el.stroke || '#c4b5fd'}" font-family="Inter, sans-serif" font-size="15" font-weight="700">${escapeXml(el.text)}</text></g>`;
        }
        if (el.type === 'sticky') {
          return `<g><rect x="${el.x + ox}" y="${el.y + oy}" width="${el.w}" height="${el.h}" rx="10" fill="${el.fill || '#fef08a'}" stroke="rgba(0,0,0,0.12)" stroke-width="1"/>${renderTextLines(el.text, el.x + ox + el.w / 2, el.y + oy + el.h / 2, el.textColor || '#1f2937', 13)}</g>`;
        }
        if (el.type === 'rect' || el.type === 'task_card') {
          return `<g><rect x="${el.x + ox}" y="${el.y + oy}" width="${el.w}" height="${el.h}" rx="14" fill="${el.fill || '#312e81'}" stroke="${el.stroke || '#818cf8'}" stroke-width="2"/>${renderTextLines(el.text, el.x + ox + el.w / 2, el.y + oy + el.h / 2, el.textColor || '#ffffff', 14)}</g>`;
        }
        if (el.type === 'ellipse') {
          return `<g><ellipse cx="${el.x + ox + el.w / 2}" cy="${el.y + oy + el.h / 2}" rx="${el.w / 2}" ry="${el.h / 2}" fill="${el.fill || '#065f46'}" stroke="${el.stroke || '#34d399'}" stroke-width="2"/>${renderTextLines(el.text, el.x + ox + el.w / 2, el.y + oy + el.h / 2, el.textColor || '#ffffff', 14)}</g>`;
        }
        if (el.type === 'diamond') {
          const cx = el.x + ox + el.w / 2;
          const cy = el.y + oy + el.h / 2;
          const pts = `${cx},${el.y + oy} ${el.x + ox + el.w},${cy} ${cx},${el.y + oy + el.h} ${el.x + ox},${cy}`;
          return `<g><polygon points="${pts}" fill="${el.fill || '#581c87'}" stroke="${el.stroke || '#c084fc'}" stroke-width="2"/>${renderTextLines(el.text, cx, cy, el.textColor || '#ffffff', 13)}</g>`;
        }
        if (el.type === 'text') {
          return `<text x="${el.x + ox}" y="${el.y + oy + 22}" fill="${el.textColor || '#f8fafc'}" font-family="Inter, sans-serif" font-size="${el.fontSize || 18}" font-weight="600">${escapeXml(el.text)}</text>`;
        }
        if (el.type === 'arrow') {
          return `<line x1="${el.x + ox}" y1="${el.y + oy}" x2="${el.x2 + ox}" y2="${el.y2 + oy}" stroke="${el.stroke || '#a78bfa'}" stroke-width="${el.strokeWidth || 2.5}" marker-end="url(#export-arrow)"/>`;
        }
        if (el.type === 'path') {
          const shifted = (el.points || []).map((p) => ({ x: p.x + ox, y: p.y + oy }));
          return `<path d="${pointsToSvgPath(shifted)}" fill="none" stroke="${el.stroke || '#a855f7'}" stroke-width="${el.strokeWidth || 3}" stroke-linecap="round" stroke-linejoin="round"/>`;
        }
        return '';
      })
      .join('');

    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <defs>
        <marker id="export-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#a78bfa" />
        </marker>
      </defs>
      <rect width="100%" height="100%" fill="#111114"/>
      ${shapesSvg}
    </svg>`;

    const img = new Image();
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w * 2;
      canvas.height = h * 2;
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `${(activeBoard?.name || 'whiteboard').replace(/\s+/g, '_')}.png`;
      a.click();
    };
    img.src = url;
  };

  const cycleGrid = () => {
    const next = gridMode === 'dots' ? 'lines' : gridMode === 'lines' ? 'none' : 'dots';
    setGridMode(next);
    scheduleSave(elements, next);
  };

  const tools = [
    { id: 'select', icon: FiMousePointer, label: 'Выбор (V)' },
    { id: 'hand', icon: FiMove, label: 'Рука / Панорама (H)' },
    { id: 'sticky', icon: FaStickyNote, label: 'Стикер (S)' },
    { id: 'rect', icon: FiSquare, label: 'Прямоугольник (R)' },
    { id: 'ellipse', icon: FiCircle, label: 'Эллипс (O)' },
    { id: 'diamond', icon: FiLayers, label: 'Ромб / Условие (D)' },
    { id: 'frame', icon: FiLayout, label: 'Фрейм / Секция (F)' },
    { id: 'text', icon: FiType, label: 'Текст (T)' },
    { id: 'arrow', icon: FiArrowUpRight, label: 'Стрелка (A)' },
    { id: 'pen', icon: FiEdit2, label: 'Маркер (P)' },
    { id: 'eraser', icon: FaEraser, label: 'Ластик (E)' },
  ];

  // Grid background style
  const gridBgStyle = useMemo(() => {
    const size = 24 * zoom;
    if (gridMode === 'dots') {
      return {
        backgroundImage: 'radial-gradient(circle, rgba(148,163,184,0.28) 1.25px, transparent 1.25px)',
        backgroundSize: `${size}px ${size}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      };
    }
    if (gridMode === 'lines') {
      return {
        backgroundImage:
          'linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)',
        backgroundSize: `${size}px ${size}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      };
    }
    return {};
  }, [gridMode, pan, zoom]);

  const cursorClass =
    tool === 'hand' || isSpacePressed
      ? 'cursor-grab active:cursor-grabbing'
      : tool === 'select'
      ? 'cursor-default'
      : tool === 'eraser'
      ? 'cursor-not-allowed'
      : 'cursor-crosshair';

  if (loading) {
    return (
      <div className="h-[68vh] rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-violet-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-mono text-zinc-500">Загрузка интерактивных досок...</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] ${
        isFullscreen ? 'fixed inset-2 sm:inset-3 z-50 h-auto' : 'h-[72vh] sm:h-[78vh] min-h-[480px] sm:min-h-[600px]'
      }`}
    >
      {/* Top Board Switcher & Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-zinc-50 dark:bg-[#18181b] border-b border-zinc-200 dark:border-zinc-800">
        {/* Left: Board Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full sm:max-w-[55%] py-0.5">
          {boards.map((b) => {
            const isActive = String(b.id) === String(activeBoardId);
            return (
              <div
                key={b.id}
                onClick={() => handleSelectBoard(b)}
                className={`group flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer shrink-0 transition-all ${
                  isActive
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'bg-white dark:bg-gray-800/70 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700/70'
                }`}
              >
                {isActive && renamingBoard ? (
                  <input
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onBlur={handleRenameBoard}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRenameBoard();
                      if (e.key === 'Escape') setRenamingBoard(false);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="bg-purple-700 text-white px-1.5 py-0.5 rounded outline-none w-32 text-xs"
                  />
                ) : (
                  <span
                    onDoubleClick={(e) => {
                      if (!isActive) return;
                      e.stopPropagation();
                      setRenameValue(b.name);
                      setRenamingBoard(true);
                    }}
                    title="Двойной клик для переименования"
                  >
                    {b.name}
                  </span>
                )}
                {isActive && !renamingBoard && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteBoard(b.id);
                    }}
                    className="opacity-70 hover:opacity-100 ml-1"
                    title="Удалить доску"
                  >
                    <FiX size={12} />
                  </button>
                )}
              </div>
            );
          })}
          <button
            onClick={() => setShowNewBoardModal(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-purple-600/15 hover:bg-purple-600/25 text-purple-600 dark:text-purple-400 shrink-0 transition-colors"
          >
            <FiPlus size={14} />
            Новая доска
          </button>
        </div>

        {/* Right: Actions */}
        {activeBoard && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Save status */}
            <span
              className={`text-[11px] px-2 py-1 rounded-lg font-medium flex items-center gap-1 ${
                saveState === 'saving'
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : saveState === 'error'
                  ? 'bg-red-500/15 text-red-500'
                  : saveState === 'synced'
                  ? 'bg-blue-500/15 text-blue-500'
                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {saveState === 'saving' ? (
                'Сохранение...'
              ) : saveState === 'error' ? (
                'Ошибка сохранения'
              ) : saveState === 'synced' ? (
                <>
                  <FiCheck size={12} /> Синхронизировано
                </>
              ) : (
                <>
                  <FiCheck size={12} /> Сохранено
                </>
              )}
            </span>

            {/* Undo/Redo */}
            <div className="flex items-center bg-white dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl p-0.5">
              <button
                onClick={handleUndo}
                disabled={historyIndex <= 0}
                className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-35"
                title="Отменить (Ctrl+Z)"
              >
                <FiRotateCcw size={14} />
              </button>
              <button
                onClick={handleRedo}
                disabled={historyIndex >= history.length - 1}
                className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-35"
                title="Повторить (Ctrl+Shift+Z)"
              >
                <FiRotateCw size={14} />
              </button>
            </div>

            {/* Import tasks button */}
            <div className="relative">
              <button
                onClick={() => setShowTaskImport((v) => !v)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-600 dark:text-indigo-300 transition-colors"
                title="Перенести задачу с Канбана на доску"
              >
                <FaTasks size={12} />
                <span className="hidden md:inline">Задачи</span>
              </button>
              {showTaskImport && (
                <div className="absolute right-0 top-full mt-2 w-72 max-h-72 overflow-y-auto bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl p-2 z-30">
                  <div className="flex items-center justify-between px-2 py-1 mb-1 border-b border-gray-200 dark:border-gray-800">
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                      Импорт задачи на доску
                    </span>
                    <button onClick={() => setShowTaskImport(false)} className="text-gray-400 hover:text-gray-600">
                      <FiX size={13} />
                    </button>
                  </div>
                  {tasks.length === 0 ? (
                    <p className="text-xs text-gray-500 p-2">В воркспейсе пока нет задач</p>
                  ) : (
                    <div className="space-y-1">
                      {tasks.map((t) => (
                        <button
                          key={t.id}
                          onClick={() => handleImportTask(t)}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-purple-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-between gap-2"
                        >
                          <span className="text-xs text-gray-800 dark:text-gray-200 truncate">{t.title}</span>
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: STATUS_BADGE[t.status]?.color || '#a855f7' }}
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={cycleGrid}
              className="p-1.5 rounded-xl bg-white dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:text-purple-500"
              title={`Сетка: ${gridMode}`}
            >
              <FiGrid size={14} />
            </button>

            <button
              onClick={() => persistBoard(activeBoard.id, { grid: gridMode, elements })}
              className="p-1.5 rounded-xl bg-white dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:text-emerald-500"
              title="Сохранить (Ctrl+S)"
            >
              <FiSave size={14} />
            </button>

            <button
              onClick={handleExportPng}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-purple-500"
              title="Экспорт в PNG"
            >
              <FiDownload size={13} />
              <span className="hidden sm:inline">PNG</span>
            </button>

            <button
              onClick={() => setIsFullscreen((v) => !v)}
              className="p-1.5 rounded-xl bg-white dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:text-purple-500"
              title={isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}
            >
              {isFullscreen ? <FiMinimize2 size={14} /> : <FiMaximize2 size={14} />}
            </button>
          </div>
        )}
      </div>

      {/* Empty State when no boards exist yet */}
      {!activeBoard ? (
        <div className="flex-1 flex flex-col items-center justify-center p-5 sm:p-6 text-center bg-[#f7f7f9] dark:bg-[#09090b] overflow-y-auto">
          <div className="w-12 h-12 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-violet-600 dark:text-violet-400 mb-4">
            <FiLayout size={22} />
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 mb-1.5">
            Интерактивная доска StudNet
          </h3>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-md mb-6">
            Проектируйте архитектуру систем, схемы потоков и концепт-карты вместе с командой прямо в рабочем пространстве.
          </p>
          <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-3 max-w-2xl w-full">
            {BOARD_TEMPLATES.map((tpl) => {
              const Icon = tpl.icon;
              return (
                <button
                  key={tpl.id}
                  disabled={creatingBoard}
                  onClick={() => handleQuickCreateTemplate(tpl.id, tpl.name)}
                  className="p-4 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 text-left transition-colors group"
                >
                  <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-600 dark:text-zinc-300 group-hover:text-violet-600 dark:group-hover:text-violet-400 mb-2.5">
                    <Icon size={15} />
                  </div>
                  <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 group-hover:text-violet-600 dark:group-hover:text-violet-400">
                    {tpl.name}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{tpl.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Interactive Infinite Canvas Container (touch-none prevents mobile page scroll while drawing/panning) */
        <div
          ref={containerRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onWheel={handleWheel}
          style={gridBgStyle}
          className={`relative flex-1 overflow-hidden select-none touch-none bg-[#f7f7f9] dark:bg-[#09090b] ${cursorClass}`}
        >
          {/* Floating Tool Palette (Horizontal bottom bar on mobile, vertical left rail on sm+) */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute left-2 right-2 bottom-14 sm:bottom-auto sm:right-auto sm:left-3 sm:top-1/2 sm:-translate-y-1/2 z-20 flex flex-row sm:flex-col gap-1 p-1.5 rounded-xl bg-white/95 dark:bg-[#111114]/95 backdrop-blur border border-zinc-200 dark:border-zinc-800 shadow-lg overflow-x-auto no-scrollbar"
          >
            {tools.map((t) => {
              const Icon = t.icon;
              const active = tool === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTool(t.id)}
                  title={t.label}
                  className={`p-2 sm:p-2.5 rounded-lg shrink-0 transition-colors ${
                    active
                      ? 'bg-violet-600 text-white'
                      : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Icon size={15} />
                </button>
              );
            })}
          </div>

          {/* Floating Contextual Style Bar (Top Center) */}
          {(selectedElement || tool === 'sticky' || tool === 'pen' || tool === 'arrow' || tool === 'rect' || tool === 'ellipse' || tool === 'diamond') && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-2.5 left-1/2 -translate-x-1/2 max-w-[94%] overflow-x-auto no-scrollbar z-20 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/95 dark:bg-[#111114]/95 backdrop-blur border border-zinc-200 dark:border-zinc-800 shadow-lg"
            >
              {/* Sticky colors */}
              {(tool === 'sticky' || selectedElement?.type === 'sticky') && (
                <div className="flex items-center gap-1.5">
                  {STICKY_COLORS.map((c) => (
                    <button
                      key={c.fill}
                      onClick={() => {
                        setActiveStickyColor(c);
                        if (selectedElement?.type === 'sticky') {
                          updateElement(selectedElement.id, { fill: c.fill, textColor: c.text });
                        }
                      }}
                      title={c.label}
                      className={`w-5 h-5 rounded-full border-2 transition-transform hover:scale-110 ${
                        (selectedElement?.fill || activeStickyColor.fill) === c.fill
                          ? 'border-purple-500 scale-110'
                          : 'border-black/10'
                      }`}
                      style={{ backgroundColor: c.fill }}
                    />
                  ))}
                </div>
              )}

              {/* Shape palettes */}
              {(['rect', 'ellipse', 'diamond'].includes(tool) ||
                ['rect', 'ellipse', 'diamond', 'frame', 'task_card'].includes(selectedElement?.type)) && (
                <div className="flex items-center gap-1.5">
                  {SHAPE_PALETTES.map((p, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setActiveShapePalette(p);
                        if (selectedElement) {
                          updateElement(selectedElement.id, {
                            fill: selectedElement.type === 'frame' ? `${p.stroke}18` : p.fill,
                            stroke: p.stroke,
                            textColor: p.text,
                          });
                        }
                      }}
                      className="w-5 h-5 rounded-full border-2 transition-transform hover:scale-110"
                      style={{ backgroundColor: p.fill, borderColor: p.stroke }}
                    />
                  ))}
                </div>
              )}

              {/* Pen / Arrow colors & width */}
              {(tool === 'pen' ||
                tool === 'arrow' ||
                selectedElement?.type === 'pen' ||
                selectedElement?.type === 'path' ||
                selectedElement?.type === 'arrow' ||
                selectedElement?.type === 'text') && (
                <div className="flex items-center gap-1.5">
                  {PEN_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => {
                        setPenColor(c);
                        if (selectedElement) {
                          if (selectedElement.type === 'text') updateElement(selectedElement.id, { textColor: c });
                          else updateElement(selectedElement.id, { stroke: c });
                        }
                      }}
                      className={`w-5 h-5 rounded-full border transition-transform hover:scale-110 ${
                        penColor === c ? 'ring-2 ring-purple-500 scale-110' : 'border-gray-500/40'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  {selectedElement?.type !== 'text' && (
                    <select
                      value={selectedElement?.strokeWidth || strokeWidth}
                      onChange={(e) => {
                        const w = Number(e.target.value);
                        setStrokeWidth(w);
                        if (selectedElement) updateElement(selectedElement.id, { strokeWidth: w });
                      }}
                      className="ml-1 text-xs bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200 rounded-lg px-1.5 py-0.5 border border-gray-300 dark:border-gray-700"
                    >
                      <option value={2}>2px</option>
                      <option value={3}>3px</option>
                      <option value={5}>5px</option>
                      <option value={8}>8px</option>
                    </select>
                  )}
                </div>
              )}

              {/* Selected Element Actions */}
              {selectedElement && (
                <>
                  <div className="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-0.5" />
                  <button
                    onClick={handleDuplicateSelected}
                    className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                    title="Дублировать (Ctrl+D)"
                  >
                    <FiCopy size={14} />
                  </button>
                  <button
                    onClick={() => moveLayer('front')}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                    title="На передний план"
                  >
                    Вверх
                  </button>
                  <button
                    onClick={() => moveLayer('back')}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                    title="На задний план"
                  >
                    Вниз
                  </button>
                  <button
                    onClick={handleDeleteSelected}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/15"
                    title="Удалить (Del)"
                  >
                    <FiTrash2 size={14} />
                  </button>
                </>
              )}
            </div>
          )}

          {/* World Transform Layer */}
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
            }}
            className="absolute inset-0 pointer-events-none"
          >
            {/* SVG Layer for Arrows & Freehand Pen Paths */}
            <svg
              ref={svgRef}
              className="overflow-visible absolute top-0 left-0 w-1 h-1 pointer-events-none"
            >
              <defs>
                <marker
                  id="wb-arrow-head"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke" />
                </marker>
              </defs>

              {elements.map((el) => {
                const isSelected = el.id === selectedId;
                if (el.type === 'arrow') {
                  return (
                    <g key={el.id} className="pointer-events-auto">
                      {/* Wider invisible hit area */}
                      <line
                        x1={el.x}
                        y1={el.y}
                        x2={el.x2}
                        y2={el.y2}
                        stroke="transparent"
                        strokeWidth={16}
                        className="cursor-pointer"
                        onPointerDown={(e) => handleElementPointerDown(e, el)}
                      />
                      <line
                        x1={el.x}
                        y1={el.y}
                        x2={el.x2}
                        y2={el.y2}
                        stroke={el.stroke || '#a78bfa'}
                        strokeWidth={el.strokeWidth || 2.5}
                        markerEnd="url(#wb-arrow-head)"
                        className="pointer-events-none"
                      />
                      {isSelected && (
                        <>
                          <circle
                            cx={el.x}
                            cy={el.y}
                            r={6}
                            fill="#ffffff"
                            stroke="#8b5cf6"
                            strokeWidth={2}
                            className="cursor-move"
                            onPointerDown={(e) => handleResizePointerDown(e, el, 'start')}
                          />
                          <circle
                            cx={el.x2}
                            cy={el.y2}
                            r={6}
                            fill="#ffffff"
                            stroke="#8b5cf6"
                            strokeWidth={2}
                            className="cursor-move"
                            onPointerDown={(e) => handleResizePointerDown(e, el, 'end')}
                          />
                        </>
                      )}
                    </g>
                  );
                }

                if (el.type === 'path') {
                  const d = pointsToSvgPath(el.points);
                  return (
                    <g key={el.id} className="pointer-events-auto">
                      <path
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14}
                        className="cursor-pointer"
                        onPointerDown={(e) => handleElementPointerDown(e, el)}
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={el.stroke || '#a855f7'}
                        strokeWidth={el.strokeWidth || 3}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="pointer-events-none"
                        style={isSelected ? { filter: 'drop-shadow(0 0 6px #a855f7)' } : undefined}
                      />
                    </g>
                  );
                }
                return null;
              })}
            </svg>

            {/* HTML Layer for Frames, Stickies, Shapes, Text & Task Cards */}
            {elements.map((el) => {
              if (el.type === 'arrow' || el.type === 'path') return null;
              const isSelected = el.id === selectedId;
              const isEditing = el.id === editingId;

              const commonStyle = {
                left: el.x,
                top: el.y,
                width: el.w,
                height: el.h,
              };

              return (
                <div
                  key={el.id}
                  style={commonStyle}
                  onPointerDown={(e) => handleElementPointerDown(e, el)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (tool === 'select') {
                      setSelectedId(el.id);
                      setEditingId(el.id);
                    }
                  }}
                  className={`absolute pointer-events-auto group ${
                    isSelected ? 'ring-2 ring-purple-500 ring-offset-2 ring-offset-transparent z-10' : ''
                  }`}
                >
                  {/* FRAME */}
                  {el.type === 'frame' && (
                    <div
                      className="w-full h-full rounded-2xl border-2 border-dashed p-3 flex flex-col"
                      style={{
                        backgroundColor: el.fill || 'rgba(139,92,246,0.08)',
                        borderColor: el.stroke || '#8b5cf6',
                      }}
                    >
                      {isEditing ? (
                        <input
                          autoFocus
                          value={el.text || ''}
                          onChange={(e) => updateElement(el.id, { text: e.target.value }, false)}
                          onBlur={() => {
                            setEditingId(null);
                            commitElements(elements);
                          }}
                          className="bg-transparent font-bold text-sm outline-none w-full"
                          style={{ color: el.stroke || '#c4b5fd' }}
                        />
                      ) : (
                        <div className="font-bold text-sm truncate" style={{ color: el.stroke || '#c4b5fd' }}>
                          {el.text || 'Секция'}
                        </div>
                      )}
                    </div>
                  )}

                  {/* STICKY NOTE */}
                  {el.type === 'sticky' && (
                    <div
                      className="w-full h-full rounded-xl p-3 shadow-lg flex items-center justify-center text-center transition-shadow"
                      style={{
                        backgroundColor: el.fill || '#fef08a',
                        color: el.textColor || '#1f2937',
                        boxShadow: '0 8px 20px rgba(0,0,0,0.18)',
                      }}
                    >
                      {isEditing ? (
                        <textarea
                          autoFocus
                          value={el.text || ''}
                          onChange={(e) => updateElement(el.id, { text: e.target.value }, false)}
                          onBlur={() => {
                            setEditingId(null);
                            commitElements(elements);
                          }}
                          className="w-full h-full bg-transparent resize-none outline-none text-center text-sm font-medium leading-snug"
                          style={{ color: el.textColor || '#1f2937' }}
                        />
                      ) : (
                        <div className="text-sm font-medium leading-snug whitespace-pre-wrap break-words overflow-hidden">
                          {el.text || 'Двойной клик...'}
                        </div>
                      )}
                    </div>
                  )}

                  {/* RECT */}
                  {el.type === 'rect' && (
                    <div
                      className="w-full h-full rounded-2xl border-2 px-3 py-2 flex items-center justify-center text-center shadow-md"
                      style={{
                        backgroundColor: el.fill || '#312e81',
                        borderColor: el.stroke || '#818cf8',
                        color: el.textColor || '#ffffff',
                      }}
                    >
                      {isEditing ? (
                        <textarea
                          autoFocus
                          value={el.text || ''}
                          onChange={(e) => updateElement(el.id, { text: e.target.value }, false)}
                          onBlur={() => {
                            setEditingId(null);
                            commitElements(elements);
                          }}
                          className="w-full h-full bg-transparent resize-none outline-none text-center text-sm font-semibold"
                          style={{ color: el.textColor || '#ffffff' }}
                        />
                      ) : (
                        <div className="text-sm font-semibold whitespace-pre-wrap break-words">
                          {el.text}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ELLIPSE */}
                  {el.type === 'ellipse' && (
                    <div
                      className="w-full h-full rounded-full border-2 px-4 py-2 flex items-center justify-center text-center shadow-md"
                      style={{
                        backgroundColor: el.fill || '#065f46',
                        borderColor: el.stroke || '#34d399',
                        color: el.textColor || '#ffffff',
                      }}
                    >
                      {isEditing ? (
                        <textarea
                          autoFocus
                          value={el.text || ''}
                          onChange={(e) => updateElement(el.id, { text: e.target.value }, false)}
                          onBlur={() => {
                            setEditingId(null);
                            commitElements(elements);
                          }}
                          className="w-full h-full bg-transparent resize-none outline-none text-center text-sm font-semibold"
                          style={{ color: el.textColor || '#ffffff' }}
                        />
                      ) : (
                        <div className="text-sm font-semibold whitespace-pre-wrap break-words">
                          {el.text}
                        </div>
                      )}
                    </div>
                  )}

                  {/* DIAMOND */}
                  {el.type === 'diamond' && (
                    <div className="w-full h-full relative flex items-center justify-center">
                      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                        <polygon
                          points="50,2 98,50 50,98 2,50"
                          fill={el.fill || '#581c87'}
                          stroke={el.stroke || '#c084fc'}
                          strokeWidth="2.5"
                        />
                      </svg>
                      <div className="relative z-10 px-6 text-center" style={{ color: el.textColor || '#ffffff' }}>
                        {isEditing ? (
                          <input
                            autoFocus
                            value={el.text || ''}
                            onChange={(e) => updateElement(el.id, { text: e.target.value }, false)}
                            onBlur={() => {
                              setEditingId(null);
                              commitElements(elements);
                            }}
                            className="w-full bg-transparent outline-none text-center text-xs font-semibold"
                            style={{ color: el.textColor || '#ffffff' }}
                          />
                        ) : (
                          <span className="text-xs font-semibold whitespace-pre-wrap">{el.text}</span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* FREE TEXT */}
                  {el.type === 'text' && (
                    <div className="w-full h-full flex items-center px-1">
                      {isEditing ? (
                        <textarea
                          autoFocus
                          value={el.text || ''}
                          onChange={(e) => updateElement(el.id, { text: e.target.value }, false)}
                          onBlur={() => {
                            setEditingId(null);
                            commitElements(elements);
                          }}
                          className="w-full h-full bg-transparent resize-none outline-none font-semibold"
                          style={{ color: el.textColor || '#e2e8f0', fontSize: el.fontSize || 18 }}
                        />
                      ) : (
                        <div
                          className="font-semibold whitespace-pre-wrap break-words"
                          style={{ color: el.textColor || '#e2e8f0', fontSize: el.fontSize || 18 }}
                        >
                          {el.text || 'Текст'}
                        </div>
                      )}
                    </div>
                  )}

                  {/* IMPORTED KANBAN TASK CARD */}
                  {el.type === 'task_card' && (
                    <div
                      className="w-full h-full rounded-2xl border-2 p-3 flex flex-col justify-between shadow-lg"
                      style={{
                        backgroundColor: el.fill || '#1e1b4b',
                        borderColor: el.stroke || '#a78bfa',
                        color: el.textColor || '#ffffff',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: `${el.stroke || '#a78bfa'}33`, color: el.stroke || '#c4b5fd' }}
                        >
                          {el.status || 'Задача'}
                        </span>
                        <span className="text-[10px] opacity-70 uppercase">{el.priority}</span>
                      </div>
                      <div className="text-xs font-semibold line-clamp-3 mt-1">{el.text}</div>
                    </div>
                  )}

                  {/* Resize handle */}
                  {isSelected && !isEditing && (
                    <div
                      onPointerDown={(e) => handleResizePointerDown(e, el, 'se')}
                      className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-white border-2 border-purple-600 rounded-sm cursor-nwse-resize shadow"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Bottom-Right Zoom Controls & Help Hint */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 px-2 py-1.5 rounded-2xl bg-white/95 dark:bg-[#131829]/95 backdrop-blur border border-gray-200 dark:border-gray-700/80 shadow-xl"
          >
            <button
              onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.15).toFixed(2))))}
              className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
              title="Отдалить"
            >
              <FiZoomOut size={14} />
            </button>
            <button
              onClick={() => setZoom(1)}
              className="px-2 py-1 rounded-lg text-xs font-mono font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
              title="Сбросить масштаб 100%"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
              className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
              title="Приблизить"
            >
              <FiZoomIn size={14} />
            </button>
            <div className="w-px h-4 bg-gray-200 dark:bg-gray-700" />
            <button
              onClick={handleFitView}
              className="px-2 py-1 rounded-lg text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
              title="Поместить всё на экран"
            >
              Вместить
            </button>
          </div>

          {/* Bottom-Left Hint */}
          <div className="hidden md:flex absolute bottom-3 left-16 z-10 items-center gap-2 px-3 py-1 rounded-xl bg-white/80 dark:bg-[#131829]/80 backdrop-blur text-[11px] text-gray-500 dark:text-gray-400 border border-gray-200/60 dark:border-gray-800 pointer-events-none">
            <span>Двойной клик — текст</span>
            <span>•</span>
            <span>Space + drag — панорама</span>
            <span>•</span>
            <span>Ctrl + колёсико — зум</span>
            <span>•</span>
            <span>Элементов: {elements.length}</span>
          </div>
        </div>
      )}

      {/* New Board Modal */}
      {showNewBoardModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <FiFileText className="text-purple-500" /> Создать интерактивную доску
              </h3>
              <button onClick={() => setShowNewBoardModal(false)} className="text-gray-400 hover:text-gray-600">
                <FiX size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateBoard} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Название доски *
                </label>
                <input
                  type="text"
                  required
                  value={newBoardName}
                  onChange={(e) => setNewBoardName(e.target.value)}
                  placeholder="Например: Архитектура MVP или Брейншторм спринта"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white outline-none focus:border-purple-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Стартовый шаблон
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {BOARD_TEMPLATES.map((tpl) => {
                    const Icon = tpl.icon;
                    return (
                      <button
                        type="button"
                        key={tpl.id}
                        onClick={() => setNewBoardTemplate(tpl.id)}
                        className={`p-3 rounded-lg border text-left transition-colors ${
                          newBoardTemplate === tpl.id
                            ? 'border-violet-600 bg-violet-500/10'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-violet-500/50'
                        }`}
                      >
                        <div className="w-7 h-7 rounded-md bg-zinc-100 dark:bg-[#18181b] flex items-center justify-center text-zinc-700 dark:text-zinc-300 mb-1.5">
                          <Icon size={14} />
                        </div>
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{tpl.name}</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-0.5">{tpl.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewBoardModal(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-sm font-medium"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={creatingBoard || !newBoardName.trim()}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm font-medium"
                >
                  {creatingBoard ? 'Создание...' : 'Создать доску'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
