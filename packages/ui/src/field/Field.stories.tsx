import type { Meta, StoryObj } from '@storybook/react-vite';
import { Input } from '../input/Input';
import { Field } from './Field';

const meta: Meta<typeof Field> = {
  title: 'Forms/Field',
  component: Field,
  args: { label: 'Name', children: <Input /> },
};
export default meta;
type Story = StoryObj<typeof Field>;

export const Default: Story = { args: { help: 'Shown to other members.' } };
export const Error: Story = { args: { error: 'A name is needed.' } };
export const Wide: Story = { args: { wide: true } };
export const Disabled: Story = { args: { children: <Input disabled /> } };
export const German: Story = {
  args: {
    label: 'Benutzerberechtigungsverwaltungseinstellungen',
    help: 'Aufbewahrungsfristenüberschreitungsbenachrichtigung',
    error: 'Rechtsschutzversicherungsgesellschaften',
  },
};
