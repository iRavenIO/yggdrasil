import type { Meta, StoryObj } from '@storybook/react-vite';
import { KeyValueInput } from './KeyValueInput';

const meta: Meta<typeof KeyValueInput> = {
  title: 'Forms/KeyValueInput',
  component: KeyValueInput,
  args: { label: 'Attributes', defaultValue: [{ key: 'team', value: 'research' }] },
};
export default meta;
type Story = StoryObj<typeof KeyValueInput>;

export const Default: Story = {};
export const Empty: Story = { args: { defaultValue: [] } };
export const Disabled: Story = { args: { disabled: true } };
export const German: Story = {
  args: {
    label: 'Benutzerberechtigungsverwaltungseinstellungen',
    defaultValue: [{ key: 'Aufbewahrungsfristenüberschreitungsbenachrichtigung', value: 'an' }],
    labels: { add: 'Eigenschaft hinzufügen', key: 'Schlüssel', value: 'Wert' },
  },
};
