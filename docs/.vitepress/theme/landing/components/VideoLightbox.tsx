import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { embed, type Game } from '../games';

export default function VideoLightbox({ game, onClose }: { game: Game | null; onClose: () => void }) {
  useEffect(() => {
    if (!game) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [game, onClose]);

  return (
    <AnimatePresence>
      {game && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/90 p-4 backdrop-blur-sm"
          onClick={onClose}
          role="dialog"
          aria-label={`${game.title} video`}
        >
          <motion.div
            initial={{ scale: 0.96, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 12 }}
            transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
            className="w-full max-w-4xl overflow-hidden rounded-[var(--radius-l)] bg-surface shadow-card ring-1 ring-line-strong"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3">
              <div className="flex items-baseline gap-3">
                <span className="font-semibold">{game.title}</span>
                <span className="font-mono text-xs uppercase tracking-[0.2em] text-mute">{game.genre}</span>
                {game.onStarknet && (
                  <span className="rounded-full bg-ok/15 px-2 py-0.5 text-xs font-medium text-ok">On Starknet</span>
                )}
              </div>
              <button
                onClick={onClose}
                className="rounded-full px-3 py-1 text-sm text-mute ring-1 ring-line transition hover:text-ink"
                aria-label="Close"
              >
                Close
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={embed(game)}
                title={game.title}
                className="h-full w-full"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
