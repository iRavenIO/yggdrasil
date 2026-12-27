import type { Meta, StoryObj } from '@storybook/react-vite';
import { Banner } from '../banner/Banner';
import { Sidebar } from '../sidebar/Sidebar';
import { TopBar } from '../top-bar/TopBar';
import { AppShell } from './AppShell';

const meta: Meta<typeof AppShell> = {
  title: 'Layout/AppShell',
  component: AppShell,
  args: {
    topBar: <TopBar start={<span>Odin</span>} />,
    sidebar: <Sidebar groups={[{ id: 'a', items: [{ id: 'home', label: 'Home', href: '/' }] }]} />,
    children: <h1>Home</h1>,
  },
};
export default meta;
type Story = StoryObj<typeof AppShell>;

export const Default: Story = {};
export const WithBanner: Story = {
  args: { banners: <Banner tone="warning">An upgrade is in progress.</Banner> },
};
export const German: Story = {
  args: {
    children: <h1 className="wrap-anywhere">Benutzerberechtigungsverwaltungseinstellungen</h1>,
  },
};
