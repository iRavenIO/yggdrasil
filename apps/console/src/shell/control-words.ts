// The words of the controls of @iraven/odin-ui that hold words of their own.
import type { FilterBarProps } from '@iraven/odin-ui';
import { useTranslation } from 'react-i18next';

type Labels = NonNullable<FilterBarProps<unknown>['labels']>;

export function useControlWords() {
  const { t } = useTranslation();
  const word = (key: string) => t(`common.controls.${key}`);
  const options = {
    search: word('search'),
    empty: word('nothingFound'),
    loading: t('common.loading'),
    chosen: word('chosen'),
  };
  return {
    tags: { remove: word('remove'), duplicate: word('duplicate'), empty: word('noTags') },
    select: {
      placeholder: word('choose'),
      empty: word('nothingToChoose'),
      loading: t('common.loading'),
    },
    multi: {
      ...options,
      placeholder: word('choose'),
      options: word('options'),
      remove: word('remove'),
      none: word('noneChosen'),
      count: (count: number) => t('common.controls.count', { count }),
    },
    combobox: { ...options, placeholder: word('choose'), options: word('options') },
    date: {
      calendar: word('calendar'),
      previousMonth: word('previousMonth'),
      nextMonth: word('nextMonth'),
      clear: word('clearDates'),
      pickStart: word('pickStart'),
      pickEnd: word('pickEnd'),
      endBeforeStart: word('endBeforeStart'),
      start: word('startDay'),
      end: word('endDay'),
      today: word('today'),
      chosen: word('chosenDay'),
      within: word('within'),
      example: (day: string) => t('common.controls.dateExample', { day }),
      noSuchDay: (example: string) => t('common.controls.noSuchDay', { example }),
      tooEarly: (day: string) => t('common.controls.tooEarly', { day }),
      tooLate: (day: string) => t('common.controls.tooLate', { day }),
      noOpenDay: (month: string) => t('common.controls.noOpenDay', { month }),
      bothDays: word('bothDays'),
      tooLong: (count: number) => t('common.controls.tooLong', { count }),
      days: (count: number) => t('common.controls.days', { count }),
    },
  } satisfies Labels;
}
