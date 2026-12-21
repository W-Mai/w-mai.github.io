import type { FC } from 'react';
import type { EditorView } from '@codemirror/view';
import { FORMAT_ACTIONS, type FormatAction } from '~/lib/editor/formatting';
import { EDITOR_TOKENS as T } from '~/components/editor/shared/editor-tokens';

interface ToolbarProps {
  editorView: EditorView | null;
  activeFormats: Set<string>;
  onStickerOpen?: () => void;
  onImageRailToggle?: () => void;
  imageRailOpen?: boolean;
  onWechatExport?: () => void;
  onAttachmentsOpen?: () => void;
  attachmentsOpen?: boolean;
}

interface ToolbarItem {
  action: FormatAction;
  icon: string;
  label: string;
  shortcut?: string;
}

const TOOLBAR_GROUPS: ToolbarItem[][] = [
  [
    { action: 'bold', icon: 'B', label: 'Bold', shortcut: '⌘B' },
    { action: 'italic', icon: 'I', label: 'Italic', shortcut: '⌘I' },
    { action: 'strikethrough', icon: 'S', label: 'Strikethrough' },
    { action: 'code-inline', icon: '<>', label: 'Inline Code' },
  ],
  [
    { action: 'h1', icon: 'H1', label: 'Heading 1' },
    { action: 'h2', icon: 'H2', label: 'Heading 2' },
    { action: 'h3', icon: 'H3', label: 'Heading 3' },
  ],
  [
    { action: 'ul', icon: '•', label: 'Unordered List' },
    { action: 'ol', icon: '1.', label: 'Ordered List' },
    { action: 'blockquote', icon: '❝', label: 'Blockquote' },
  ],
  [
    { action: 'link', icon: '🔗', label: 'Link', shortcut: '⌘K' },
    { action: 'image', icon: '🖼', label: 'Image', shortcut: '⌘⇧I' },
    { action: 'code-block', icon: '{ }', label: 'Code Block', shortcut: '⌘⇧K' },
    { action: 'hr', icon: '—', label: 'Horizontal Rule' },
  ],
];

