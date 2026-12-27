// The installation's name, logo and colour. A wrong or missing answer leaves
// the defaults.
import { applyBrand } from '@iraven/odin-ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '../api/client';
import { isRecord, textOf } from './read';

/** A path of this installation, or an https address. */
function address(value: string): string | undefined {
  if (value.startsWith('https://')) return value;
  return value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')
    ? value
    : undefined;
}

function read(body: unknown) {
  const answer = isRecord(body) ? body : {};
  const color = textOf(answer['color']);
  return {
    name: textOf(answer['name']).trim(),
    logo: address(textOf(answer['logo_url'])),
    // The server has no second logo yet; until it answers with one, the first stands in both themes.
    logoDark: address(textOf(answer['logo_dark_url'])),
    color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : undefined,
  };
}

function useBrandQuery() {
  return useQuery({
    queryKey: ['odin', 'brand'],
    queryFn: async ({ signal }) => read(await api<unknown>('GET', '/odin/v1/brand', { signal })),
    staleTime: Infinity,
  });
}

export function useBrandName(): string {
  const { t } = useTranslation();
  return useBrandQuery().data?.name || t('common.appName');
}

/** The brand, applied to the page. */
export function useBrand() {
  const name = useBrandName();
  const { data } = useBrandQuery();
  const color = data?.color;
  useEffect(() => {
    if (color) applyBrand(color);
  }, [color]);
  return { name, logo: data?.logo, logoDark: data?.logoDark };
}
