import type { Meta, StoryObj } from '@storybook/react-vite';
import { OpenChip, ToggleChip } from './ToggleChip';

const meta: Meta<typeof ToggleChip> = {
  title: 'Forms/ToggleChip',
  component: ToggleChip,
  args: { label: 'Refused only' },
};
export default meta;
type Story = StoryObj<typeof ToggleChip>;

const long = 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung';

export const Off: Story = {};
export const On: Story = { args: { defaultPressed: true } };
export const Disabled: Story = { args: { disabled: true } };
/** It opens a panel; with a value it looks as what is chosen does. */
export const Opens: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <OpenChip words="Who" />
      <OpenChip on words="Who: Ada Bakker" />
      <OpenChip on words={`Who: ${long}`} />
    </div>
  ),
};
export const German: Story = { args: { label: long, defaultPressed: true } };
