import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect } from 'react';
import { Button } from '../button/Button';
import { dismissToast, toast, type ToastMessage } from './toast';
import { Toaster } from './Toaster';

function Demo({ message }: { message?: ToastMessage }) {
  useEffect(() => {
    if (message) toast(message);
    return () => void dismissToast();
  }, [message]);
  return (
    <>
      <Toaster />
      <Button onClick={() => toast({ title: 'Saved', tone: 'success' })}>Save</Button>
    </>
  );
}

const meta: Meta<typeof Demo> = { title: 'Feedback/Toast', component: Demo };
export default meta;
type Story = StoryObj<typeof Demo>;

export const Quiet: Story = {};
export const Success: Story = { args: { message: { title: 'Key created', tone: 'success' } } };
export const Failure: Story = {
  args: { message: { title: 'Not saved', text: 'conflict: the name is taken.', tone: 'danger' } },
};
export const German: Story = {
  args: {
    message: {
      title: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
      text: 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung',
    },
  },
};
