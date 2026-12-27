// What an application may ask a user for. openid is always on.
import { Checkbox } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

import { productOfName } from '../../api/products';
import { useMember } from '../../auth/useMember';

export const SCOPES = [
  'openid',
  'profile',
  'email',
  'offline_access',
  'huginn.call',
  'muninn.user',
];

/** Whether the product of a scope is on; openid and the like are Heimdall's. */
function useScopeOn() {
  const { isOn } = useMember();
  return (scope: string) => isOn(productOfName(scope) ?? 'heimdall');
}

/** A scope in words; one this console does not know is shown by its name. */
export function ScopeName({ scope }: { scope: string }) {
  const { t } = useTranslation();
  const on = useScopeOn();
  if (!SCOPES.includes(scope)) return <code>{scope}</code>;
  const words = t(`page.clients.scope.${scope.replace('.', '_')}`);
  return <>{on(scope) ? words : t('common.notInstalled', { name: words })}</>;
}

export function Scopes({
  value,
  onChange,
  error,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  error: string | undefined;
}) {
  const { t } = useTranslation();
  const on = useScopeOn();
  // What the client holds beyond this list stays unless it is taken away here. A scope of a product
  // that is off is offered to nobody, and shown where it is already given.
  const offered = SCOPES.filter((scope) => on(scope) || value.includes(scope));
  const all = [...offered, ...value.filter((scope) => !SCOPES.includes(scope))];
  const words = (scope: string) => {
    if (!SCOPES.includes(scope)) return scope;
    const said = t(`page.clients.scope.${scope.replace('.', '_')}`);
    return on(scope) ? said : t('common.notInstalled', { name: said });
  };
  return (
    <fieldset className="flex min-w-0 flex-col">
      <legend className="mb-1 font-semibold">{t('page.clients.scopes')}</legend>
      {all.map((scope) => (
        <Checkbox
          key={scope}
          label={words(scope)}
          disabled={scope === 'openid'}
          checked={scope === 'openid' || value.includes(scope)}
          onCheckedChange={(on) =>
            onChange(on === true ? [...value, scope] : value.filter((one) => one !== scope))
          }
        />
      ))}
      {error && (
        <p role="alert" className="text-small text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
