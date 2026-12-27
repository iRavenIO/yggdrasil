import { buttonClass, PageHeader } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';
import { NavLink, useParams } from 'react-router';

import { useMember } from '../../auth/useMember';
import { NotFound } from '../../shell/states';
import { SettingRows, Settings as All } from './SettingList';

export default function SettingsPage({ title }: { title: string }) {
  const { t, i18n } = useTranslation();
  const { product = 'odin' } = useParams();
  const { isOn } = useMember();
  const named = (one: string) => (i18n.exists(`products.${one}`) ? t(`products.${one}`) : one);
  if (!isOn(product)) return <NotFound notInstalled />;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader title={title} description={t('page.settings.text')} />
      <All>
        {(settings) => {
          // The settings of the portal are Odin's, and go with Draupnir.
          const shown = settings.filter(
            (one) =>
              isOn(one.product) && (isOn('draupnir') || !one.name.startsWith('odin.portal.')),
          );
          const products = [...new Set(shown.map((one) => one.product))].sort();
          const mine = shown.filter((one) => one.product === product);
          return (
            <>
              <nav
                aria-label={t('page.settings.products')}
                className="flex min-w-0 flex-wrap gap-1"
              >
                {/* One product is no choice. */}
                {products.length > 1 &&
                  products.map((one) => (
                    <NavLink
                      key={one}
                      to={`/settings/${encodeURIComponent(one)}`}
                      aria-current={one === product ? 'page' : undefined}
                      // Words, not a second row of pills under the tabs.
                      className={`flex min-h-control min-w-0 items-center rounded-full px-3 text-body wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                        one === product
                          ? 'bg-chosen font-semibold text-text'
                          : 'text-text-muted hover:bg-quiet-hover'
                      }`}
                    >
                      {named(one)}
                    </NavLink>
                  ))}
              </nav>
              <SettingRows
                settings={mine}
                // The chosen product above is the title; alone it has none, and the card says it.
                {...(products.length === 1 && { title: named(product) })}
                action={
                  products[0] && (
                    <NavLink
                      to={`/settings/${encodeURIComponent(products[0])}`}
                      className={buttonClass()}
                    >
                      {t('page.settings.others')}
                    </NavLink>
                  )
                }
              />
            </>
          );
        }}
      </All>
    </div>
  );
}
