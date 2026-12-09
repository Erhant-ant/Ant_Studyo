import { useEffect, useState } from "react";

/**
 * Adaptive debounce hook for academic analysis pipelines (PERFORMANCE.md §3.4):
 * - Documents shorter than `thresholdChars` update immediately (0 ms lag).
 * - Long manuscripts (e.g. 50,000-word theses) debounce heavy regex/AST passes by `delayMs`
 *   so keystroke latency remains smooth (< 16 ms / 60 FPS).
 */
export function useAdaptiveDebouncedText(
  text: string,
  delayMs = 300,
  thresholdChars = 4_000,
): string {
  const [debounced, setDebounced] = useState(text);

  useEffect(() => {
    if (text.length < thresholdChars || delayMs <= 0) {
      setDebounced(text);
      return;
    }
    const timer = window.setTimeout(() => {
      setDebounced(text);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs, text, thresholdChars]);

  return text.length < thresholdChars ? text : debounced;
}
