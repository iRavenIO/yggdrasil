// The versions of one template: the steps of a draft, the try, the
// publishing, the progress and the spaces that a version failed for.
import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';

import { useTemplates, useVersionList } from '../../api/hooks/templates';
import { useMember } from '../../auth/useMember';
import { ObjectHeader } from '../../shell/ObjectHeader';
import { Missing, PageState } from '../../shell/states';
import { VersionsOf } from './templates/Versions';

export default function TemplatePage({ title }: { title: string }) {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const may = useMember().can('muninn.config.write');
  const templates = useTemplates();
  const versions = useVersionList(id);
  const found = templates.data?.find((one) => one.id === id);
  if (templates.data && !found) {
    return <Missing back="/templates" title={title} text={t('page.templates.gone')} />;
  }
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <ObjectHeader list={{ to: '/templates', label: title }} id={id} name={found?.name ?? id} />
      <PageState
        query={versions}
        isEmpty={(all) => all.length === 0}
        empty={{ text: t('page.templates.noVersions') }}
      >
        {(all) => <VersionsOf id={id} kind={found?.for} versions={all} may={may} />}
      </PageState>
    </div>
  );
}
