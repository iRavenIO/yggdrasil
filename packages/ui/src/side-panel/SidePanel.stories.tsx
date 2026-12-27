import type { Meta, StoryObj } from '@storybook/react-vite';
import { SidePanel } from './SidePanel';

const meta: Meta<typeof SidePanel> = { title: 'Frame/SidePanel', component: SidePanel };
export default meta;
type Story = StoryObj<typeof SidePanel>;

/** From 760 to 1179 only the button is seen. */
export const Default: Story = {
  args: { title: 'This step', children: 'The steps of the call.', panel: 'What this step did.' },
};
export const German: Story = {
  args: {
    ...Default.args,
    title: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
  },
};
export const Even: Story = { args: { ...Default.args, even: true } };
