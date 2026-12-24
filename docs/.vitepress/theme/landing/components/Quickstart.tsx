import { LINKS } from '../links';

// The three steps of the docs quickstart, shortened. Keep them in step with docs/guide/quickstart.md.
const STEPS = [
  {
    title: 'Add the SDK',
    code: `npm install @starknetfoundation/kamui-sdk starknet@11.12.0`,
    note: 'A built ESM package with types. Works with Vite, Next.js, SvelteKit, Bun and Node 22.',
  },
  {
    title: 'Ask for a session, in words',
    code: `import { beginConnect } from '@starknetfoundation/kamui-sdk';

const SESSION = {
  keychainUrl: 'https://sepolia.kamui.page',
  redirectUri: \`\${location.origin}/\`,
  appName: 'My game',
  validUntil: Math.floor(Date.now() / 1000) + 24 * 3600,
  maxCalls: 200,
  calls: [{ to: GAME, entrypoint: 'move' }],
};

location.assign(beginConnect(SESSION, localStorage));`,
    note: 'The player sees what your game may call, with what limits, until when. One approval.',
  },
  {
    title: 'Sign and sponsor your own calls',
    code: `import { beginExtend, sessionCall, sponsor } from '@starknetfoundation/kamui-sdk';

const prepared = await sessionCall(connection,
  [{ contractAddress: GAME, entrypoint: 'move', calldata: ['0x1'] }], provider);
if (!prepared) {
  // Every call of the session is used: ask to renew it.
  location.assign(beginExtend(connection, SESSION, localStorage));
} else {
  const hash = await sponsor('/api/kamui/sponsor', prepared.call);
}`,
    note: 'No popup. Your sponsor route pays the fee from your budget.',
  },
];

export default function Quickstart() {
  return (
    <section className="relative mx-auto max-w-6xl px-5 py-24 sm:py-32" id="quickstart" aria-label="Quickstart">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-16">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-accent">Quickstart</p>
          <h2 className="mt-4 text-4xl font-bold tracking-[-0.03em] sm:text-5xl">From nothing to a sponsored call.</h2>
          <p className="mt-4 max-w-[46ch] text-mute">
            Three steps in the browser. The full page adds the sponsor route for your server and the rules your page
            must follow.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a className="k-button k-button-primary" href={LINKS.quickstart}>
              Read the quickstart
            </a>
            <a className="k-button k-button-ghost" href={LINKS.npm}>
              SDK on npm
            </a>
          </div>
        </div>
        <ol className="flex min-w-0 flex-col gap-4">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              className="min-w-0 overflow-hidden rounded-[var(--radius-l)] bg-surface ring-1 ring-line"
            >
              <div className="flex items-center gap-3 px-5 pt-5">
                <span className="grid size-7 place-items-center rounded-full bg-[image:var(--k-gradient)] font-mono text-xs text-on-accent">
                  {i + 1}
                </span>
                <h3 className="font-semibold">{step.title}</h3>
              </div>
              <pre className="mx-5 mt-4 overflow-x-auto rounded-[var(--radius-m)] bg-[#000000] p-4 text-[13px] leading-relaxed text-[#e6e6f5] ring-1 ring-line">
                <code>{step.code}</code>
              </pre>
              <p className="px-5 pb-5 pt-3 text-sm text-mute">{step.note}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
