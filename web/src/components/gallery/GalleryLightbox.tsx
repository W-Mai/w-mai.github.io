/**
 * Gallery lightbox overlay — full-res image viewer with keyboard navigation.
 * Renders when open || closing to allow exit animation before unmount.
 */

import { useCallback, useEffect, useState } from 'react'

export interface LightboxImage {
  src: string
  alt: string
  title?: string
  tags?: string[]
}

export interface GalleryLightboxProps {
  images: LightboxImage[]
  initialIndex: number
  open: boolean
  onClose: () => void
}

export default function GalleryLightbox({
  images,
  initialIndex,
  open: openProp,
  onClose: onCloseProp,
}: GalleryLightboxProps) {
  const [open, setOpen] = useState(openProp)
  const [closing, setClosing] = useState(false)
  const [index, setIndex] = useState(initialIndex)

  // Listen for gallery:open-lightbox custom event from Astro page
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ index: number }>).detail
      setIndex(detail.index)
      setOpen(true)
      setClosing(false)
    }
    window.addEventListener('gallery:open-lightbox', handler)
    return () => window.removeEventListener('gallery:open-lightbox', handler)
  }, [])

  // Sync with prop changes
  useEffect(() => {
    if (openProp) {
      setOpen(true)
      setClosing(false)
      setIndex(initialIndex)
    }
  }, [openProp, initialIndex])

  const handleClose = useCallback(() => {
    setClosing(true)
    setTimeout(() => {
      setClosing(false)
      setOpen(false)
      onCloseProp()
    }, 200)
  }, [onCloseProp])

  const goPrev = useCallback(() => {
    setIndex((prev) => (prev > 0 ? prev - 1 : images.length - 1))
  }, [images.length])

  const goNext = useCallback(() => {
    setIndex((prev) => (prev < images.length - 1 ? prev + 1 : 0))
  }, [images.length])

  // Keyboard navigation
  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
      else if (e.key === 'ArrowLeft') goPrev()
      else if (e.key === 'ArrowRight') goNext()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [open, handleClose, goPrev, goNext])

  if (!open && !closing) return null

  const image = images[index]
  if (!image) return null

  const isOpen = open && !closing

  return (
    <>
      <style>{`
        @keyframes lbOverlayIn {
          from { opacity: 0 }
          to { opacity: 1 }
        }
        @keyframes lbOverlayOut {
          from { opacity: 1 }
          to { opacity: 0 }
        }
        @keyframes lbImageIn {
          from { opacity: 0; transform: scale(0.92) }
          to { opacity: 1; transform: scale(1) }
        }
        @keyframes lbImageOut {
          from { opacity: 1; transform: scale(1) }
          to { opacity: 0; transform: scale(0.92) }
        }
        .lb-overlay {
          backdrop-filter: blur(18px) saturate(160%);
          -webkit-backdrop-filter: blur(18px) saturate(160%);
          animation: ${isOpen ? 'lbOverlayIn' : 'lbOverlayOut'} 0.2s ease both;
        }
        .lb-content {
          animation: ${isOpen
            ? 'lbImageIn 0.3s cubic-bezier(0.22, 1, 0.36, 1)'
            : 'lbImageOut 0.2s ease'} both;
        }
        .lb-glass-orb {
          corner-shape: round;
          border: none;
          cursor: pointer;
          background: linear-gradient(180deg, var(--lg-pill-top), var(--lg-surface-strong));
          backdrop-filter: blur(16px) saturate(190%);
          -webkit-backdrop-filter: blur(16px) saturate(190%);
          box-shadow:
            0 12px 28px -6px var(--lg-shadow),
            inset 0 1.5px 0.5px var(--lg-rim-top),
            inset 0 -1px 1px var(--lg-rim-bottom);
        }
        .lb-glass-orb:hover {
          transform: scale(1.06);
        }
        .lb-glass-orb:active {
          transform: scale(0.95);
        }
        .lb-photo-frame {
          border-radius: 1.75rem;
          corner-shape: var(--corner-shape-g2);
          box-shadow:
            0 24px 60px -16px rgba(0, 0, 0, 0.52),
            0 0 0 1px var(--lg-rim-side);
        }
        .lb-caption-pill {
          border-radius: 9999px;
          corner-shape: round;
          padding: 0.45rem 1.15rem;
          background: linear-gradient(180deg, rgba(15, 23, 42, 0.52), rgba(15, 23, 42, 0.68));
          backdrop-filter: blur(16px) saturate(185%);
          -webkit-backdrop-filter: blur(16px) saturate(185%);
          box-shadow:
            0 12px 28px -8px rgba(0, 0, 0, 0.45),
            inset 0 1.2px 0.5px rgba(255, 255, 255, 0.45),
            inset 0 -1px 0.5px rgba(255, 255, 255, 0.12);
        }
      `}</style>

      {/* Backdrop */}
      <div
        className="lb-overlay fixed inset-0 z-[2000] flex items-center justify-center"
        style={{ background: 'var(--overlay-bg)' }}
        onClick={(e) => {
          if (e.target === e.currentTarget) handleClose()
        }}
      >
        {/* Close button */}
        <button
          type="button"
          onClick={handleClose}
          className="lb-glass-orb fixed top-5 right-5 z-[2001]
                     flex items-center justify-center w-12 h-12 rounded-full
                     text-[var(--text-heading)]
                     transition-transform duration-200"
          aria-label="关闭"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        {/* Navigation: prev */}
        {images.length > 1 && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); goPrev() }}
            className="lb-glass-orb fixed left-5 top-1/2 z-[2001] -translate-y-1/2
                       flex items-center justify-center w-12 h-12 rounded-full
                       text-[var(--text-heading)]
                       transition-transform duration-200"
            aria-label="上一张"
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
        )}

        {/* Navigation: next */}
        {images.length > 1 && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); goNext() }}
            className="lb-glass-orb fixed right-5 top-1/2 z-[2001] -translate-y-1/2
                       flex items-center justify-center w-12 h-12 rounded-full
                       text-[var(--text-heading)]
                       transition-transform duration-200"
            aria-label="下一张"
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        )}

        {/* Image + info */}
        <div className="lb-content flex flex-col items-center gap-4 max-w-[90vw] max-h-[85vh]">
          <img
            src={image.src}
            alt={image.alt}
            className="lb-photo-frame max-w-full max-h-[75vh] object-contain select-none"
          />
          {(image.title || (image.tags && image.tags.length > 0) || images.length > 1) && (
            <div className="lb-caption-pill flex flex-wrap items-center justify-center gap-2.5">
              {image.title && (
                <span className="text-white text-sm font-semibold">{image.title}</span>
              )}
              {image.tags && image.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {image.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-0.5 text-xs text-white/85 rounded-full bg-white/15"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              {images.length > 1 && (
                <span className="text-xs text-white/70 tabular-nums">
                  {index + 1} / {images.length}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
