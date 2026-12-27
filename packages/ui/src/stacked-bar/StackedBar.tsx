import { Bars, type BarsProps } from '../chart/Bars';

export type StackedBarProps = BarsProps;

export function StackedBar(props: StackedBarProps) {
  return <Bars {...props} stacked />;
}
