import { useState, useEffect, useCallback, useRef, type FC } from 'react';
import { createPortal } from 'react-dom';
import AssetPanel from './panels/Asset';
import AttachmentPanel from './panels/Attachment';
import PostAttachments from './panels/PostAttachments';
import { invalidateAttachmentCache } from '~/lib/editor/attachments';
import StickerPanel from '~/components/editor/shared/StickerPanel';
import ImageGenPanel from './panels/ImageGen';
import PostList from './PostList';
import MdxEditor, { type MdxEditorHandle } from './Mdx';
import PreviewPanel from './panels/Preview';
import Toolbar from './Toolbar';
import ContextMenu from './panels/Context';
import CreatePostModal from './panels/CreatePost';
import ShortcutPanel from './panels/Shortcut';
import AIDiffPanel from './panels/AIDiff';
import GitCommitModal from './panels/GitCommit';
import { EDITOR_TOKENS as T } from '~/components/editor/shared/editor-tokens';
import { persistEditorState, restoreEditorState } from '~/lib/editor/utils';
import { setStickerPickerCallback } from '~/lib/editor/autocomplete';
import StickerPicker from '~/components/editor/shared/StickerPicker';
import EnvConfigPanel from './panels/EnvConfig';
import PostImageManager from './panels/ImageManager';
import WechatExportModal from './panels/WechatExport';
import { setFrontmatterSlug, setFrontmatterAllTags } from '~/lib/editor/frontmatter-ext';

interface PostInfo {
  slug: string;
  title: string;
  tags: string[];
  category: string;
  pubDate: string;
}

interface LiveEditorState {
  posts: PostInfo[];
  selectedSlug: string | null;
  content: string;
  savedContent: string;
  isDirty: boolean;
  isLoading: boolean;
  error: string | null;
  previewKey: number;
}

interface AIState {
  isActive: boolean;
  isStreaming: boolean;
  originalText: string;
  suggestedText: string;
  selectionFrom: number;
  selectionTo: number;
  position: { top: number; left: number };
  abortController: AbortController | null;
}

