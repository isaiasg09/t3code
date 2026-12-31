import { create } from "zustand";

export interface ThreadSelectionState {
  selectionMode: boolean;
  deleting: boolean;
  selectedThreadKeys: ReadonlySet<string>;
  anchorThreadKey: string | null;
  /** What the last range from this anchor added, so the next one can replace it. */
  rangeThreadKeys: ReadonlySet<string>;
}

interface ThreadSelectionStore extends ThreadSelectionState {
  enterSelectionMode: (initialThreadKey?: string) => void;
  /** The open thread looks selected, so a new selection starts from it. */
  toggleThread: (threadKey: string, openThreadKey?: string | null) => void;
  /** Requires ordered scoped thread keys from the same project. */
  rangeSelectTo: (
    threadKey: string,
    orderedThreadKeys: readonly string[],
    openThreadKey?: string | null,
  ) => void;
  toggleSelectAll: (visibleThreadKeys: readonly string[]) => void;
  pruneSelection: (availableThreadKeys: ReadonlySet<string>) => void;
  setDeleting: (deleting: boolean) => void;
  finishDelete: (
    selectedSnapshot: readonly string[],
    deletedThreadKeys: ReadonlySet<string>,
    hasThread: (key: string) => boolean,
  ) => void;
  clearSelection: () => void;
  removeFromSelection: (threadKeys: readonly string[]) => void;
  hasSelection: () => boolean;
  isSelecting: () => boolean;
}

const EMPTY_SET = new Set<string>();

function getThreadKeysToDeselectAfterDelete(
  selectedThreadKeys: readonly string[],
  deletedThreadKeys: ReadonlySet<string>,
  hasThread: (threadKey: string) => boolean,
): string[] {
  return selectedThreadKeys.filter((key) => deletedThreadKeys.has(key) || !hasThread(key));
}

