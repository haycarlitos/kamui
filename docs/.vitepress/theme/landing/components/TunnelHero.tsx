// A 3D fly-through: cards burst out of a golden-angle tunnel toward the camera as the page scrolls.
// Adapted from "Perspective Tunnel Hero" by daiwiikharihar on 21st.dev: the original drives the
// tunnel from the wheel inside a fixed viewport and never lets the page scroll on; this one is a
// tall section with a sticky stage, so it follows the page's own scroll, on touch screens too.
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { GAMES, thumbnail, type Game } from '../games';
import { LINKS } from '../links';

type Stage = { width: number; height: number; isMobile: boolean };

type CardData = {
  game: Game;
  angleCos: number;
  angleSin: number;
  radiusFactorX: number;
  radiusFactorY: number;
  rotationZ: number;
  index: number;
};

const CARDS: CardData[] = GAMES.map((game, i) => {
  const goldenAngle = i * 137.5 * (Math.PI / 180);
  return {
    game,
    angleCos: Math.cos(goldenAngle),
    angleSin: Math.sin(goldenAngle),
    radiusFactorX: 0.28 + (i % 3) * 0.08,
    radiusFactorY: 0.26 + (i % 2) * 0.09,
    rotationZ: (i % 2 === 0 ? 1 : -1) * (3 + (i % 5) * 2),
    index: i,
  };
});

const SPRING = { stiffness: 60, damping: 25, mass: 0.5 };

function useCameraParallax() {
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, SPRING);
  const y = useSpring(rawY, SPRING);
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      rawX.set((e.clientX / window.innerWidth - 0.5) * 2);
      rawY.set((e.clientY / window.innerHeight - 0.5) * 2);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [rawX, rawY]);
  return { x, y };
}

function CardFace({ game }: { game: Game }) {
  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl bg-surface shadow-card ring-1 ring-white/15 transition-all duration-500 group-hover:ring-accent/70 group-focus-visible:ring-accent group-hover:shadow-[0_24px_64px_#ec796b40]">
      <img
        src={thumbnail(game)}
        alt=""
        draggable={false}
        loading="lazy"
        className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
      />
      <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-[#000000]/90 via-[#000000]/10 to-transparent p-3 sm:p-4">
        <div className="flex justify-between">
          {game.onStarknet ? (
            <span className="rounded-full bg-ok/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-ok backdrop-blur">
              On Starknet
            </span>
          ) : (
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-white/80 backdrop-blur">
              Could be next
            </span>
          )}
          <span
            className="grid size-7 place-items-center rounded-full bg-white/10 text-white/90 opacity-0 backdrop-blur transition group-hover:opacity-100"
            aria-hidden="true"
          >
            <svg width="10" height="12" viewBox="0 0 10 12" fill="currentColor">
              <path d="M0 0l10 6-10 6z" />
            </svg>
          </span>
        </div>
        <div className="text-left">
          <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/70">{game.genre}</div>
          <div className="text-sm font-semibold text-white sm:text-base">{game.title}</div>
        </div>
      </div>
    </div>
  );
}

function TunnelCard({
  card,
  progress,
  pointer,
  total,
  stage,
  onOpen,
}: {
  card: CardData;
  progress: MotionValue<number>;
  pointer: { x: MotionValue<number>; y: MotionValue<number> };
  total: number;
  stage: Stage;
  onOpen: (game: Game) => void;
}) {
  // Cards wait until the headline has started to leave (see titleOpacity below).
  const lead = 0.12;
  const staggerSpan = 0.5;
  const start = lead + (card.index / total) * (1 - staggerSpan - lead);
  const end = start + staggerSpan;
  const local = useTransform(progress, [start, end], [0, 1]);
  const farZ = stage.isMobile ? -1200 : -1700;
  const nearZ = stage.isMobile ? 350 : 500;
  const z = useTransform(local, [0, 1], [farZ, nearZ]);
  const opacity = useTransform(local, [0, 0.18, 0.82, 0.98], [0, 1, 1, 0]);
  const cardWidth = stage.isMobile
    ? Math.max(130, Math.min(180, stage.width * 0.38))
    : Math.max(180, Math.min(270, stage.width * 0.18));
  const baseX = card.angleCos * (stage.width * card.radiusFactorX);
  const baseY = card.angleSin * (stage.height * card.radiusFactorY);
  const pan = stage.isMobile ? 20 : 45;
  const transform = useTransform([z, pointer.x, pointer.y], ([currZ, px, py]: number[]) => {
    const ox = baseX - px! * pan;
    const oy = baseY - py! * pan;
    return `translate3d(calc(-50% + ${ox}px), calc(-50% + ${oy}px), ${currZ}px) rotateZ(${card.rotationZ}deg)`;
  });
  const { game } = card;
  return (
    <motion.button
      type="button"
      onClick={() => onOpen(game)}
      style={{ width: cardWidth, transform, opacity, zIndex: card.index + 1 }}
      className="group pointer-events-auto absolute left-1/2 top-1/2 aspect-[4/5] cursor-pointer select-none will-change-transform focus:outline-none"
      aria-label={`Play the ${game.title} video`}
    >
      <CardFace game={game} />
    </motion.button>
  );
}

function Headline() {
  return (
    <>
      <p className="mb-5 font-mono text-[11px] uppercase tracking-[0.4em] text-accent sm:text-xs">
        Open source embedded wallet for Starknet
      </p>
      <h1 className="text-5xl font-bold leading-[0.95] tracking-[-0.03em] sm:text-7xl md:text-8xl">
        Sign in with Google.
        <br />
        <span className="k-gradient-text">Ship the game.</span>
      </h1>
      <p className="mt-6 max-w-[40ch] text-base text-mute sm:text-lg">
        The wallet your players never install. One approval, then your game signs and pays. Open source, with the
        Starknet Foundation.
      </p>
      <div className="pointer-events-auto mt-8 flex flex-wrap items-center justify-center gap-3">
        <a className="k-button k-button-primary" href={LINKS.quickstart}>
          Start building
        </a>
        <a className="k-button k-button-ghost" href={LINKS.games}>
          See how a game does it
        </a>
      </div>
      <p className="pointer-events-auto mt-6 text-sm text-mute">
        <strong className="text-warn">Not audited, early on mainnet.</strong> Keep only what you can afford to lose.{' '}
        <a className="underline underline-offset-4 hover:text-ink" href={LINKS.limitations}>
          Status and limitations
        </a>
      </p>
    </>
  );
}

function Outro() {
  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-accent">
        Four on Starknet. Four could be next.
      </p>
      <h2 className="mt-4 text-3xl font-bold tracking-[-0.03em] sm:text-5xl">One sign-in for all of them.</h2>
      <p className="mt-4 max-w-[40ch] text-mute">
        Same keychain for every game. A player who signed in once is known everywhere.
      </p>
    </>
  );
}

