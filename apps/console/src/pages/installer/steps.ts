import { useIsOn } from '../../api/products';

export const order = [
  'base_address',
  'key_service',
  'object_store',
  'trace_store',
  'capture',
  'mail',
  'brand',
  'first_provider',
  'done',
] as const;

export type StepId = (typeof order)[number];

export const isStep = (value: unknown): value is StepId => order.some((id) => id === value);

// The steps that only one product has.
const stepProducts: Partial<Record<StepId, string>> = {
  capture: 'saga',
  first_provider: 'huginn',
};

/** The steps of this installation, in their order. */
export function useOrder(): readonly StepId[] {
  const isOn = useIsOn();
  return order.filter((id) => isOn(stepProducts[id] ?? 'odin'));
}
