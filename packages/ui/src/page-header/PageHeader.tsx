import { say } from '../say';
import { createContext, useContext, useId, type ReactNode } from 'react';
import { Heading } from '../section/Heading';
import { Loading } from '../section/Loading';

export interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  breadcrumbs?: ReactNode;
  loading?: boolean;
  labels?: { loading?: string };
}

const Tabs = createContext<ReactNode>(null);

/** The tabs of the place that the page is in. The frame gives them; the page shows them under its title. */
export const PageTabs = Tabs.Provider;
/** The same tabs, for what stands in place of a page while it is loaded. */
export const usePageTabs = () => useContext(Tabs);

/** The top of a page: where am I, what is this, what can I do here. */
export function PageHeader({ breadcrumbs, loading, labels, ...head }: PageHeaderProps) {
  const id = useId();
  const tabs = useContext(Tabs);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        {breadcrumbs}
        <Heading id={id} level={1} {...head} />
        {loading && <Loading label={labels?.loading ?? say('Loading')} />}
      </div>
      {tabs}
    </div>
  );
}
