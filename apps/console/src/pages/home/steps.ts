// What an alert does to callers and the next steps from it, by the family of its key.
const last = (key: string) => encodeURIComponent(key.slice(key.lastIndexOf('.') + 1));

export const effects = [
  'ceilingReached',
  'ceilingWarn',
  'route',
  'model',
  'provider',
  'price',
] as const;
export const steps = [
  'ceiling',
  'raise',
  'spent',
  'health',
  'names',
  'model',
  'provider',
  'models',
  'mail',
  'webhooks',
  'alert',
] as const;

const starts: [string, (typeof effects)[number]][] = [
  ['huginn.ceiling.reached.', 'ceilingReached'],
  ['huginn.ceiling.warn.', 'ceilingWarn'],
  ['huginn.route.unhealthy.', 'route'],
  ['huginn.model.unavailable.', 'model'],
  ['huginn.provider.auth.', 'provider'],
  ['huginn.price.missing', 'price'],
];

export const effectOf = (key: string) => starts.find(([start]) => key.startsWith(start))?.[1];

interface Step {
  to: string;
  label: (typeof steps)[number];
  permission: string;
}

const catalogue = 'huginn.catalog.read';

/** At most two. An alert that is not known here leads to the list of alerts. */
export function stepsOf(key: string, ceiling?: string): Step[] {
  const health: Step = { to: '/health', label: 'health', permission: catalogue };
  const family = effectOf(key);
  if (family === 'ceilingReached' || family === 'ceilingWarn') {
    const reached = family === 'ceilingReached' && ceiling;
    return [
      reached
        ? {
            to: `/ceilings/${ceiling}?raise=1`,
            label: 'raise',
            permission: 'huginn.ceilings.write',
          }
        : { to: '/ceilings', label: 'ceiling', permission: 'huginn.ceilings.read' },
      { to: '/usage', label: 'spent', permission: 'huginn.usage.read' },
    ];
  }
  if (family === 'route') {
    return [health, { to: '/names', label: 'names', permission: catalogue }];
  }
  if (family === 'model') {
    return [{ to: `/models/${last(key)}`, label: 'model', permission: catalogue }, health];
  }
  if (family === 'provider') {
    return [{ to: `/providers/${last(key)}`, label: 'provider', permission: catalogue }, health];
  }
  if (family === 'price') return [{ to: '/models', label: 'models', permission: catalogue }];
  if (key.startsWith('odin.mail.')) {
    return [{ to: '/mail', label: 'mail', permission: 'odin.settings.read' }];
  }
  if (key.startsWith('odin.webhook.')) {
    return [{ to: '/webhooks', label: 'webhooks', permission: 'odin.webhooks.read' }];
  }
  return [{ to: '/alerts', label: 'alert', permission: 'odin.alerts.read' }];
}
