import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button';
import { State } from '../state/State';
import { Notice, NoticeList } from './Notice';

const meta: Meta<typeof Notice> = {
  title: 'Feedback/Notice',
  component: Notice,
  args: {
    state: <State tone="danger">Refused</State>,
    title: 'Support has reached its ceiling for today',
    text: '41 calls refused since 08:52. Used $40.00 of $40.00.',
    action: <Button variant="primary">Raise the ceiling</Button>,
  },
};
export default meta;
type Story = StoryObj<typeof Notice>;

const long = 'Benutzerberechtigungsverwaltungseinstellungen und Zugriffsprotokollierung';

export const Default: Story = {
  render: (args) => (
    <NoticeList label="Needs attention">
      <Notice {...args} />
      <Notice
        state={<State tone="warning">Second model</State>}
        title="The first model behind support-reply fails"
        text="3 of 10 tries since 08:47 ended in an error. No call was lost."
        action={<Button>Look at the calls</Button>}
      />
    </NoticeList>
  ),
};
export const German: Story = {
  args: {
    state: <State tone="info">{long}</State>,
    title: long,
    text: long,
    action: <Button>{long}</Button>,
  },
  render: (args) => (
    <NoticeList>
      <Notice {...args} />
    </NoticeList>
  ),
};
