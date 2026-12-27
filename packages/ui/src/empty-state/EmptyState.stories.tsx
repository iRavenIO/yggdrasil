import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { EmptyState } from './EmptyState';

const meta: Meta<typeof EmptyState> = {
  title: 'Feedback/EmptyState',
  component: EmptyState,
  args: {
    title: 'No keys yet.',
    text: 'A key lets an application call the models.',
    action: <Button variant="primary">Create a key</Button>,
  },
};
export default meta;
type Story = StoryObj<typeof EmptyState>;

const long = 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung';

export const Default: Story = {};
export const NothingFound: Story = {
  args: {
    title: 'No call fits these filters.',
    text: undefined,
    action: <Button>Clear filters</Button>,
  },
};
export const German: Story = { args: { title: long, text: long, action: <Button>{long}</Button> } };