export const useThreadSelectionStore = create<ThreadSelectionStore>((set, get) => ({
  selectionMode: false,
  deleting: false,
  selectedThreadKeys: EMPTY_SET,
  anchorThreadKey: null,
  rangeThreadKeys: EMPTY_SET,

  enterSelectionMode: (initialThreadKey) => {
    set((state) => {
      if (state.deleting) return state;
      return {
        selectionMode: true,
        selectedThreadKeys:
          initialThreadKey !== undefined ? new Set([initialThreadKey]) : EMPTY_SET,
        anchorThreadKey: initialThreadKey ?? null,
        rangeThreadKeys: EMPTY_SET,
      };
    });
  },

  toggleThread: (threadKey, openThreadKey = null) => {
    set((state) => {
      if (state.deleting) return state;
      const next = new Set(state.selectedThreadKeys);
      if (
        !state.selectionMode &&
        next.size === 0 &&
        openThreadKey !== null &&
        openThreadKey !== threadKey
      ) {
        next.add(openThreadKey);
        next.add(threadKey);
      } else if (next.has(threadKey)) {
        next.delete(threadKey);
      } else {
        next.add(threadKey);
      }
      const keptAnchor = state.anchorThreadKey === threadKey ? null : state.anchorThreadKey;
      const anchorThreadKey = next.has(threadKey) ? threadKey : keptAnchor;
      return {
        selectedThreadKeys: next,
        anchorThreadKey,
        rangeThreadKeys:
          anchorThreadKey === state.anchorThreadKey ? state.rangeThreadKeys : EMPTY_SET,
      };
    });
  },

  rangeSelectTo: (threadKey, orderedThreadKeys, openThreadKey = null) => {
    set((state) => {
      if (state.deleting) return state;
      const anchor =
        state.selectedThreadKeys.size === 0
          ? state.selectionMode
            ? state.anchorThreadKey
            : openThreadKey
          : state.anchorThreadKey;
      const next = new Set(state.selectedThreadKeys);
      for (const key of state.rangeThreadKeys) next.delete(key);

      const anchorIndex = anchor === null ? -1 : orderedThreadKeys.indexOf(anchor);
      const targetIndex = orderedThreadKeys.indexOf(threadKey);
      if (anchorIndex === -1 || targetIndex === -1) {
        next.add(threadKey);
        return {
          selectedThreadKeys: next,
          anchorThreadKey: threadKey,
          rangeThreadKeys: EMPTY_SET,
        };
      }

      const start = Math.min(anchorIndex, targetIndex);
      const end = Math.max(anchorIndex, targetIndex);
      const added = orderedThreadKeys.slice(start, end + 1).filter((key) => !next.has(key));
      return {
        selectedThreadKeys: new Set([...next, ...added]),
        anchorThreadKey: anchor,
        rangeThreadKeys: new Set(added),
      };
    });
  },

  toggleSelectAll: (visibleThreadKeys) => {
    set((state) => {
      if (state.deleting) return state;
      const allSelected =
        visibleThreadKeys.length > 0 &&
        visibleThreadKeys.every((key) => state.selectedThreadKeys.has(key));
      if (allSelected) {
        return {
          selectionMode: true,
          selectedThreadKeys: EMPTY_SET,
          anchorThreadKey: null,
          rangeThreadKeys: EMPTY_SET,
        };
      }
      return {
        selectionMode: true,
        selectedThreadKeys: new Set(visibleThreadKeys),
        anchorThreadKey: visibleThreadKeys.at(-1) ?? null,
        rangeThreadKeys: EMPTY_SET,
      };
    });
  },

  pruneSelection: (availableThreadKeys) => {
    set((state) => {
      if (state.selectedThreadKeys.size === 0 && state.anchorThreadKey === null) return state;
      let changed = false;
      const next = new Set<string>();
      for (const key of state.selectedThreadKeys) {
        if (availableThreadKeys.has(key)) next.add(key);
        else changed = true;
      }
      const anchorRemoved =
        state.anchorThreadKey !== null && !availableThreadKeys.has(state.anchorThreadKey);
      if (!changed && !anchorRemoved) return state;
      return {
        selectedThreadKeys: changed ? next : state.selectedThreadKeys,
        anchorThreadKey: anchorRemoved ? null : state.anchorThreadKey,
        rangeThreadKeys: anchorRemoved ? EMPTY_SET : state.rangeThreadKeys,
      };
    });
  },

  setDeleting: (deleting) => {
    set((state) => (state.deleting === deleting ? state : { deleting }));
  },

  finishDelete: (selectedSnapshot, deletedThreadKeys, hasThread) => {
    set((state) => {
      const toRemove = new Set(
        getThreadKeysToDeselectAfterDelete(selectedSnapshot, deletedThreadKeys, hasThread),
      );
      const remaining = new Set<string>();
      for (const key of state.selectedThreadKeys) {
        if (!toRemove.has(key)) remaining.add(key);
      }
      const exitMode = deletedThreadKeys.size > 0 && remaining.size === 0;
      const newAnchor =
        exitMode || (state.anchorThreadKey !== null && toRemove.has(state.anchorThreadKey))
          ? null
          : state.anchorThreadKey;
      return {
        selectionMode: exitMode ? false : state.selectionMode,
        deleting: false,
        selectedThreadKeys: remaining.size === 0 ? EMPTY_SET : remaining,
        anchorThreadKey: newAnchor,
        rangeThreadKeys: newAnchor === null ? EMPTY_SET : state.rangeThreadKeys,
      };
    });
  },

  clearSelection: () => {
    const state = get();
    if (
      !state.selectionMode &&
      !state.deleting &&
      state.selectedThreadKeys.size === 0 &&
      state.anchorThreadKey === null
    ) {
      return;
    }
    set({
      selectionMode: false,
      deleting: false,
      selectedThreadKeys: EMPTY_SET,
      anchorThreadKey: null,
      rangeThreadKeys: EMPTY_SET,
    });
  },

  removeFromSelection: (threadKeys) => {
    set((state) => {
      const toRemove = new Set(threadKeys);
      let changed = false;
      const next = new Set<string>();
      for (const key of state.selectedThreadKeys) {
        if (toRemove.has(key)) {
          changed = true;
        } else {
          next.add(key);
        }
      }
      if (!changed) return state;
      const newAnchor =
        state.anchorThreadKey !== null && toRemove.has(state.anchorThreadKey)
          ? null
          : state.anchorThreadKey;
      return {
        selectedThreadKeys: next,
        anchorThreadKey: newAnchor,
        rangeThreadKeys: newAnchor === null ? EMPTY_SET : state.rangeThreadKeys,
      };
    });
  },

  hasSelection: () => get().selectedThreadKeys.size > 0,

  isSelecting: () => get().selectionMode || get().selectedThreadKeys.size > 0,
}));
