import { useQuery } from '@tanstack/react-query';

import { api } from '../../api/client';
import type { components } from '../../api/generated/heimdall';
import { useMember } from '../../auth/useMember';

type Group = components['schemas']['Group'];

/** The groups, to choose by name; nothing for a member who may not list them. */
export function useGroupNames(): { id: string; name: string }[] {
  const allowed = useMember().can('heimdall.users.read');
  const groups = useQuery({
    queryKey: ['heimdall', 'groups', {}],
    queryFn: ({ signal }) => api<{ groups: Group[] }>('GET', '/heimdall/v1/groups', { signal }),
    enabled: allowed,
  });
  return groups.data?.groups ?? [];
}
