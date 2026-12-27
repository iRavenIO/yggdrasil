import type { Meta, StoryObj } from '@storybook/react-vite';
import { UnsavedBar } from './UnsavedBar';

const meta: Meta<typeof UnsavedBar> = {
  title: 'Feedback/UnsavedBar',
  component: UnsavedBar,
  args: { show: true, onDiscard: () => {}, onReview: () => {} },
};
export default meta;
type Story = StoryObj<typeof UnsavedBar>;

export const Shown: Story = {};
export const Hidden: Story = { args: { show: false } };
export const SavedByAnother: Story = {
  args: { children: 'Ines Duarte saved this at 10:42. Nothing of yours is written yet.' },
};
export const Busy: Story = { args: { busy: true } };
export const German: Story = {
  args: {
    labels: {
      title: 'Benutzerberechtigungsverwaltungseinstellungen nicht gespeichert',
      note: 'Aufrufe verwenden weiterhin den bisherigen Zustand der Zugriffsprotokollierung.',
      discard: 'Änderungen an den Berechtigungen verwerfen',
      review: 'Änderungen prüfen und speichern',
    },
  },
};
