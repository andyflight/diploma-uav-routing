import { useState, useCallback, useRef } from 'react';
import type { MissionDTO } from '../types';
import { MAX_HISTORY_SIZE } from '../constants';

/**
 * Hook for undo/redo functionality. Stores up to MAX_HISTORY_SIZE states.
 * History is lost on page leave/refresh.
 *
 * Uses refs for history/index to avoid stale closure issues.
 * A simple counter state is bumped to trigger re-renders.
 */
export function useUndoRedo() {
  const historyRef = useRef<MissionDTO[]>([]);
  const indexRef = useRef(-1);
  // Bump this to force re-render when canUndo/canRedo change
  const [, setTick] = useState(0);
  const bump = () => setTick(t => t + 1);

  const canUndo = indexRef.current > 0;
  const canRedo = indexRef.current < historyRef.current.length - 1;

  const pushState = useCallback((state: MissionDTO) => {
    // Remove all states after current index (discard redo stack)
    const newHistory = historyRef.current.slice(0, indexRef.current + 1);
    newHistory.push(state);
    // Keep only MAX_HISTORY_SIZE entries
    if (newHistory.length > MAX_HISTORY_SIZE) {
      newHistory.shift();
      indexRef.current = newHistory.length - 1;
    } else {
      indexRef.current = indexRef.current + 1;
    }
    historyRef.current = newHistory;
    bump();
  }, []);

  const undo = useCallback((): MissionDTO | null => {
    if (indexRef.current <= 0) return null;
    indexRef.current = indexRef.current - 1;
    bump();
    return historyRef.current[indexRef.current];
  }, []);

  const redo = useCallback((): MissionDTO | null => {
    if (indexRef.current >= historyRef.current.length - 1) return null;
    indexRef.current = indexRef.current + 1;
    bump();
    return historyRef.current[indexRef.current];
  }, []);

  const reset = useCallback(() => {
    historyRef.current = [];
    indexRef.current = -1;
    bump();
  }, []);

  return { canUndo, canRedo, pushState, undo, redo, reset };
}


