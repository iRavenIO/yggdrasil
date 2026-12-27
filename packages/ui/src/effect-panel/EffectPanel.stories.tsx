import type { Meta, StoryObj } from '@storybook/react-vite';
import { EffectPanel } from './EffectPanel';

const meta: Meta<typeof EffectPanel> = {
  title: 'Layout/EffectPanel',
  component: EffectPanel,
  args: { title: 'What would happen', effect: <p>1,204 calls today.</p>, children: <p>Form</p> },
};
export default meta;
type Story = StoryObj<typeof EffectPanel>;

export const Beside: Story = {};
export const German: Story = {
  args: {
    title: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    effect: <p>Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung</p>,
  },
};
