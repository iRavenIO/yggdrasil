import type { Meta, StoryObj } from '@storybook/react-vite';
import { ErrorState } from './ErrorState';

const meta: Meta<typeof ErrorState> = {
  title: 'Feedback/ErrorState',
  component: ErrorState,
  args: {
    error: { code: 'unavailable', message: 'Saga is not reachable.', requestId: 'req_01J9Z4' },
    onRetry: () => {},
  },
};
export default meta;
type Story = StoryObj<typeof ErrorState>;

export const Default: Story = {};
export const Retrying: Story = { args: { retrying: true } };
export const WithoutRequestId: Story = {
  args: { error: { code: 'internal', message: 'The server did not answer.' } },
};
export const German: Story = {
  args: {
    error: {
      code: 'internal',
      message: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
      requestId: 'req_Benutzerberechtigungsverwaltungseinstellungen',
    },
  },
};
