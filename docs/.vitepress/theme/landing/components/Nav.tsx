import symbol from '../assets/starknet-symbol-dark.svg';
import { LINKS } from '../links';

export default function Nav() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 bg-gradient-to-b from-bg/90 to-transparent pb-6">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <a
          href={LINKS.home}
          className="flex items-center gap-2.5 rounded-full bg-bg/85 py-1.5 pl-1.5 pr-4 ring-1 ring-line backdrop-blur-md"
        >
          <img src={symbol} alt="" width="28" height="28" className="size-7" />
          <span className="text-[15px] font-bold tracking-tight">Kamui</span>
          <span className="hidden text-[13px] text-mute sm:inline">on Starknet</span>
        </a>
        <nav className="flex items-center gap-1 rounded-full bg-bg/85 p-1 text-[14px] ring-1 ring-line backdrop-blur-md">
          <a className="rounded-full px-3 py-1.5 text-mute transition hover:text-ink" href={LINKS.docs}>
            Docs
          </a>
          <a
            className="hidden rounded-full px-3 py-1.5 text-mute transition hover:text-ink sm:inline"
            href={LINKS.games}
          >
            Build a game
          </a>
          <a
            className="hidden rounded-full px-3 py-1.5 text-mute transition hover:text-ink sm:inline"
            href={LINKS.github}
          >
            GitHub
          </a>
          <a
            className="whitespace-nowrap rounded-full bg-surface-2 px-3 py-1.5 font-medium text-ink ring-1 ring-line-strong transition hover:ring-mute"
            href={LINKS.keychain}
          >
            <span className="sm:hidden">Keychain</span>
            <span className="hidden sm:inline">Open the keychain</span>
          </a>
        </nav>
      </div>
    </header>
  );
}
