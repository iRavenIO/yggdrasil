import type { Meta, StoryObj } from '@storybook/react-vite';
import { MediaView } from './MediaView';

const sha = 'a'.repeat(64);
const meta: Meta<typeof MediaView> = {
  title: 'Special/MediaView',
  component: MediaView,
  args: {
    reference: `odin-media://${sha}/audio/mpeg`,
    ticket: () => Promise.resolve({ url: '/nothing' }),
  },
};
export default meta;
type Story = StoryObj<typeof MediaView>;

export const Default: Story = {};
export const Missing: Story = { args: { reference: 'odin-media://broken' } };
export const German: Story = {
  args: {
    labels: {
      play: 'Wiedergabe der Sprachaufzeichnung starten',
      audio: 'Tonaufzeichnung der Unterhaltung',
    },
  },
};
