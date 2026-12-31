import { ThreadId } from "@t3tools/contracts/baseSchemas";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { useThreadSelectionStore } from "./threadSelectionStore";

const THREAD_A = ThreadId.make("thread-a");
const THREAD_B = ThreadId.make("thread-b");
const THREAD_C = ThreadId.make("thread-c");
const THREAD_D = ThreadId.make("thread-d");
const THREAD_E = ThreadId.make("thread-e");

const ORDERED = [THREAD_A, THREAD_B, THREAD_C, THREAD_D, THREAD_E] as const;

describe("threadSelectionStore", () => {
  beforeEach(() => {
    useThreadSelectionStore.getState().clearSelection();
  });

  describe("starting from the open thread", () => {
    it("Cmd-click and Shift-click select the same threads", () => {
      const store = useThreadSelectionStore.getState();
      store.toggleThread(THREAD_C, THREAD_B);
      store.toggleThread(THREAD_D, THREAD_B);
      const toggled = [...useThreadSelectionStore.getState().selectedThreadKeys].toSorted();

      store.clearSelection();
      store.rangeSelectTo(THREAD_D, ORDERED, THREAD_B);
      const ranged = [...useThreadSelectionStore.getState().selectedThreadKeys].toSorted();

      expect(toggled).toEqual([THREAD_B, THREAD_C, THREAD_D]);
      expect(ranged).toEqual(toggled);
    });
  });

  describe("rangeSelectTo", () => {
    it("preserves previously selected threads outside the range", () => {
      const store = useThreadSelectionStore.getState();
      store.toggleThread(THREAD_A);
      store.toggleThread(THREAD_B);

      store.rangeSelectTo(THREAD_D, ORDERED);

      const state = useThreadSelectionStore.getState();
      expect(state.selectedThreadKeys.has(THREAD_A)).toBe(true);
      expect(state.selectedThreadKeys.has(THREAD_B)).toBe(true);
      expect(state.selectedThreadKeys.has(THREAD_C)).toBe(true);
      expect(state.selectedThreadKeys.has(THREAD_D)).toBe(true);
      expect(state.selectedThreadKeys.size).toBe(4);
    });

    it("replaces the last range and keeps threads picked with Cmd-click", () => {
      const store = useThreadSelectionStore.getState();
      const rangeTo = (threadKey: ThreadId) => {
        store.rangeSelectTo(threadKey, ORDERED, THREAD_B);
        return [...useThreadSelectionStore.getState().selectedThreadKeys].toSorted();
      };

      expect(rangeTo(THREAD_E)).toEqual([THREAD_B, THREAD_C, THREAD_D, THREAD_E]);
      expect(rangeTo(THREAD_C)).toEqual([THREAD_B, THREAD_C]);
      expect(rangeTo(THREAD_A)).toEqual([THREAD_A, THREAD_B]);

      store.clearSelection();
      store.toggleThread(THREAD_D);
      store.toggleThread(THREAD_B);
      expect(rangeTo(THREAD_E)).toEqual([THREAD_B, THREAD_C, THREAD_D, THREAD_E]);
      expect(rangeTo(THREAD_C)).toEqual([THREAD_B, THREAD_C, THREAD_D]);
    });

    it("does not reselect a thread that Cmd-click deselected", () => {
      const store = useThreadSelectionStore.getState();
      store.toggleThread(THREAD_E, THREAD_A);
      store.toggleThread(THREAD_E, THREAD_A);

      store.rangeSelectTo(THREAD_C, ORDERED, THREAD_A);

      expect([...useThreadSelectionStore.getState().selectedThreadKeys].toSorted()).toEqual([
        THREAD_A,
        THREAD_C,
      ]);
    });
  });

  describe("explicit selection mode and bulk delete lifecycle", () => {
    it("enters selection mode cleanly without pulling in the open thread on toggle or range", () => {
      const store = useThreadSelectionStore.getState();
      store.enterSelectionMode();
      expect(useThreadSelectionStore.getState().selectionMode).toBe(true);
      expect(useThreadSelectionStore.getState().isSelecting()).toBe(true);
      expect(useThreadSelectionStore.getState().selectedThreadKeys.size).toBe(0);

      store.toggleThread(THREAD_C, THREAD_B);
      expect([...useThreadSelectionStore.getState().selectedThreadKeys]).toEqual([THREAD_C]);

      store.toggleThread(THREAD_C, THREAD_B);
      store.rangeSelectTo(THREAD_D, ORDERED, THREAD_B);
      expect([...useThreadSelectionStore.getState().selectedThreadKeys]).toEqual([THREAD_D]);

      store.enterSelectionMode(THREAD_A);
      expect([...useThreadSelectionStore.getState().selectedThreadKeys]).toEqual([THREAD_A]);
    });

    it("toggles select-all while keeping selection mode active", () => {
      const store = useThreadSelectionStore.getState();
      store.toggleSelectAll(ORDERED);
      expect(useThreadSelectionStore.getState().selectionMode).toBe(true);
      expect([...useThreadSelectionStore.getState().selectedThreadKeys]).toEqual([...ORDERED]);

      store.toggleSelectAll(ORDERED);
      expect(useThreadSelectionStore.getState().selectionMode).toBe(true);
      expect(useThreadSelectionStore.getState().selectedThreadKeys.size).toBe(0);
    });

    it("prunes threads that leave the visible list", () => {
      const store = useThreadSelectionStore.getState();
      store.enterSelectionMode(THREAD_A);
      store.toggleThread(THREAD_D);
      store.pruneSelection(new Set([THREAD_A, THREAD_B]));

      const state = useThreadSelectionStore.getState();
      expect([...state.selectedThreadKeys]).toEqual([THREAD_A]);
      expect(state.anchorThreadKey).toBeNull();
    });

    it("locks selection while deleting and exits only when all selected threads are deleted", () => {
      const store = useThreadSelectionStore.getState();
      store.enterSelectionMode(THREAD_A);
      store.toggleThread(THREAD_B);
      store.setDeleting(true);

      store.toggleThread(THREAD_C);
      store.toggleSelectAll(ORDERED);
      store.rangeSelectTo(THREAD_E, ORDERED);
      store.enterSelectionMode(THREAD_E);
      expect([...useThreadSelectionStore.getState().selectedThreadKeys].toSorted()).toEqual([
        THREAD_A,
        THREAD_B,
      ]);

      store.finishDelete([THREAD_A, THREAD_B], new Set([THREAD_A]), (key) => key !== THREAD_A);
      expect(useThreadSelectionStore.getState().deleting).toBe(false);
      expect(useThreadSelectionStore.getState().selectionMode).toBe(true);
      expect([...useThreadSelectionStore.getState().selectedThreadKeys]).toEqual([THREAD_B]);

      store.setDeleting(true);
      store.finishDelete([THREAD_B], new Set([THREAD_B]), () => false);
      expect(useThreadSelectionStore.getState().deleting).toBe(false);
      expect(useThreadSelectionStore.getState().selectionMode).toBe(false);
      expect(useThreadSelectionStore.getState().selectedThreadKeys.size).toBe(0);
    });
  });
});
