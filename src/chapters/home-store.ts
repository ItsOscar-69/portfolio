import { useSyncExternalStore } from 'react';
import type { SectionBox } from '../lib/home-scroll.ts';

export type StageStatus = 'off' | 'loading' | 'live' | 'failed';
export type EffectStatus = 'off' | 'idle' | 'loading' | 'ready' | 'failed';

export interface HomeState {
  sections: SectionBox[];
  scrollY: number;
  vh: number;
  current: number;
  rest: number;
  stage: StageStatus;
  effects: Record<string, EffectStatus>;
  strip: { colour: string | null; effect: string | null };
  wordsUrl: string | null;
  still: string | null;
  menuOpen: boolean;
}

export interface HomeStore {
  get(): HomeState;
  set(patch: Partial<HomeState>): void;
  subscribe(fn: () => void): () => void;
}

function initialState(): HomeState {
  return {
    sections: [],
    scrollY: 0,
    vh: 0,
    current: 0,
    rest: -1,
    stage: 'off',
    effects: {},
    strip: { colour: null, effect: null },
    wordsUrl: null,
    still: null,
    menuOpen: false,
  };
}

export function createHomeStore(initial: Partial<HomeState> = {}): HomeStore {
  let state: HomeState = { ...initialState(), ...initial };
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(patch) {
      const keys = Object.keys(patch) as (keyof HomeState)[];
      if (keys.every((k) => Object.is(state[k], patch[k]))) return;
      state = { ...state, ...patch };
      for (const fn of [...listeners]) fn();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
  };
}

/** The page's one store. */
export const homeStore: HomeStore = createHomeStore();

const serverState = initialState();

/** Re-renders only when the selected value changes (Object.is); the selector must return a stable value. */
export function useHome<T>(select: (s: HomeState) => T): T {
  return useSyncExternalStore(
    homeStore.subscribe,
    () => select(homeStore.get()),
    () => select(serverState),
  );
}

export function setEffect(id: string, status: EffectStatus): void {
  const { effects } = homeStore.get();
  if (effects[id] === status) return;
  homeStore.set({ effects: { ...effects, [id]: status } });
}
