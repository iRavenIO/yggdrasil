// Which products of the installation are on. Root hands on the answer of
// /odin/v1/install before the first page is drawn; nothing is asked here.
import { createContext, useContext } from 'react';

import type { Installation } from './hooks/install';

export type Product = Installation['products'][number];
export type IsOn = (product: string) => boolean;

/** The products that are on; nothing while no list is known. */
export const ProductsContext = createContext<readonly string[] | undefined>(undefined);

/** Heimdall and Odin are always on. Without a list, as from an older server, everything is. */
export const isOn = (products: readonly string[] | undefined, product: string) =>
  product === 'heimdall' || product === 'odin' || !products || products.includes(product);

export function useIsOn(): IsOn {
  const products = useContext(ProductsContext);
  return (product) => isOn(products, product);
}

/** Whether the installation could not be asked yet, so that everything counts as on. */
export const InstallUnread = createContext(false);

/** The page of the first call, where there is one: it calls a model, which is Huginn's. */
export const startPage = (isOn: IsOn) => (isOn('huginn') ? '/start' : undefined);

/** The product of a permission or of a scope, by its first word; a word without a dot has none. */
export const productOfName = (name: string) =>
  name.includes('.') ? name.slice(0, name.indexOf('.')) : undefined;
