import type { Meta, StoryObj } from '@storybook/react-vite';
import { Split } from './Split';

const meta: Meta<typeof Split> = {
  title: 'Layout/Split',
  component: Split,
  args: { children: <p>Main</p>, aside: <p>Aside</p> },
};
export default meta;
type Story = StoryObj<typeof Split>;

export const AsideAtEnd: Story = {};
export const AsideAtStart: Story = { args: { side: 'start' } };
export const German: Story = {
  args: { aside: <p className="wrap-anywhere">Benutzerberechtigungsverwaltungseinstellungen</p> },
};
