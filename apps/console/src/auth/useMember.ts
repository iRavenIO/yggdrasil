import { createContext, useContext } from 'react';

import { productOfName, useIsOn } from '../api/products';
import { can } from '../permissions';
import type { Identity } from './oidc';

export const AuthContext = createContext<{
  member: Identity;
  signOut: () => void;
  signInAgain: (path: string) => void;
} | null>(null);

function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('This component needs a signed-in member.');
  return value;
}

export function useMember() {
  const { member } = useAuth();
  const isOn = useIsOn();
  return {
    ...member,
    isOn,
    /** The role, or a right of a manager, holds the permission, and its product is on. */
    can: (permission: string) =>
      isOn(productOfName(permission) ?? 'odin') && can(member.role, permission, member.rights),
  };
}

export function useSignOut() {
  return useAuth().signOut;
}

export function useSignInAgain() {
  return useAuth().signInAgain;
}
