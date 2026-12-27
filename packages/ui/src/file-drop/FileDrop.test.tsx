// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Field } from '../field/Field';
import { FileDrop } from './FileDrop';

const file = (name: string, size = 10, type = '') => {
  const made = new File(['x'], name, { type });
  Object.defineProperty(made, 'size', { value: size });
  return made;
};
const picker = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;

it('opens the file chooser by the keyboard and takes what is chosen', async () => {
  const files = vi.fn();
  const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
  render(<FileDrop onFiles={files} accept={['.csv']} />);
  const user = userEvent.setup();
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Choose files' }));
  await user.keyboard('{Enter}');
  await user.keyboard(' ');
  expect(click).toHaveBeenCalledTimes(2);
  click.mockRestore();
  const good = file('a.CSV');
  fireEvent.change(picker(), { target: { files: [good] } });
  expect(files).toHaveBeenCalledWith([good]);
});

it('says in words why a dropped file is refused', () => {
  const files = vi.fn();
  render(<FileDrop onFiles={files} accept={['.csv']} maxBytes={10_000_000} multiple locale="en" />);
  const zone = screen.getByText('Drop files here, or').parentElement!;
  const good = file('b.csv');
  fireEvent.drop(zone, {
    dataTransfer: { files: [file('a.exe'), good, file('big.csv', 12_000_000)] },
  });
  expect(files).toHaveBeenCalledWith([good]);
  expect(screen.getByRole('alert').textContent).toBe(
    'a.exe: this type is not accepted' + 'big.csv is too large: 12 MB. The limit is 10 MB',
  );
});

it('is named by the label of its field and by its own words', () => {
  render(
    <Field label="Dataset">
      <FileDrop onFiles={() => {}} />
    </Field>,
  );
  expect(screen.getByRole('button', { name: 'Dataset Choose files' })).toBeTruthy();
});

it('takes one file unless more are allowed, and none when disabled', () => {
  const files = vi.fn();
  const { rerender } = render(<FileDrop onFiles={files} />);
  const zone = () => screen.getByText('Drop files here, or').parentElement!;
  fireEvent.drop(zone(), { dataTransfer: { files: [file('a'), file('b')] } });
  expect(screen.getByRole('alert').textContent).toBe('Only one file can be taken');
  rerender(<FileDrop onFiles={files} disabled />);
  fireEvent.drop(zone(), { dataTransfer: { files: [file('a')] } });
  expect(files).not.toHaveBeenCalled();
});
