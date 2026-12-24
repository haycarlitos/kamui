import linear from '../assets/starknet-linear-dark.svg';
import { LINKS } from '../links';

export default function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-14 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-sm">
          <a href={LINKS.starknet} className="inline-block" aria-label="Starknet">
            <img src={linear} alt="Starknet" width="160" height="36" className="h-9 w-auto" />
          </a>
          <p className="mt-5 text-sm leading-relaxed text-mute">
            Kamui is open source under the MIT license, built with the Starknet Foundation. It is not audited. Nothing
            on this page is financial advice.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-12 gap-y-2 text-sm sm:grid-cols-3">
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.25em] text-mute">Build</span>
            <a className="text-ink/90 hover:text-ink" href={LINKS.docs}>
              Documentation
            </a>
            <a className="text-ink/90 hover:text-ink" href={LINKS.quickstart}>
              Quickstart
            </a>
            <a className="text-ink/90 hover:text-ink" href={LINKS.games}>
              Build a game
            </a>
            <a className="text-ink/90 hover:text-ink" href={LINKS.github}>
              GitHub
            </a>
          </div>
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.25em] text-mute">Use</span>
            <a className="text-ink/90 hover:text-ink" href={LINKS.keychain}>
              Keychain, mainnet
            </a>
            <a className="text-ink/90 hover:text-ink" href={LINKS.sepolia}>
              Keychain, Sepolia
            </a>
            <a className="text-ink/90 hover:text-ink" href={LINKS.limitations}>
              Status and limitations
            </a>
          </div>
          {/* Static files, not docs pages: a target keeps VitePress's router from opening them as its 404. */}
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.25em] text-mute">Legal</span>
            <a className="text-ink/90 hover:text-ink" href={LINKS.privacy} target="_self">
              Privacy notice
            </a>
            <a className="text-ink/90 hover:text-ink" href={LINKS.terms} target="_self">
              Terms of use
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
