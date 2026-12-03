// The scoped API captured at activate(), and createElement off the app's React
// (extensions must never bundle their own copy; a second React breaks hooks).

import type { Attributes, ComponentType, ReactElement, ReactNode } from "react";
import type { SafelightAPI } from "./safelight";

let current: SafelightAPI | null = null;

export function initRuntime(api: SafelightAPI): void {
  current = api;
}

export function api(): SafelightAPI {
  if (!current) throw new Error("[tone-equalizer] api() called before activate()");
  return current;
}

/** A component's props with its children optional: they can come as the
 *  trailing arguments instead. */
type ElementProps<P> = Attributes & Omit<P, "children"> & { children?: ReactNode };

export function h<P extends object>(type: string, props?: (Attributes & P) | null, ...children: ReactNode[]): ReactElement;
export function h<P extends object>(type: ComponentType<P>, props?: ElementProps<P> | null, ...children: ReactNode[]): ReactElement;
export function h<P extends object>(
  type: string | ComponentType<P>,
  props?: (Attributes & P) | null,
  ...children: ReactNode[]
): ReactElement {
  return api().react.createElement(type, props, ...children);
}
