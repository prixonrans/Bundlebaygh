import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageSquare, Users, X } from 'lucide-react';
import { WHATSAPP_GROUP_URL, WHATSAPP_SUPPORT_URL } from '../lib/whatsapp';

interface WhatsAppRolloutLauncherProps {
  onOpenChatAdmin?: () => void;
  groupUrl?: string;
  supportUrl?: string;
  variant?: 'floating' | 'inline';
  label?: string;
  className?: string;
}

const WhatsAppGlyph: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M19.11 17.21c-.27-.14-1.6-.79-1.85-.88-.25-.09-.43-.14-.61.14-.18.27-.7.88-.86 1.06-.16.18-.32.2-.59.07-.27-.14-1.15-.42-2.19-1.35-.81-.72-1.36-1.61-1.52-1.88-.16-.27-.02-.42.12-.55.12-.12.27-.32.41-.48.14-.16.18-.27.27-.45.09-.18.05-.34-.02-.48-.07-.14-.61-1.47-.84-2.01-.22-.53-.45-.46-.61-.47h-.52c-.18 0-.48.07-.73.34-.25.27-.96.94-.96 2.29s.98 2.66 1.12 2.84c.14.18 1.93 2.95 4.68 4.14.65.28 1.16.45 1.56.57.65.21 1.25.18 1.72.11.52-.08 1.6-.65 1.83-1.28.23-.63.23-1.17.16-1.28-.07-.11-.25-.18-.52-.32z" />
    <path d="M16.01 3.2c-7.06 0-12.8 5.74-12.8 12.8 0 2.26.59 4.46 1.71 6.4L3.1 29.05l6.81-1.79a12.74 12.74 0 006.1 1.55h.01c7.06 0 12.8-5.74 12.8-12.8 0-3.42-1.33-6.64-3.75-9.05A12.72 12.72 0 0016.01 3.2zm0 23.43h-.01a10.6 10.6 0 01-5.41-1.48l-.39-.23-4.04 1.06 1.08-3.94-.25-.4a10.62 10.62 0 01-1.63-5.64c0-5.86 4.77-10.63 10.64-10.63 2.84 0 5.51 1.11 7.52 3.12a10.56 10.56 0 013.11 7.52c0 5.86-4.77 10.62-10.62 10.62z" />
  </svg>
);

export const WhatsAppRolloutLauncher: React.FC<WhatsAppRolloutLauncherProps> = ({
  onOpenChatAdmin,
  groupUrl = WHATSAPP_GROUP_URL,
  supportUrl = WHATSAPP_SUPPORT_URL,
  variant = 'floating',
  label,
  className = ''
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const isFloating = variant === 'floating';

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center justify-end gap-2 max-w-full ${className}`}
    >
      {/* Rolling Left Expansion Tray */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="wa-rollout-tray"
            initial={{ opacity: 0, x: 24, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 20, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className={`flex items-center gap-1.5 rounded-full p-1 shadow-xl border backdrop-blur-xl origin-right ${
              isFloating
                ? 'bg-white/95 dark:bg-slate-900/95 border-emerald-300/80 dark:border-emerald-700/70'
                : 'bg-white/95 dark:bg-slate-900/95 border-emerald-300/80 dark:border-emerald-700/70'
            }`}
          >
            {groupUrl && (
              <motion.a
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.04 }}
                href={groupUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsOpen(false)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300 text-xs font-bold whitespace-nowrap transition-colors"
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>WhatsApp Group</span>
              </motion.a>
            )}

            {onOpenChatAdmin ? (
              <motion.button
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.08 }}
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onOpenChatAdmin();
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap transition-colors cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>Chat Admin</span>
              </motion.button>
            ) : (
              <motion.a
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.08 }}
                href={supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsOpen(false)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>Chat Admin</span>
              </motion.a>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rolling Circular WhatsApp Logo Trigger */}
      <motion.button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close WhatsApp options' : 'Open WhatsApp options (Group & Chat Admin)'}
        title="WhatsApp Group & Chat Admin"
        className={`relative inline-flex items-center justify-center rounded-full bg-[#16A34A] hover:bg-emerald-700 text-white shadow-lg shadow-emerald-600/25 border border-emerald-400/40 transition-colors cursor-pointer shrink-0 ${
          label && !isFloating ? 'h-11 px-3.5 gap-2' : 'w-11 h-11 sm:w-12 sm:h-12'
        }`}
      >
        <motion.span
          animate={{ rotate: isOpen ? -180 : 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 22 }}
          className="inline-flex items-center justify-center"
        >
          {isOpen ? <X className="w-5 h-5" /> : <WhatsAppGlyph className="w-6 h-6" />}
        </motion.span>
        {label && !isFloating && (
          <span className="text-xs font-bold whitespace-nowrap">{label}</span>
        )}
      </motion.button>
    </div>
  );
};
