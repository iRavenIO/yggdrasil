// A sample of the tokens for the story and the tests. It is not a component of the library.
const swatches = [
  'bg-primary text-primary-text hover:bg-primary-hover active:bg-primary-pressed',
  'bg-chosen text-text',
  'bg-card text-text-muted',
  'bg-surface-raised text-success',
  'bg-surface-raised text-warning shadow-menu',
  'bg-surface-raised text-danger shadow-dialog',
  'border border-border text-info',
];

const charts = ['bg-data-1', 'bg-data-2', 'bg-data-3', 'bg-data-4'];

const kinds = [
  'bg-kind-sea text-kind-sea-word',
  'bg-kind-violet text-kind-violet-word',
  'bg-kind-green text-kind-green-word',
  'bg-kind-sand text-kind-sand-word',
  'bg-kind-rose text-kind-rose-word',
  'bg-kind-slate text-kind-slate-word',
];

export function ThemeSample({ theme }: { theme: 'light' | 'dark' }) {
  return (
    <section data-theme={theme} className="bg-background p-5 font-sans text-body text-text">
      <h2 className="font-display text-dialog font-bold">Theme: {theme}</h2>
      <p>
        <a className="text-link underline">A link</a>. Ελληνικά, Кириллица, Zażółć.
      </p>
      <code className="font-mono text-small">const answer = 42;</code>
      {swatches.map((classes) => (
        <div
          key={classes}
          className={`mt-2 flex h-control items-center rounded-row px-3 ${classes}`}
        >
          {classes.split(' ')[0]}
        </div>
      ))}
      <div className="mt-4 flex gap-1">
        {charts.map((classes) => (
          <span key={classes} className={`size-6 rounded-badge ${classes}`} />
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-1">
        {kinds.map((classes) => (
          <span key={classes} className={`rounded-badge px-2 ${classes}`}>
            {classes.split(' ')[0]!.slice('bg-kind-'.length)}
          </span>
        ))}
      </div>
    </section>
  );
}
