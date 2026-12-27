// The open alerts as things to attend to: what one cause brings is one item.
import type { components } from '../../api/generated/odin';
import { entry } from '../trace/path';

type Alert = components['schemas']['Alert'];

export interface Item {
  alert: Alert;
  /** Alerts that the first one causes, or that say less of the same. */
  joined: Alert[];
  since: string;
}

export const data = (alert: Alert, key: string): string => {
  const found = entry(alert.data, key);
  return typeof found === 'string' || typeof found === 'number' ? String(found) : '';
};

const worst = { critical: 0, warning: 1, info: 2 };
const last = (key: string) => key.slice(key.lastIndexOf('.') + 1);

/** The key of the alert that says this one, when it is open. */
function causeOf(alert: Alert): string {
  if (alert.key.startsWith('huginn.route.unhealthy.')) {
    return `huginn.model.unavailable.${data(alert, 'model')}`;
  }
  if (alert.key.startsWith('huginn.ceiling.warn.')) {
    return `huginn.ceiling.reached.${last(alert.key)}`;
  }
  return '';
}

export function itemsOf(alerts: Alert[]): Item[] {
  const open = alerts.filter((one) => one.state !== 'closed');
  const items = new Map<string, Item>();
  const caused: Alert[] = [];
  const keys = new Set(open.map((one) => one.key));
  for (const alert of open) {
    if (keys.has(causeOf(alert))) caused.push(alert);
    else items.set(alert.key, { alert, joined: [], since: alert.first_at });
  }
  for (const alert of caused) {
    const item = items.get(causeOf(alert))!;
    item.joined.push(alert);
    if (alert.first_at < item.since) item.since = alert.first_at;
  }
  return [...items.values()].sort(
    (a, b) => worst[a.alert.severity] - worst[b.alert.severity] || a.since.localeCompare(b.since),
  );
}
