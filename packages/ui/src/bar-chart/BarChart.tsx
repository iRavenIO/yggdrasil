import { Bars, type BarsProps } from '../chart/Bars';

export type BarChartProps = BarsProps;

export function BarChart(props: BarChartProps) {
  return <Bars {...props} stacked={false} />;
}