// For readers who asked for reduced motion: the same words and cards, laid out and still.
function StillHero({ onOpen }: { onOpen: (game: Game) => void }) {
  return (
    <section className="relative isolate z-0 overflow-hidden pb-24" aria-label="Kamui">
      <div className="k-backdrop" />
      <div className="relative mx-auto flex min-h-[100svh] max-w-3xl flex-col items-center justify-center px-6 pt-24 text-center">
        <Headline />
      </div>
      <div className="relative mx-auto grid max-w-6xl grid-cols-2 gap-4 px-5 md:grid-cols-4">
        {GAMES.map((game) => (
          <button
            key={game.id}
            type="button"
            onClick={() => onOpen(game)}
            className="group aspect-[4/5] cursor-pointer focus:outline-none"
            aria-label={`Play the ${game.title} video`}
          >
            <CardFace game={game} />
          </button>
        ))}
      </div>
      <div className="relative mx-auto mt-16 flex max-w-2xl flex-col items-center px-6 text-center">
        <Outro />
      </div>
    </section>
  );
}

export default function TunnelHero({ onOpen }: { onOpen: (game: Game) => void }) {
  return useReducedMotion() ? <StillHero onOpen={onOpen} /> : <Tunnel onOpen={onOpen} />;
}

function Tunnel({ onOpen }: { onOpen: (game: Game) => void }) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage>({ width: 1440, height: 900, isMobile: false });

  useEffect(() => {
    const update = () =>
      setStage({ width: window.innerWidth, height: window.innerHeight, isMobile: window.innerWidth < 768 });
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] });
  // Stiff enough that the stage keeps up with the wheel; the spring only rounds off the steps.
  const progress = useSpring(scrollYProgress, { stiffness: 170, damping: 32, restDelta: 0.0001 });
  const pointer = useCameraParallax();

  // The headline leaves before the cards reach the camera, so the two never fight for the eye.
  const titleScale = useTransform(progress, [0, 0.28], [1, 1.12]);
  const titleOpacity = useTransform(progress, [0, 0.1, 0.26], [1, 1, 0]);
  const promptOpacity = useTransform(progress, [0, 0.1], [1, 0]);
  const outroOpacity = useTransform(progress, [0.8, 0.95], [0, 1]);

  return (
    // Phones get more scroll room: the tunnel runs over the section height minus one viewport, and a
    // phone viewport is short, so 180svh would be over in half a thumb.
    <section ref={sectionRef} className="relative isolate z-0 h-[260svh] md:h-[180svh]" aria-label="Kamui">
      <div
        className="sticky top-0 flex h-[100svh] w-full items-center justify-center overflow-hidden"
        style={{ perspective: stage.isMobile ? '900px' : '1200px', transformStyle: 'preserve-3d' }}
      >
        <div className="k-backdrop" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#ffffff14_1px,transparent_1px)] [background-size:28px_28px] [mask-image:radial-gradient(ellipse_70%_70%_at_50%_50%,#000_60%,transparent_100%)]" />
        <div className="pointer-events-none absolute h-[48vmin] w-[48vmin] rounded-full border border-accent/20" />
        <div className="pointer-events-none absolute h-[76vmin] w-[76vmin] rounded-full border border-dashed border-white/10" />

        <motion.div
          style={{ scale: titleScale, opacity: titleOpacity }}
          className="pointer-events-none z-0 flex max-w-3xl flex-col items-center px-6 text-center"
        >
          <Headline />
        </motion.div>

        <motion.div
          style={{ opacity: promptOpacity }}
          className="pointer-events-none absolute bottom-8 z-20 flex flex-col items-center gap-2 px-6 text-center font-mono text-[11px] uppercase tracking-[0.3em] text-mute"
        >
          <span className="sm:hidden">Scroll to fly through</span>
          <span className="hidden sm:inline">Scroll to fly through what you could build</span>
          <div className="h-6 w-px bg-gradient-to-b from-accent to-transparent" />
        </motion.div>

        <motion.div
          style={{ opacity: outroOpacity }}
          className="pointer-events-none absolute z-0 flex max-w-2xl flex-col items-center px-6 text-center"
        >
          <Outro />
        </motion.div>

        <div className="pointer-events-none absolute inset-0" style={{ transformStyle: 'preserve-3d' }}>
          {CARDS.map((card) => (
            <TunnelCard
              key={card.game.id}
              card={card}
              progress={progress}
              pointer={pointer}
              total={CARDS.length}
              stage={stage}
              onOpen={onOpen}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
