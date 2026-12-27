import { createContext, useContext } from 'react';

/** Whether a part stands in a card, a panel, a menu or a dialog: a card is never drawn in another. */
export const InCard = createContext(false);

const frame = 'rounded-card border border-border bg-card [--ground:var(--color-card)]';

/** The look of a card, or nothing where the part stands in one. */
export const useFrame = () => (useContext(InCard) ? '' : frame);
