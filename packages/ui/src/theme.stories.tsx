import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeSample } from './theme.sample';

const meta: Meta<typeof ThemeSample> = { title: 'Tokens/Themes', component: ThemeSample };

export default meta;

export const BothThemes: StoryObj<typeof ThemeSample> = {
  render: () => (
    <>
      <ThemeSample theme="light" />
      <ThemeSample theme="dark" />
    </>
  ),
};
