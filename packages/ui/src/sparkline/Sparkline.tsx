import { say } from '../say';
import { scaleLinear } from '@visx/scale';
import { LinePath } from '@visx/shape';
import { ChartFrame, ChartTable, plain, type ChartStateProps } from '../chart/parts';
import { drawable, known, useWidth } from '../chart/plot';
import type { ChartValue } from '../chart/series';

export interface SparklineProps extends ChartStateProps {
  data: ChartValue[];
  labels?: ChartStateProps['labels'] & { value?: string };
}

/** The shape of one series, without axes. The numbers are in its table. */
export function Sparkline(props: SparklineProps) {
  const { title, data, format = plain, labels } = props;
  return (
    <ChartFrame {...props} empty={!data.some(({ value }) => known(value))}>
      <Shape values={data.map(({ value }) => (known(value) ? drawable(value) : null))} />
      <ChartTable
        title={title}
        head={labels?.label ?? say('Label')}
        columns={[labels?.value ?? say('Value')]}
        rows={data.map(({ label, value }) => ({
          label,
          cells: [known(value) ? format(value) : (labels?.none ?? say('No value'))],
        }))}
      />
    </ChartFrame>
  );
}

const tall = 32;

function Shape({ values }: { values: (number | null)[] }) {
  const [width, ref] = useWidth(120);
  // Zero is always on the scale, so that a small change does not look like a large one.
  const lowest = Math.min(0, ...values.filter(known));
  const highest = Math.max(0, ...values.filter(known));
  const y = scaleLinear<number>({
    domain: lowest === highest ? [0, 1] : [lowest, highest],
    range: [tall - 4, 4],
  });
  const x = (at: number) =>
    values.length === 1 ? width / 2 : 4 + (at / (values.length - 1)) * (width - 8);
  return (
    <div ref={ref} aria-hidden dir="ltr" className="relative h-6 min-w-0">
      <svg
        data-chart
        width={width}
        height={tall}
        className="absolute top-0 left-0 max-w-full overflow-hidden"
      >
        <LinePath
          data-line
          data={values}
          defined={known}
          x={(_, at) => x(at)}
          y={(value) => y(value ?? 0)}
          fill="none"
          strokeWidth={2}
          className="stroke-data-1"
        />
        {values.map(
          (value, at) =>
            known(value) &&
            !known(values[at - 1]) &&
            !known(values[at + 1]) && (
              <circle key={at} data-dot cx={x(at)} cy={y(value)} r={3} className="fill-data-1" />
            ),
        )}
      </svg>
    </div>
  );
}
