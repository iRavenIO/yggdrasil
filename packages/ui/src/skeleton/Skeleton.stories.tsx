import type { Meta, StoryObj } from '@storybook/react-vite';
import { Skeleton } from './Skeleton';

const meta: Meta<typeof Skeleton> = {
  title: 'Feedback/Skeleton',
  component: Skeleton,
  args: {},
};
export default meta;
type Story = StoryObj<typeof Skeleton>;

const long = 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung';

export const Lines: Story = {};
export const Table: Story = { args: { shape: 'table' } };
export const Cards: Story = { args: { shape: 'cards' } };
export const Chart: Story = { args: { shape: 'chart' } };
export const German: Story = { args: { label: long } };