const Toolbar: FC<ToolbarProps> = ({ editorView, activeFormats, onStickerOpen, onImageRailToggle, imageRailOpen, onWechatExport, onAttachmentsOpen, attachmentsOpen }) => {
  const handleClick = (action: FormatAction) => {
    if (!editorView) return;
    FORMAT_ACTIONS[action](editorView);
    editorView.focus();
  };

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: T.spacingLg,
      padding: `${T.spacingMd} 0.75rem`,
      background: 'transparent',
      flexWrap: 'wrap',
    }}>
      {TOOLBAR_GROUPS.map((group, gi) => (
        <div key={gi} style={{ display: 'flex', alignItems: 'center', gap: T.spacingSm }}>
          {group.map((item) => {
            const isActive = activeFormats.has(item.action);
            return (
              <button
                key={item.action}
                type="button"
                onClick={() => handleClick(item.action)}
                disabled={!editorView}
                className={editorView && !isActive ? 'editor-btn' : ''}
                title={item.shortcut ? `${item.label} (${item.shortcut})` : item.label}
                style={{
                  background: isActive ? T.lgPillBg : T.colorBg,
                  backdropFilter: isActive ? T.lgPillBlur : undefined,
                  WebkitBackdropFilter: isActive ? T.lgPillBlur : undefined,
                  border: 'none',
                  borderRadius: T.radiusPill,
                  cursor: editorView ? 'pointer' : 'default',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '2rem',
                  minWidth: '2rem',
                  padding: '0 0.65rem',
                  fontSize: T.fontSizeSm,
                  fontWeight: isActive ? 700 : 500,
                  color: isActive ? T.colorAccent : T.colorTextSecondary,
                  fontFamily: item.action === 'bold' || item.action === 'italic' || item.action === 'strikethrough'
                    ? 'serif' : T.fontSans,
                  fontStyle: item.action === 'italic' ? 'italic' : 'normal',
                  textDecoration: item.action === 'strikethrough' ? 'line-through' : 'none',
                  transition: `all ${T.transitionFast}`,
                  lineHeight: 1,
                  textAlign: 'center',
                  opacity: editorView ? 1 : 0.4,
                  boxShadow: isActive ? T.lgPillShadow : T.shadowBtn,
                }}
              >
                {item.icon}
              </button>
            );
          })}
        </div>
      ))}
      {/* Sticker picker button */}
      <div style={{ display: 'flex', alignItems: 'center', gap: T.spacingSm }}>
        <button
          onClick={onStickerOpen}
          className="editor-btn"
          title="Insert Sticker"
          style={{
            background: T.colorBg, border: 'none', borderRadius: T.radiusPill,
            cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            height: '2rem', minWidth: '2rem', padding: '0 0.65rem',
            fontSize: T.fontSizeSm, color: T.colorTextSecondary,
            transition: `all ${T.transitionFast}`, lineHeight: 1,
            boxShadow: T.shadowBtn,
          }}
        >😀</button>
        <button
          type="button"
          onClick={onImageRailToggle}
          className={!imageRailOpen ? 'editor-btn' : ''}
          title="Post Images"
          style={{
            background: imageRailOpen ? T.lgPillBg : T.colorBg,
            backdropFilter: imageRailOpen ? T.lgPillBlur : undefined,
            WebkitBackdropFilter: imageRailOpen ? T.lgPillBlur : undefined,
            border: 'none', borderRadius: T.radiusPill,
            cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            height: '2rem', minWidth: '2rem', padding: '0 0.65rem',
            fontSize: T.fontSizeSm, color: imageRailOpen ? T.colorAccent : T.colorTextSecondary,
            transition: `all ${T.transitionFast}`, lineHeight: 1,
            boxShadow: imageRailOpen ? T.lgPillShadow : T.shadowBtn,
            fontWeight: imageRailOpen ? 700 : 500,
          }}
        >🖼</button>
        <button
          type="button"
          onClick={onAttachmentsOpen}
          disabled={!editorView}
          className={editorView && !attachmentsOpen ? 'editor-btn' : ''}
          title="当前文章附件"
          aria-label="当前文章附件"
          aria-haspopup="dialog"
          aria-expanded={Boolean(attachmentsOpen)}
          style={{
            background: attachmentsOpen ? T.lgPillBg : T.colorBg,
            backdropFilter: attachmentsOpen ? T.lgPillBlur : undefined,
            WebkitBackdropFilter: attachmentsOpen ? T.lgPillBlur : undefined,
            border: 'none', borderRadius: T.radiusPill,
            cursor: editorView ? 'pointer' : 'default', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            height: '2rem', minWidth: '2rem', padding: '0 0.65rem',
            fontSize: T.fontSizeSm, color: attachmentsOpen ? T.colorAccent : T.colorTextSecondary,
            transition: `all ${T.transitionFast}`, lineHeight: 1, opacity: editorView ? 1 : 0.4,
            boxShadow: attachmentsOpen ? T.lgPillShadow : T.shadowBtn,
            fontWeight: attachmentsOpen ? 700 : 500,
          }}
        >📎</button>
        <button
          type="button"
          onClick={onWechatExport}
          disabled={!editorView}
          className={editorView ? 'editor-btn' : ''}
          title="Export to WeChat"
          style={{
            background: T.colorBg, border: 'none', borderRadius: T.radiusPill,
            cursor: editorView ? 'pointer' : 'default', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            height: '2rem', minWidth: '2rem', padding: '0 0.65rem',
            fontSize: T.fontSizeSm, color: T.colorTextSecondary,
            transition: `all ${T.transitionFast}`, lineHeight: 1,
            opacity: editorView ? 1 : 0.4,
            boxShadow: T.shadowBtn,
          }}
        >📤</button>
      </div>
    </div>
  );
};

export default Toolbar;
