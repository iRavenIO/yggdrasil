import type { ReactNode } from 'react';
import { SidePanel } from '../side-panel/SidePanel';

export interface EffectPanelProps {
  /** The heading of the panel. */
  title: string;
  /** What the change does. */
  effect: ReactNode;
  /** The form. */
  children: ReactNode;
  labels?: { close?: string };
}

/** A form with what its change does: beside it, or behind a button on a narrower window. */
export function EffectPanel({ effect, ...rest }: EffectPanelProps) {
  return <SidePanel {...rest} panel={effect} />;
}
