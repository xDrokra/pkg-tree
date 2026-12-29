import { useEffect, useState } from 'react';
import type { RegistryConfig } from '../core/npmrc.js';
import { searchRegistry } from '../core/registry.js';
import type { SearchResult } from '../core/types.js';

const DEBOUNCE_MS = 300;
const MIN_LENGTH = 2;

export function useSearch(registry: RegistryConfig, query: string) {
  const text = query.trim();
  const isSearchable = text.length >= MIN_LENGTH;
  const [answer, setAnswer] = useState<{ text: string; results: SearchResult[]; error?: string }>({ text: '', results: [] });

  useEffect(() => {
    if (!isSearchable) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const results = await searchRegistry(registry, text, controller.signal);
        setAnswer({ text, results });
      } catch (e) {
        if (!controller.signal.aborted) setAnswer({ text, results: [], error: (e as Error).message });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [registry, text, isSearchable]);

  if (!isSearchable) return { results: [], isSearching: false };
  return { results: answer.results, error: answer.error, isSearching: answer.text !== text };
}
