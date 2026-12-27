// What the command menu can begin: the page with its form open, for who holds the permission.
import { startPage } from '../api/products';
import type { IsOn } from '../api/products';

type Can = (permission: string) => boolean;

const table = [
  { id: 'call', to: '/start' },
  { id: 'key', to: '/keys?new=1', needs: 'heimdall.keys.write' },
  { id: 'name', to: '/names?new=1', needs: 'huginn.names.write' },
  { id: 'rule', to: '/rules/new', needs: 'huginn.names.write' },
  { id: 'invite', to: '/members?new=1', needs: 'heimdall.members.write' },
  { id: 'user', to: '/users?new=1', needs: 'heimdall.users.create' },
  { id: 'client', to: '/clients?new=1', needs: 'heimdall.config.write' },
  { id: 'provider', to: '/providers?new=1', needs: 'huginn.providers.write' },
  { id: 'model', to: '/models?new=1', needs: 'huginn.models.write' },
  { id: 'guard', to: '/guards/new', needs: 'huginn.guards.write' },
  { id: 'ceiling', to: '/ceilings/new', needs: 'huginn.ceilings.write' },
] as const;

export const actions = (can: Can, isOn: IsOn = () => true) =>
  table.filter(
    (one) =>
      (one.id !== 'call' || startPage(isOn) !== undefined) && (!('needs' in one) || can(one.needs)),
  );
