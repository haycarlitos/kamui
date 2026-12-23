import { LINKS } from '../links';

export default function Agents() {
  return (
    <section className="relative mx-auto max-w-6xl px-5 pb-24 sm:pb-32" aria-label="Coding agents">
      <div className="relative overflow-hidden rounded-[var(--radius-l)] bg-surface p-8 ring-1 ring-line sm:p-12">
        <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-[image:var(--k-gradient)] opacity-20 blur-3xl" />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-center">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-accent">For coding agents</p>
            <h2 className="mt-4 text-3xl font-bold tracking-[-0.03em] sm:text-4xl">Point your agent at Kamui.</h2>
            <p className="mt-4 max-w-[52ch] text-mute">
              The whole documentation is one text file, and the repository carries a skill that tells an agent how a
              Kamui game is put together: the words the keychain uses, the session it should ask for, the sponsor route,
              the tests to run.
            </p>
          </div>
          <ul className="flex flex-col gap-3">
            {[
              { href: LINKS.llms, label: 'llms.txt', text: 'Every docs page, indexed' },
              { href: LINKS.llmsFull, label: 'llms-full.txt', text: 'The whole site in one file' },
              {
                href: LINKS.skill,
                label: 'skills/build-on-kamui',
                text: 'A skill for Claude Code, Cursor and friends',
              },
              { href: LINKS.agents, label: 'Coding agents guide', text: 'How to brief an agent on Kamui' },
            ].map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  className="flex items-center justify-between gap-4 rounded-[var(--radius-m)] bg-bg/60 px-4 py-3 ring-1 ring-line transition hover:ring-line-strong"
                >
                  <span>
                    <span className="block font-mono text-sm text-ink">{item.label}</span>
                    <span className="block text-sm text-mute">{item.text}</span>
                  </span>
                  <span aria-hidden="true" className="text-mute">
                    ↗
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
