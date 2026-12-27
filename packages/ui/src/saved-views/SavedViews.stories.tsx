import type { Meta, StoryObj } from '@storybook/react-vite';
import { SavedViews, type SavedViewsProps } from './SavedViews';

const views = [
  { id: 'viw_1', name: 'Errors today', filter: 'status=error', shared: false, owner: 'usr_me' },
  { id: 'viw_2', name: 'Costly calls', filter: 'cost.min=1', shared: true, owner: 'usr_other' },
];

const meta: Meta<SavedViewsProps<string>> = {
  title: 'Data/SavedViews',
  component: SavedViews<string>,
  args: { views, me: 'usr_me', onOpen: () => {}, onSave: () => {}, onDelete: () => {} },
};
export default meta;
type Story = StoryObj<SavedViewsProps<string>>;

export const Closed: Story = {};
export const Open: Story = { args: { defaultOpen: true } };
export const Loading: Story = { args: { defaultOpen: true, loading: true } };
export const Empty: Story = { args: { defaultOpen: true, views: [] } };
export const Failed: Story = { args: { defaultOpen: true, error: 'The view was not saved.' } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: {
    defaultOpen: true,
    views: [{ ...views[0]!, name: 'Benutzerberechtigungsverwaltungseinstellungen', shared: true }],
    labels: {
      views: 'Gespeicherte Ansichten',
      share: 'Für sämtliche Seitenbesucherinnen freigeben',
      save: 'Ansicht speichern',
    },
  },
};
