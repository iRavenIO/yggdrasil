// Which role holds which permission.
// permissions.test.ts compares them with permissions.spec.md. This only hides controls: the server decides.

export const all = ['owner', 'admin', 'developer', 'reader'] as const;
const makers = ['owner', 'admin', 'developer'] as const;
const managers = ['owner', 'admin'] as const;
const owner = ['owner'] as const;

export type Role = (typeof all)[number];

export const permissions: Readonly<Record<string, readonly Role[]>> = {
  'heimdall.users.read': all,
  'heimdall.users.create': managers,
  'heimdall.users.write': managers,
  'heimdall.users.delete': managers,
  'heimdall.groups.write': managers,
  'heimdall.members.read': all,
  'heimdall.members.write': managers,
  'heimdall.owner.transfer': owner,
  'heimdall.providers.read': all,
  'heimdall.config.read': all,
  'heimdall.config.write': managers,
  'heimdall.keys.read': all,
  'heimdall.keys.write': makers,

  'odin.settings.read': all,
  'odin.settings.write': managers,
  'odin.resources.write': owner,
  'odin.documents.write': managers,
  'odin.events.read': all,
  'odin.webhooks.read': all,
  'odin.webhooks.write': makers,
  'odin.alerts.read': all,
  'odin.alerts.write': managers,

  'huginn.catalog.read': all,
  'huginn.usage.read': all,
  'huginn.ceilings.read': all,
  'huginn.jobs.read': all,
  'huginn.names.write': makers,
  'huginn.route.override': makers,
  'huginn.route.any_model': makers,
  'huginn.providers.write': managers,
  'huginn.models.write': managers,
  'huginn.guards.write': managers,
  'huginn.ceilings.write': managers,

  'saga.traces.read': all,
  'saga.config.read': all,
  'saga.content.read': makers,
  'saga.scores.write': makers,
  'saga.evals.write': makers,
  'saga.share': makers,
  'saga.config.write': managers,
  'saga.export': managers,

  'muninn.spaces.read': all,
  'muninn.shared.read': all,
  'muninn.shared.write': makers,
  'muninn.shared.manage': managers,
  'muninn.config.write': managers,
  'muninn.content.read': owner,
};

/** The role that holds only the rights in its token. */
export const MANAGER = 'manager';

/** The one attribute of a user that a right names; every other role writes it with the user. */
export const ATTRIBUTE = 'heimdall.users.attribute.write';

/**
 * Whether the role holds the permission. A permission may name one thing after a colon, such as
 * "odin.settings.write:odin.brand.name", or ":*" for at least one thing. Only a manager's rights
 * tell things apart: another role that holds the permission holds it for everything.
 */
export function can(role: string, permission: string, rights: readonly string[] = []): boolean {
  const [whole = '', thing] = permission.split(':');
  if (role === MANAGER) {
    const has = (name: string) =>
      rights.some(
        (right) =>
          right === name ||
          (thing === '*' ? right.startsWith(`${name}:`) : right === `${name}:${thing}`),
      );
    // Who may write a setting may read it.
    return has(whole) || (whole === 'odin.settings.read' && has('odin.settings.write'));
  }
  const held = whole === ATTRIBUTE ? 'heimdall.users.write' : whole;
  if (!Object.hasOwn(permissions, held)) return false;
  return permissions[held]?.some((holder) => holder === role) ?? false;
}

const rising: readonly Role[] = ['reader', 'developer', 'admin', 'owner'];

/** The least role that holds every one of the permissions. */
export function leastRole(needed: readonly string[]): Role {
  return rising.find((role) => needed.every((permission) => can(role, permission))) ?? 'owner';
}

// The scopes an installation key may hold, each with the roles whose members may give it
// (the key scopes in internal/domain/scopes.go of heimdall).
// act_for_user is no permission: only an owner or an admin gives it. The server decides all the same.
export const keyScopes: Readonly<Record<string, readonly Role[]>> = {
  'heimdall.users.read': makers,
  'heimdall.users.create': managers,
  'heimdall.users.write': managers,
  'heimdall.users.delete': managers,
  'heimdall.groups.write': managers,
  act_for_user: managers,
  'odin.events.read': makers,
  'huginn.call': makers,
  'huginn.route.override': makers,
  'huginn.route.any_model': makers,
  'huginn.usage.read': makers,
  'huginn.jobs.read': makers,
  'huginn.jobs.write': makers,
  'saga.ingest': makers,
  'saga.prompts.read': makers,
  'saga.traces.read': makers,
  'saga.content.read': makers,
  'muninn.user': makers,
  'muninn.shared.read': makers,
  'muninn.shared.write': makers,
};

/** The scopes a member with this role may give to a key. */
export const scopesFor = (role: string) =>
  Object.keys(keyScopes).filter((scope) => keyScopes[scope]?.some((one) => one === role));

/** The roles a member may give to another. The owner's role moves by the transfer only. */
export type Given = Exclude<Role, 'owner'> | typeof MANAGER;

export const givableRoles = (role: string): readonly Given[] =>
  can(role, 'heimdall.members.write') ? ['admin', 'developer', 'reader', MANAGER] : [];
