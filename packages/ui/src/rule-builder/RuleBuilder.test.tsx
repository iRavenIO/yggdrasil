// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, test } from 'vitest';

import { RuleBuilder } from './RuleBuilder';
import { fields, operators, readRule } from './rules';
import type { RuleValue } from './rules';

afterEach(cleanup);

let last: RuleValue;
function Held({ start }: { start: RuleValue }) {
  const [value, setValue] = useState(start);
  last = value;
  return (
    <RuleBuilder
      value={value}
      onChange={setValue}
      names={[
        { id: 'nam_1', name: 'chat' },
        { id: 'nam_2', name: 'secret' },
      ]}
      groups={[{ id: 'grp_1', name: 'Staff' }]}
      attributeNames={['team']}
    />
  );
}

const empty: RuleValue = { when: [], then: { use_name: 'chat' } };

// The list of a select is a portal; it opens by the keyboard in jsdom.
const open = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  screen.getByRole('combobox', { name }).focus();
  await user.keyboard('{Enter}');
  return screen.getByRole('listbox');
};
const choose = async (user: ReturnType<typeof userEvent.setup>, name: string, option: string) => {
  const list = await open(user, name);
  await user.click(within(list).getByRole('option', { name: option }));
};

describe('RuleBuilder', () => {
  test('a condition is added, typed and removed', async () => {
    const user = userEvent.setup();
    render(<Held start={empty} />);
    await user.click(screen.getByRole('button', { name: 'Add condition' }));
    expect(last.when).toEqual([{ field: 'name', op: 'eq', value: '' }]);
    await choose(user, 'Field of condition 1', 'Estimated input tokens');
    await choose(user, 'Operator of condition 1', 'is greater than');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Value of condition 1' }), {
      target: { value: '4000' },
    });
    expect(last).toEqual({
      when: [{ field: 'input_tokens', op: 'gt', value: 4000 }],
      then: { use_name: 'chat' },
    });
    await user.click(screen.getByRole('button', { name: 'Remove condition 1' }));
    expect(last.when).toEqual([]);
  });

  test('a tag takes a name, and a list takes several values', async () => {
    const user = userEvent.setup();
    render(<Held start={empty} />);
    await user.click(screen.getByRole('button', { name: 'Add condition' }));
    await choose(user, 'Field of condition 1', 'A tag of the call');
    await user.type(screen.getByRole('textbox', { name: 'Tag name of condition 1' }), 'app');
    await choose(user, 'Operator of condition 1', 'is one of');
    await user.type(
      screen.getByRole('textbox', { name: 'Value of condition 1' }),
      'web{Enter}mail{Enter}',
    );
    expect(last.when).toEqual([{ field: 'tag.app', op: 'in', value: ['web', 'mail'] }]);
    expect(readRule(last.when, last.then)).toEqual(last);
  });

  test.each(fields.map((f) => [f]))('%s offers only its operators', async (field) => {
    const user = userEvent.setup();
    const full = field.endsWith('.') ? `${field}x` : field;
    render(<Held start={{ when: [{ field: full, op: 'exists', value: true }], then: {} }} />);
    const list = await open(user, 'Operator of condition 1');
    expect(within(list).getAllByRole('option')).toHaveLength(operators(full).length);
  });

  test('refusing and leading to a name exclude each other; a note goes with a name', async () => {
    const user = userEvent.setup();
    render(<Held start={empty} />);
    expect(screen.getByText(/may not ask for it themselves/)).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: 'Refuse the call' }));
    await user.type(screen.getByRole('textbox', { name: 'Reason code' }), 'no_tools');
    expect(last.then).toEqual({ refuse: 'no_tools' });
    await user.click(screen.getByRole('radio', { name: 'Serve it another way' }));
    expect(last.then).toEqual({});
    await choose(user, 'Policy to use', 'Cheapest');
    await choose(user, 'Name to use', 'secret');
    expect(last.then).toEqual({ use_name: 'secret', use_policy: 'cheapest' });
  });
});