const LiveEditor: FC = () => {
  const [state, setState] = useState<LiveEditorState>({
    posts: [],
    selectedSlug: null,
    content: '',
    savedContent: '',
    isDirty: false,
    isLoading: false,
    error: null,
    previewKey: 0,
  });

  const [activeFormats, setActiveFormats] = useState<Set<string>>(new Set());
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [contextHasSelection, setContextHasSelection] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);

  const [sidebarTab, setSidebarTab] = useState<'posts' | 'assets' | 'attachments'>(() => {
    const saved = restoreEditorState('sidebarTab');
    return saved === 'assets' || saved === 'attachments' ? saved : 'posts';
  });
  const [scrollRatio, setScrollRatio] = useState(0);
  const [showFilePanel, setShowFilePanel] = useState(false);
  const [filePanelClosing, setFilePanelClosing] = useState(false);
  const [assetRefreshKey, setAssetRefreshKey] = useState(0);
  const [attachmentRefreshKey, setAttachmentRefreshKey] = useState(0);
  const [showPostAttachments, setShowPostAttachments] = useState(false);
  const [gitPending, setGitPending] = useState<{ slug: string; title: string; files: string[]; action: 'add' | 'update' | 'delete' }[]>([]);
  const [gitCommitting, setGitCommitting] = useState(false);
  const [showGitModal, setShowGitModal] = useState(false);
  const [showStickerPanel, setShowStickerPanel] = useState(false);
  const [imageGenContext, setImageGenContext] = useState<{ text: string } | null>(null);
  const [showEnvConfig, setShowEnvConfig] = useState(false);
  const [showImageRail, setShowImageRail] = useState(false);
  const [showWechatExport, setShowWechatExport] = useState(false);
  const [stickerPicker, setStickerPicker] = useState<{
    pos: { x: number; y: number }; isBlock: boolean;
  } | null>(null);

  const [aiState, setAiState] = useState<AIState>({
    isActive: false, isStreaming: false,
    originalText: '', suggestedText: '',
    selectionFrom: 0, selectionTo: 0,
    position: { top: 0, left: 0 },
    abortController: null,
  });

  const editorRef = useRef<MdxEditorHandle>(null);

  // Animated close for file panel overlay
  const closeFilePanel = useCallback(() => {
    setFilePanelClosing(true);
    setTimeout(() => {
      setShowFilePanel(false);
      setFilePanelClosing(false);
    }, 200);
  }, []);

  const handleAttachmentsChanged = useCallback(() => {
    invalidateAttachmentCache();
    setAttachmentRefreshKey((key) => key + 1);
    setState((current) => ({ ...current, previewKey: current.previewKey + 1 }));
  }, []);

  useEffect(() => {
    if (!import.meta.hot) return;
    import.meta.hot.on('attachments:updated', handleAttachmentsChanged);
    return () => import.meta.hot?.off('attachments:updated', handleAttachmentsChanged);
  }, [handleAttachmentsChanged]);

  const handleInsertAttachment = useCallback((markdown: string) => {
    if (!state.selectedSlug || !editorRef.current) {
      setState((current) => ({ ...current, error: '请先选择文章再插入附件' }));
      return;
    }
    editorRef.current.insertText(markdown);
    setShowPostAttachments(false);
    if (showFilePanel) closeFilePanel();
    requestAnimationFrame(() => editorRef.current?.getView()?.focus());
  }, [state.selectedSlug, showFilePanel, closeFilePanel]);

  // Register sticker picker callback for autocomplete integration
  useEffect(() => {
    setStickerPickerCallback((pos, isBlock) => {
      setStickerPicker({ pos, isBlock });
    });
    return () => setStickerPickerCallback(null);
  }, []);

  // Check AI availability on mount
  useEffect(() => {
    fetch('/api/editor/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'polish', content: '' }) })
      .then((res) => { setAiEnabled(res.status !== 503); })
      .catch(() => { setAiEnabled(false); });
  }, []);

  // Restore selected slug from localStorage or URL query param
  useEffect(() => {
    const urlSlug = new URLSearchParams(window.location.search).get('slug');
    const savedSlug = urlSlug || restoreEditorState('selectedSlug');
    fetch('/api/editor/posts?detail')
      .then((res) => res.json())
      .then((posts: PostInfo[]) => {
        setState((s) => ({ ...s, posts }));
        // Collect all unique tags for frontmatter tag picker
        const tagSet = new Set<string>();
        for (const p of posts) p.tags?.forEach(t => tagSet.add(t));
        setFrontmatterAllTags([...tagSet].sort());
        if (savedSlug && posts.some((p) => p.slug === savedSlug)) {
          selectPost(savedSlug);
        }
      })
      .catch((err) => setState((s) => ({ ...s, error: err.message })));

    // HMR listeners
    if (import.meta.hot) {
      import.meta.hot.on('editor:post-updated', (data: { slug: string }) => {
        setState((s) => s.selectedSlug === data.slug ? { ...s, previewKey: s.previewKey + 1 } : s);
      });
    }
    const handleHmrReload = () => {
      setState((s) => s.selectedSlug ? { ...s, previewKey: s.previewKey + 1 } : s);
    };
    window.addEventListener('editor:hmr-reload', handleHmrReload);
    return () => { window.removeEventListener('editor:hmr-reload', handleHmrReload); };
  }, []);

  // Persist sidebar tab
  useEffect(() => { persistEditorState('sidebarTab', sidebarTab); }, [sidebarTab]);

  // Fetch pending git posts and poll periodically (pause while modal is open)
  const refreshGitPending = useCallback(() => {
    fetch('/api/editor/git')
      .then((res) => res.json())
      .then((data: any) => setGitPending(data.pending || []))
      .catch(() => {});
  }, []);
  useEffect(() => {
    refreshGitPending();
    if (showGitModal) return;
    const interval = setInterval(refreshGitPending, 10000);
    return () => clearInterval(interval);
  }, [refreshGitPending, showGitModal]);

  const handleGitCommit = useCallback(() => {
    if (gitPending.length === 0 || gitCommitting) return;
    setShowGitModal(true);
  }, [gitPending, gitCommitting]);

  const handleGitCommitConfirm = useCallback(async (messages: Record<string, string>) => {
    setShowGitModal(false);
    setGitCommitting(true);
    setState((s) => ({ ...s, error: null }));
    try {
      const res = await fetch('/api/editor/git', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Git commit failed');
      const count = data.committed?.length || 0;
      const names = data.committed?.map((c: any) => c.title).join(', ') || '';
      setState((s) => ({ ...s, error: null }));
      setGitPending([]);
      alert(`Committed ${count} post(s): ${names}`);
    } catch (err: any) {
      setState((s) => ({ ...s, error: `Git: ${err.message}` }));
    } finally {
      setGitCommitting(false);
      refreshGitPending();
    }
  }, [refreshGitPending]);

  const handleFileUpload = useCallback(async (file: File) => {
    const slug = state.selectedSlug;
    if (!slug) return;
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(`/api/editor/posts/${slug}/images`, { method: 'POST', body: form });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Upload failed: ${file.name}`);
      }
      const data = await res.json();
      const savedName = data.name || file.name;
      editorRef.current?.insertText(`![${savedName}](./${savedName})`);
    } catch (err: any) {
      setState((s) => ({ ...s, error: err.message }));
    }
  }, [state.selectedSlug]);

  const selectPost = useCallback(async (slug: string) => {
    setShowPostAttachments(false);
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const res = await fetch(`/api/editor/posts/${slug}`);
      if (!res.ok) {
        const text = await res.text();
        let msg = 'Failed to load post';
        try { msg = JSON.parse(text).error || msg; } catch {}
        throw new Error(msg);
      }
      const content = await res.text();
      setFrontmatterSlug(slug);
      setState((s) => ({
        ...s, selectedSlug: slug, content, savedContent: content,
        isDirty: false, isLoading: false,
      }));
      persistEditorState('selectedSlug', slug);
      closeFilePanel();
    } catch (err: any) {
      setState((s) => ({ ...s, isLoading: false, error: err.message }));
    }
  }, []);

  const handleChange = useCallback((value: string) => {
    setState((s) => ({ ...s, content: value, isDirty: value !== s.savedContent }));
  }, []);

  const handleSave = useCallback(async () => {
    if (!state.selectedSlug || !state.isDirty) return;
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const res = await fetch(`/api/editor/posts/${state.selectedSlug}`, {
        method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: state.content,
      });
      if (!res.ok) {
        const text = await res.text();
        let msg = 'Failed to save';
        try { msg = JSON.parse(text).error || msg; } catch {}
        throw new Error(msg);
      }
      setState((s) => ({
        ...s, savedContent: s.content, isDirty: false, isLoading: false, previewKey: s.previewKey + 1,
      }));
      refreshGitPending();
      setAssetRefreshKey((k) => k + 1);
    } catch (err: any) {
      setState((s) => ({ ...s, isLoading: false, error: err.message }));
    }
  }, [state.selectedSlug, state.isDirty, state.content, refreshGitPending]);

  // Auto-save debounce
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!state.isDirty || !state.selectedSlug) return;
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      const slug = state.selectedSlug;
      const content = state.content;
      if (!slug) return;
      fetch(`/api/editor/posts/${slug}`, {
        method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: content,
      }).then((res) => {
        if (res.ok) {
          setState((s) => s.content === content
            ? { ...s, savedContent: content, isDirty: false, previewKey: s.previewKey + 1 }
            : s);
        }
      }).catch(() => {});
    }, 2000);
    return () => { if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current); };
  }, [state.content, state.isDirty, state.selectedSlug]);

  const dismissError = useCallback(() => setState((s) => ({ ...s, error: null })), []);

  const createPost = useCallback(async (slug: string, title: string) => {
    setShowCreateModal(false);
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const res = await fetch(`/api/editor/posts/${slug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      const text = await res.text();
      let data: any = {};
      try { data = JSON.parse(text); } catch {}
      if (!res.ok) throw new Error(data.error || 'Failed to create post');
      const listRes = await fetch('/api/editor/posts?detail');
      const posts: PostInfo[] = await listRes.json();
      setState((s) => ({ ...s, posts, isLoading: false }));
      await selectPost(slug);
      refreshGitPending();
    } catch (err: any) {
      setState((s) => ({ ...s, isLoading: false, error: err.message }));
    }
  }, [selectPost, refreshGitPending]);

  const deletePost = useCallback(async (slug: string) => {
    if (!confirm(`Delete "${slug}"? This cannot be undone.`)) return;
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const res = await fetch(`/api/editor/posts/${slug}`, { method: 'DELETE' });
      const text = await res.text();
      let data: any = {};
      try { data = JSON.parse(text); } catch {}
      if (!res.ok) throw new Error(data.error || 'Failed to delete post');
      const listRes = await fetch('/api/editor/posts?detail');
      const posts: PostInfo[] = await listRes.json();
      setState((s) => ({
        ...s, posts, isLoading: false,
        ...(s.selectedSlug === slug ? { selectedSlug: null, content: '', savedContent: '', isDirty: false } : {}),
      }));
      refreshGitPending();
    } catch (err: any) {
      setState((s) => ({ ...s, isLoading: false, error: err.message }));
    }
  }, [refreshGitPending]);

  const handleInsertAsset = useCallback((ref: string) => {
    const imgTag = `![](${ref})`;
    navigator.clipboard.writeText(imgTag);
    setState((s) => ({ ...s, error: null }));
  }, []);

  const handleContextMenu = useCallback((e: { x: number; y: number; hasSelection: boolean }) => {
    setContextMenu({ x: e.x, y: e.y });
    setContextHasSelection(e.hasSelection);
  }, []);

  // AI action handler
  const handleAIAction = useCallback(async (action: string) => {
    const view = editorRef.current?.getView();
    if (!view) return;

    const { from, to } = view.state.selection.main;
    if (from === to) return;

    const selectedText = view.state.sliceDoc(from, to);
    const doc = view.state.doc.toString();
    const contextBefore = doc.slice(Math.max(0, from - 500), from);
    const contextAfter = doc.slice(to, Math.min(doc.length, to + 500));

    const abortController = new AbortController();

    // Position diff panel near selection
    const coords = view.coordsAtPos(from);
    const editorRect = view.dom.getBoundingClientRect();
    const panelTop = (coords?.top ?? editorRect.top) - editorRect.top + 30;
    const panelLeft = Math.min((coords?.left ?? editorRect.left) - editorRect.left, editorRect.width - 420);

    setAiState({
      isActive: true, isStreaming: true,
      originalText: selectedText, suggestedText: '',
      selectionFrom: from, selectionTo: to,
      position: { top: panelTop, left: Math.max(0, panelLeft) },
      abortController,
    });

    try {
      const aiAction = action.replace('ai-', '');
      const res = await fetch('/api/editor/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: aiAction,
          content: selectedText,
          context: `${contextBefore}[SELECTED]${contextAfter}`,
        }),
        signal: abortController.signal,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'AI request failed');
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let fullText = '';

      if (reader) {
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const parsed = JSON.parse(line.slice(6));
                if (parsed.chunk) {
                  fullText += parsed.chunk;
                  setAiState((s) => ({ ...s, suggestedText: fullText }));
                } else if (parsed.result) {
                  fullText = parsed.result;
                  setAiState((s) => ({ ...s, suggestedText: fullText, isStreaming: false }));
                } else if (parsed.error) {
                  throw new Error(parsed.error);
                }
              } catch (e: any) {
                if (e.message && !e.message.includes('JSON')) throw e;
              }
            }
          }
        }
      }

      setAiState((s) => ({ ...s, isStreaming: false }));
    } catch (err: any) {
      if (err.name === 'AbortError') return;
      setState((s) => ({ ...s, error: `AI: ${err.message}` }));
      setAiState((s) => ({ ...s, isActive: false, isStreaming: false }));
    }
  }, []);

  const handleAIAccept = useCallback(() => {
    const view = editorRef.current?.getView();
    if (!view) return;
    view.dispatch({
      changes: { from: aiState.selectionFrom, to: aiState.selectionTo, insert: aiState.suggestedText },
    });
    setAiState((s) => ({ ...s, isActive: false, abortController: null }));
  }, [aiState.selectionFrom, aiState.selectionTo, aiState.suggestedText]);

  const handleAIReject = useCallback(() => {
    setAiState((s) => ({ ...s, isActive: false, abortController: null }));
  }, []);

  const handleAICancel = useCallback(() => {
    aiState.abortController?.abort();
    setAiState((s) => ({ ...s, isActive: false, isStreaming: false, abortController: null }));
  }, [aiState.abortController]);

  // Context menu action dispatcher
  const handleContextAction = useCallback((action: string) => {
    const view = editorRef.current?.getView();
    if (!view) return;

    if (action === 'ai-gen-image') {
      const { from, to } = view.state.selection.main;
      const text = view.state.sliceDoc(from, to);
      setImageGenContext({ text });
      return;
    }

    if (action.startsWith('ai-')) {
      handleAIAction(action);
      return;
    }

    switch (action) {
      case 'cut':
        document.execCommand('cut');
        break;
      case 'copy':
        document.execCommand('copy');
        break;
      case 'paste':
        navigator.clipboard.readText().then((text) => {
          const { from, to } = view.state.selection.main;
          view.dispatch({ changes: { from, to, insert: text } });
        }).catch(() => {});
        break;
      case 'insert-image':
        import('~/lib/editor/formatting').then(({ FORMAT_ACTIONS }) => { FORMAT_ACTIONS.image(view); view.focus(); });
        break;
      case 'insert-link':
        import('~/lib/editor/formatting').then(({ FORMAT_ACTIONS }) => { FORMAT_ACTIONS.link(view); view.focus(); });
        break;
      case 'insert-code-block':
        import('~/lib/editor/formatting').then(({ FORMAT_ACTIONS }) => { FORMAT_ACTIONS['code-block'](view); view.focus(); });
        break;
      case 'insert-table':
        import('~/lib/editor/formatting').then(({ insertBlock }) => {
          insertBlock(view, '| Header | Header |\n| ------ | ------ |\n| Cell   | Cell   |');
          view.focus();
        });
        break;
      case 'insert-frontmatter':
        import('~/lib/editor/formatting').then(({ insertBlock }) => {
          insertBlock(view, '---\ntitle: ""\ndescription: ""\npubDate: ""\nheroImage: ""\n---');
          view.focus();
        });
        break;
      case 'insert-sticker':
        setShowStickerPanel(true);
        break;
    }
  }, [handleAIAction]);

  // Sync theme changes triggered by the unified site Header into preview iframes
  useEffect(() => {
    const onThemeChange = (e: Event) => {
      const detail = (e as CustomEvent<{ theme?: string }>).detail;
      const theme = detail?.theme ?? (document.documentElement.classList.contains('dark') ? 'dark' : 'light');
      document.querySelectorAll('iframe').forEach((iframe) => {
        try {
          iframe.contentWindow?.postMessage({ type: 'theme-sync', theme }, '*');
        } catch {}
      });
    };
    window.addEventListener('theme-change', onThemeChange);
    return () => window.removeEventListener('theme-change', onThemeChange);
  }, []);

  return (
    <div style={{
      display: 'flex', height: '100%', width: '100%', minHeight: 0,
      background: 'transparent', color: T.colorText, fontFamily: T.fontSans,
    }}>
      {/* Editor animation keyframes */}
      <style>{`
        @keyframes editorOverlayIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes editorOverlayOut {
          from { opacity: 1; }
          to { opacity: 0; }
        }
        @keyframes editorPanelIn {
          from { opacity: 0; transform: scale(0.92) translateY(12px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes editorPanelOut {
          from { opacity: 1; transform: scale(1) translateY(0); }
          to { opacity: 0; transform: scale(0.92) translateY(12px); }
        }
        @keyframes editorPanelItemIn {
          from { opacity: 0; transform: translateX(-8px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .editor-overlay {
          animation: editorOverlayIn 0.2s ease both;
        }
        .editor-overlay.closing {
          animation: editorOverlayOut 0.2s ease both;
        }
        .editor-panel {
          corner-shape: var(--corner-shape-g2);
          animation: editorPanelIn 0.25s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .editor-panel.closing {
          animation: editorPanelOut 0.2s ease both;
        }
        .editor-btn:hover {
          box-shadow: ${T.shadowBtnHover} !important;
          transform: translateY(1px);
        }
        .editor-btn:active {
          box-shadow: ${T.shadowInset} !important;
          transform: translateY(0);
        }
        .editor-btn-pill {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: ${T.spacingSm};
          width: 100%;
          padding: 0.55rem 1rem;
          border: none;
          border-radius: 9999px;
          corner-shape: round;
          font-size: ${T.fontSizeSm};
          font-weight: 500;
          color: var(--text-secondary);
          background: ${T.lgInputBg};
          cursor: pointer;
          box-shadow: ${T.shadowBtn};
          transition: box-shadow ${T.transitionFast}, color ${T.transitionFast}, transform ${T.transitionFast}, background ${T.transitionFast};
        }
        .editor-btn-pill:hover {
          color: var(--text-heading);
          background: ${T.lgHoverBg};
          box-shadow: ${T.shadowBtnHover};
          transform: translateY(-1px);
        }
        .editor-btn-pill:active {
          box-shadow: ${T.shadowInset};
          transform: translateY(0);
        }
        .editor-tab-bar {
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
          padding: 0.35rem;
          border-radius: 9999px;
          corner-shape: round;
          background: ${T.lgTrackBg};
          box-shadow:
            inset 2px 2px 5px var(--neu-shadow-dark-strong),
            inset -2px -2px 5px var(--neu-shadow-light-strong),
            0 1px 0 var(--lg-rim-top);
        }
        .editor-tab {
          position: relative;
          overflow: hidden;
          padding: 0.48rem 0.9rem;
          color: var(--text-secondary);
          border: none;
          border-radius: 9999px;
          corner-shape: round;
          font-size: ${T.fontSizeSm};
          font-weight: 500;
          cursor: pointer;
          white-space: nowrap;
          background: transparent;
          box-shadow: none;
          transition: background 180ms ease, box-shadow 180ms ease, color 180ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .editor-tab:hover:not(.active) {
          color: var(--text-heading);
          background: ${T.lgHoverBg};
        }
        .editor-tab:active:not(.active) {
          transform: scale(0.97);
        }
        .editor-tab.active {
          color: var(--text-heading);
          font-weight: 700;
          background: ${T.lgPillBg};
          backdrop-filter: ${T.lgPillBlur};
          -webkit-backdrop-filter: ${T.lgPillBlur};
          box-shadow: ${T.lgPillShadow};
        }
        .editor-tab.active::before {
          content: '';
          position: absolute;
          inset: 2px 10px auto 10px;
          height: 36%;
          border-radius: 9999px;
          background: linear-gradient(180deg, var(--lg-pill-glint), transparent);
          pointer-events: none;
          opacity: 0.72;
        }
        /* Settings panel — collapsible recessed G2 well */
        .editor-settings-body {
          padding: ${T.spacingXl};
          margin-top: ${T.spacingMd};
          border-radius: 1.5rem;
          corner-shape: var(--corner-shape-g2);
          background: ${T.lgTrackBg};
          box-shadow: ${T.shadowInset}, 0 1px 0 var(--lg-rim-top);
          display: flex;
          flex-direction: column;
          gap: ${T.spacingLg};
        }
        .editor-settings-label {
          font-size: ${T.fontSizeXs};
          font-weight: 600;
          color: var(--text-muted);
          margin-bottom: ${T.spacingSm};
          user-select: none;
        }
        .editor-settings-row {
          display: flex;
          gap: ${T.spacingSm};
        }
        /* Recessed pill groove for segmented option rows */
        .editor-settings-track {
          display: flex;
          gap: 0.25rem;
          padding: 0.3rem;
          border-radius: 9999px;
          corner-shape: round;
          background: ${T.lgTrackBg};
          box-shadow:
            inset 2px 2px 5px var(--neu-shadow-dark-strong),
            inset -2px -2px 5px var(--neu-shadow-light-strong),
            0 1px 0 var(--lg-rim-top);
        }
        /* Option chip — Apple Liquid Glass segmented pill */
        .editor-option-chip {
          flex: 1;
          padding: 0.36rem 0.65rem;
          border: none;
          border-radius: 9999px;
          corner-shape: round;
          font-size: ${T.fontSizeXs};
          cursor: pointer;
          color: var(--text-secondary);
          font-weight: 500;
          background: transparent;
          box-shadow: none;
          transition: background 180ms ease, box-shadow 180ms ease, color 180ms ease, transform 180ms ease;
        }
        .editor-option-chip.active {
          color: var(--text-heading);
          font-weight: 700;
          background: ${T.lgPillBg};
          backdrop-filter: ${T.lgPillBlur};
          -webkit-backdrop-filter: ${T.lgPillBlur};
          box-shadow: ${T.lgPillShadow};
        }
        .editor-option-chip:hover:not(.active) {
          color: var(--text-heading);
          background: ${T.lgHoverBg};
        }
        /* Color swatch — borderless circular color button with optical halo */
        .editor-color-swatch {
          width: 24px;
          height: 24px;
          border-radius: 50%;
          corner-shape: round;
          border: none;
          cursor: pointer;
          padding: 0;
          flex-shrink: 0;
          box-shadow: 0 2px 5px rgba(0, 0, 0, 0.16), inset 0 1px 1px rgba(255, 255, 255, 0.45);
          transition: transform ${T.transitionFast}, box-shadow ${T.transitionFast};
        }
        .editor-color-swatch:hover {
          transform: scale(1.1);
        }
        .editor-color-swatch.active {
          transform: scale(1.12);
          box-shadow: 0 0 0 2px var(--neu-bg), 0 0 0 4px var(--text-heading);
        }
        /* Hex color input */
        .editor-hex-input {
          width: 78px;
          padding: 0.32rem 0.65rem;
          border: none;
          border-radius: 9999px;
          corner-shape: round;
          font-size: ${T.fontSizeXs};
          color: var(--text-primary);
          background: ${T.lgInputBg};
          box-shadow: ${T.shadowInset};
          outline: none;
          font-family: ${T.fontMono};
        }
        /* Small reset button */
        .editor-btn-sm {
          padding: 0.35rem 0.95rem;
          border: none;
          border-radius: 9999px;
          corner-shape: round;
          font-size: ${T.fontSizeXs};
          font-weight: 500;
          color: var(--text-secondary);
          background: ${T.lgInputBg};
          cursor: pointer;
          box-shadow: ${T.shadowBtn};
          transition: all ${T.transitionFast};
        }
        .editor-btn-sm:hover {
          color: var(--text-heading);
          box-shadow: ${T.shadowBtnHover};
          transform: translateY(-1px);
        }
        .editor-btn-sm:active {
          box-shadow: ${T.shadowInset};
          transform: translateY(0);
        }
        .editor-file-tab-hover:hover {
          color: var(--text-heading) !important;
          background: ${T.lgHoverBg} !important;
        }
        .editor-scrollbar-hide::-webkit-scrollbar { display: none; }
        .editor-scrollbar-hide { scrollbar-width: none; }
        .cm-editor {
          position: relative;
          border-radius: ${T.radiusXl};
          corner-shape: var(--corner-shape-g2);
          overflow: hidden;
          flex: 1;
          min-height: 0;
        }
        .cm-editor::after {
          content: '';
          position: absolute;
          inset: 0;
          border-radius: ${T.radiusXl};
          corner-shape: var(--corner-shape-g2);
          box-shadow: ${T.shadowInset};
          pointer-events: none;
          z-index: 10;
        }
        .cm-content { padding-right: 2rem !important; }
        .cm-scroller::-webkit-scrollbar { display: none; }
        .cm-scroller { scrollbar-width: none; }
      `}</style>

      {/* Main area — full width */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Top Liquid Glass action bar — concentric padding around circular edge orbs */}
        <div className="rounded-full" style={{
          display: 'flex', alignItems: 'center', gap: T.spacingMd,
          margin: '0.6rem 0.75rem 0',
          padding: '0.42rem',
          borderRadius: T.radiusPill,
          background: T.lgSurface,
          backdropFilter: 'blur(18px) saturate(185%)',
          WebkitBackdropFilter: 'blur(18px) saturate(185%)',
          fontSize: T.fontSizeBase,
          boxShadow: T.lgPillShadow,
        }}>
          <button
            className="editor-btn"
            onClick={() => setShowFilePanel(true)}
            title="Open file panel"
            style={{
              background: T.colorBg, border: 'none', borderRadius: T.radiusPill,
              cursor: 'pointer', fontSize: T.fontSizeLg, color: T.colorTextSecondary,
              width: '2.25rem', height: '2.25rem',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
              boxShadow: T.shadowBtn,
              transition: `all 0.2s ease`,
            }}
          >
            📝
          </button>
          <span style={{ color: T.colorTextSecondary, fontSize: T.fontSizeMd, fontWeight: 600 }}>
            {state.selectedSlug ? `${state.selectedSlug}.mdx` : 'Select a post to edit'}
          </span>
          {state.selectedSlug && (
            <a
              href={`/blog/${state.selectedSlug}`}
              style={{
                color: T.colorTextMuted, fontSize: T.fontSizeSm,
                textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px',
              }}
              title="View post"
            >
              ↗ 查看文章
            </a>
          )}
          {state.isDirty && (
            <span style={{
              width: '8px', height: '8px', borderRadius: '50%',
              background: T.colorAccent, display: 'inline-block',
            }} title="Unsaved changes" />
          )}
          <div style={{ flex: 1 }} />
          {state.selectedSlug && (
            <button
              type="button"
              className={state.isDirty && !state.isLoading ? 'editor-btn' : ''}
              onClick={handleSave}
              disabled={!state.isDirty || state.isLoading}
              style={{
                padding: `${T.spacingSm} ${T.spacingXl}`,
                minWidth: '5rem',
                background: state.isDirty ? T.lgPillBg : T.lgTrackBg,
                backdropFilter: state.isDirty ? T.lgPillBlur : undefined,
                WebkitBackdropFilter: state.isDirty ? T.lgPillBlur : undefined,
                color: state.isDirty ? T.colorAccent : T.colorTextMuted,
                border: 'none', borderRadius: T.radiusPill,
                fontSize: T.fontSizeMd, fontWeight: state.isDirty ? 700 : 600,
                cursor: state.isDirty ? 'pointer' : 'default',
                opacity: state.isDirty ? 1 : 0.6,
                transition: `all 0.2s ease`,
                boxShadow: state.isDirty ? T.lgPillShadow : 'none',
              }}
            >
              {state.isLoading ? 'Saving...' : 'Save'}
            </button>
          )}
          <button
            type="button"
            className={gitPending.length > 0 && !gitCommitting ? 'editor-btn' : ''}
            onClick={handleGitCommit}
            disabled={gitCommitting || gitPending.length === 0}
            title={gitPending.length > 0
              ? `Commit ${gitPending.length} post(s): ${gitPending.map((p) => p.title).join(', ')}`
              : 'No pending posts to commit'}
            style={{
              padding: `${T.spacingSm} ${T.spacingXl}`,
              minWidth: '7rem',
              background: gitPending.length === 0 || gitCommitting ? T.lgTrackBg : '#059669',
              color: gitPending.length === 0 || gitCommitting ? T.colorTextMuted : '#fff',
              border: 'none', borderRadius: T.radiusPill,
              fontSize: T.fontSizeMd, fontWeight: 600,
              cursor: gitPending.length === 0 || gitCommitting ? 'default' : 'pointer',
              transition: `all 0.2s ease`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: T.spacingSm,
              opacity: gitPending.length === 0 ? 0.55 : 1,
              boxShadow: gitPending.length > 0 && !gitCommitting ? T.shadowBtn : 'none',
            }}
          >
            {gitCommitting ? '⏳ Committing...' : `📦 Commit${gitPending.length > 0 ? ` ${gitPending.length} post${gitPending.length > 1 ? 's' : ''}` : ''}`}
          </button>
          <button
            className="editor-btn"
            onClick={() => {
              if (typeof (window as any).__toggleTheme === 'function') {
                (window as any).__toggleTheme();
                // Sync theme to preview iframe
                const isDark = document.documentElement.classList.contains('dark');
                document.querySelectorAll('iframe').forEach((iframe) => {
                  try { iframe.contentWindow?.postMessage({ type: 'theme-sync', theme: isDark ? 'dark' : 'light' }, '*'); } catch {}
                });
              }
            }}
            title="Toggle dark mode"
            style={{
              background: T.colorBg, border: 'none', borderRadius: T.radiusPill,
              cursor: 'pointer', fontSize: T.fontSizeLg, color: T.colorTextSecondary,
              width: '2.25rem', height: '2.25rem',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
              boxShadow: T.shadowBtn,
              transition: `all 0.2s ease`,
            }}
          >
            🌓
          </button>
          <button
            className="editor-btn"
            onClick={() => setShowEnvConfig(true)}
            title="Environment variables"
            style={{
              background: T.colorBg, border: 'none', borderRadius: T.radiusPill,
              cursor: 'pointer', fontSize: T.fontSizeLg, color: T.colorTextSecondary,
              width: '2.25rem', height: '2.25rem',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
              boxShadow: T.shadowBtn,
              transition: `all 0.2s ease`,
            }}
          >
            ⚙️
          </button>
        </div>

        {/* Error banner — borderless G2 recessed banner */}
        {state.error && (
          <div className="rounded-[1.25rem]" style={{
            display: 'flex', alignItems: 'center', gap: T.spacingMd,
            margin: '0.5rem 0.75rem 0',
            padding: `${T.spacingMd} ${T.spacingXl}`,
            borderRadius: '1.25rem',
            background: T.colorErrorBg, color: T.colorError,
            fontSize: T.fontSizeMd, border: 'none',
            boxShadow: T.shadowInset,
          }}>
            <span style={{ flex: 1 }}>{state.error}</span>
            <button
              type="button"
              onClick={dismissError}
              style={{
                background: 'none', border: 'none', borderRadius: T.radiusPill,
                color: T.colorError, cursor: 'pointer', fontSize: T.fontSizeBase,
                width: '1.75rem', height: '1.75rem',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >×</button>
          </div>
        )}

        {/* Toolbar */}
        {state.selectedSlug && (
          <Toolbar
            editorView={editorRef.current?.getView() ?? null}
            activeFormats={activeFormats}
            onStickerOpen={() => setShowStickerPanel(true)}
            onImageRailToggle={() => setShowImageRail((v) => !v)}
            imageRailOpen={showImageRail}
            onAttachmentsOpen={() => setShowPostAttachments(true)}
            attachmentsOpen={showPostAttachments}
            onWechatExport={() => setShowWechatExport(true)}
          />
        )}

        {/* Editor + Preview split */}
        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <div style={{ flex: 1, minWidth: 0, position: 'relative', display: 'flex', flexDirection: 'column' }}>
            {/* Image rail — above editor, left side only */}
            {state.selectedSlug && (
              <PostImageManager
                slug={state.selectedSlug}
                isOpen={showImageRail}
                onClose={() => setShowImageRail(false)}
                onInsert={(md) => editorRef.current?.insertText(md)}
              />
            )}
            {state.selectedSlug ? (
              <MdxEditor
                ref={editorRef}
                content={state.content}
                onChange={handleChange}
                onSave={handleSave}
                onScroll={setScrollRatio}
                onActiveFormatsChange={setActiveFormats}
                onContextMenu={handleContextMenu}
                onShowShortcuts={() => setShowShortcuts(true)}
                onFileUpload={handleFileUpload}
                onStickerOpen={() => setShowStickerPanel(true)}
              />
            ) : (
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                height: '100%', color: T.colorTextMuted, fontSize: '0.9rem',
              }}>
                ← Select a post from the sidebar
              </div>
            )}

            {/* AI Diff Panel */}
            {aiState.isActive && (
              <AIDiffPanel
                originalText={aiState.originalText}
                suggestedText={aiState.suggestedText}
                isStreaming={aiState.isStreaming}
                position={aiState.position}
                onAccept={handleAIAccept}
                onReject={handleAIReject}
                onCancel={handleAICancel}
              />
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <PreviewPanel slug={state.selectedSlug} refreshKey={state.previewKey} scrollRatio={scrollRatio} />
          </div>
        </div>
      </div>

      {/* Context Menu */}
      <ContextMenu
        position={contextMenu}
        hasSelection={contextHasSelection}
        aiEnabled={aiEnabled}
        onAction={handleContextAction}
        onClose={() => setContextMenu(null)}
      />

      {/* Create Post Modal */}
      <CreatePostModal
        isOpen={showCreateModal}
        existingSlugs={state.posts.map((p) => p.slug)}
        aiEnabled={aiEnabled}
        onConfirm={createPost}
        onCancel={() => setShowCreateModal(false)}
      />

      {/* Shortcut Panel */}
      <ShortcutPanel isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />

      {/* Git Commit Modal */}
      <GitCommitModal
        isOpen={showGitModal}
        pending={gitPending}
        aiEnabled={aiEnabled}
        onCommit={handleGitCommitConfirm}
        onCancel={() => setShowGitModal(false)}
      />

      {/* Sticker Picker */}
      <StickerPanel
        isOpen={showStickerPanel}
        onClose={() => setShowStickerPanel(false)}
        onInsertInline={(syntax) => editorRef.current?.insertText(syntax)}
        onInsertBlock={(syntax) => editorRef.current?.insertText(syntax)}
      />

      {/* AI Image Generation Panel (from context menu) — portaled Apple Liquid Glass */}
      {imageGenContext && state.selectedSlug && createPortal(
        <div
          className="editor-overlay"
          style={{
            position: 'fixed', inset: 0, zIndex: 2000,
            background: T.overlayBg,
            backdropFilter: T.backdropBlur,
            WebkitBackdropFilter: T.backdropBlur,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setImageGenContext(null); }}
        >
          <div
            className="editor-panel rounded-[2.25rem]"
            style={{
              background: T.lgSurfaceStrong,
              backdropFilter: T.lgModalBlur,
              WebkitBackdropFilter: T.lgModalBlur,
              borderRadius: '2.25rem',
              boxShadow: T.lgModalShadow,
              width: '480px', maxWidth: '95vw', maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <ImageGenPanel
              mode="inline"
              slug={state.selectedSlug}
              content={imageGenContext.text}
              onDone={(result) => {
                editorRef.current?.insertText(`\n![${result.filename}](./${result.filename})\n`);
                setImageGenContext(null);
              }}
              onClose={() => setImageGenContext(null)}
            />
          </div>
        </div>,
        document.body,
      )}

      {/* Inline sticker grid picker (from autocomplete) */}
      {stickerPicker && (
        <StickerPicker
          position={stickerPicker.pos}
          onSelect={(name) => {
            const suffix = stickerPicker.isBlock ? ']::' : ']:';
            editorRef.current?.insertText(name + suffix);
            setStickerPicker(null);
            editorRef.current?.getView()?.focus();
          }}
          onClose={() => setStickerPicker(null)}
        />
      )}

      {/* Env Config Panel */}
      <EnvConfigPanel isOpen={showEnvConfig} onClose={() => setShowEnvConfig(false)} />

      {/* WeChat Export Modal */}
      {state.selectedSlug && (
        <WechatExportModal
          isOpen={showWechatExport}
          onClose={() => setShowWechatExport(false)}
          slug={state.selectedSlug}
          content={state.content}
        />
      )}

      {state.selectedSlug && (
        <PostAttachments
          slug={state.selectedSlug}
          title={state.posts.find((post) => post.slug === state.selectedSlug)?.title ?? state.selectedSlug}
          isOpen={showPostAttachments}
          canInsert={!state.isLoading}
          refreshKey={attachmentRefreshKey}
          onClose={() => setShowPostAttachments(false)}
          onInsert={handleInsertAttachment}
          onChanged={handleAttachmentsChanged}
        />
      )}

      {/* File Panel Overlay — portaled above sticky Header (zIndex: 2000) */}
      {showFilePanel && createPortal(
        <div
          className={`editor-overlay${filePanelClosing ? ' closing' : ''}`}
          onClick={() => closeFilePanel()}
          style={{
            position: 'fixed', inset: 0, zIndex: 2000,
            background: T.overlayBg,
            backdropFilter: T.backdropBlur,
            WebkitBackdropFilter: T.backdropBlur,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <div
            className={`editor-panel rounded-[2.75rem]${filePanelClosing ? ' closing' : ''}`}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative', zIndex: 1,
              width: '840px', maxWidth: '92vw', height: sidebarTab === 'attachments' ? '82dvh' : '70vh', maxHeight: '90dvh',
              background: T.lgSurfaceStrong,
              backdropFilter: T.lgModalBlur,
              WebkitBackdropFilter: T.lgModalBlur,
              borderRadius: '2.75rem',
              boxShadow: T.lgModalShadow,
              display: 'flex', flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            {/* Panel header */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: T.spacingLg, flexWrap: 'wrap',
              padding: 'clamp(1rem, 3.5vw, 1.75rem)',
            }}>
              {/* Liquid Glass tab switcher */}
              <div style={{
                flex: '1 1 18rem', minWidth: 0, overflowX: 'auto', display: 'flex', gap: T.spacingSm,
                background: T.lgTrackBg, borderRadius: T.radiusPill,
                padding: '6px',
                boxShadow: `${T.shadowInset}, 0 1px 0 var(--lg-rim-top)`,
              }}>
                {(['posts', 'assets', 'attachments'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={sidebarTab !== tab ? 'editor-file-tab-hover' : ''}
                    onClick={() => setSidebarTab(tab)}
                    style={{
                      flex: 1, padding: `${T.spacingMd} ${T.spacingLg}`,
                      background: sidebarTab === tab ? T.lgPillBg : 'transparent',
                      backdropFilter: sidebarTab === tab ? T.lgPillBlur : undefined,
                      WebkitBackdropFilter: sidebarTab === tab ? T.lgPillBlur : undefined,
                      border: 'none', borderRadius: T.radiusPill,
                      fontSize: T.fontSizeMd, fontWeight: sidebarTab === tab ? 700 : 500,
                      letterSpacing: '0.02em', whiteSpace: 'nowrap',
                      color: sidebarTab === tab ? T.colorAccent : T.colorTextMuted,
                      cursor: 'pointer',
                      boxShadow: sidebarTab === tab ? T.lgPillShadow : 'none',
                      transition: `all 0.2s ease`,
                    }}
                  >
                    {tab === 'posts' ? '📝 Posts' : tab === 'assets' ? '🖼 Assets' : '📎 全局附件'}
                  </button>
                ))}
              </div>

              {/* Action buttons — circular glass/ceramic pills */}
              <button
                type="button"
                className="editor-btn"
                onClick={() => { closeFilePanel(); setShowCreateModal(true); }}
                title="New post"
                style={{
                  background: T.lgInputBg, border: 'none', borderRadius: T.radiusPill,
                  cursor: 'pointer', fontSize: T.fontSizeLg, color: T.colorTextSecondary,
                  width: '2.25rem', height: '2.25rem',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                  boxShadow: sidebarTab === 'posts' ? T.shadowBtn : 'none',
                  transition: `all 0.2s ease`,
                  opacity: sidebarTab === 'posts' ? 1 : 0,
                  pointerEvents: sidebarTab === 'posts' ? 'auto' : 'none',
                }}
              >
                +
              </button>
              <button
                type="button"
                className="editor-btn"
                onClick={() => closeFilePanel()}
                aria-label="关闭文件面板"
                style={{
                  background: T.lgInputBg, border: 'none', borderRadius: T.radiusPill,
                  cursor: 'pointer', color: T.colorTextMuted, fontSize: T.fontSizeLg, marginLeft: 'auto',
                  width: '2.25rem', height: '2.25rem',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                  boxShadow: T.shadowBtn,
                  transition: `all 0.2s ease`,
                }}
              >
                ✕
              </button>
            </div>

            {/* Panel body */}
            <div style={{
              flex: 1, minHeight: 0, overflow: 'hidden',
              padding: '0 clamp(1rem, 4vw, 2rem) clamp(1rem, 4vw, 2rem)',
            }}>
              <div className="rounded-[1.75rem]" style={{
                background: T.lgTrackBg, borderRadius: T.radiusLg,
                boxShadow: `${T.shadowInset}, 0 1px 0 var(--lg-rim-top)`,
                overflow: 'hidden', height: '100%',
              }}>
                {sidebarTab === 'posts' ? (
                  <PostList
                    posts={state.posts}
                    selectedSlug={state.selectedSlug}
                    onSelect={selectPost}
                    onDelete={deletePost}
                  />
                ) : sidebarTab === 'assets' ? (
                  <AssetPanel aiEnabled={aiEnabled} refreshKey={assetRefreshKey} onInsert={handleInsertAsset} />
                ) : (
                  <AttachmentPanel
                    scope={{ kind: 'global' }}
                    canInsert={Boolean(state.selectedSlug) && !state.isLoading}
                    refreshKey={attachmentRefreshKey}
                    onInsert={handleInsertAttachment}
                    onChanged={handleAttachmentsChanged}
                  />
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
};

export default LiveEditor;
