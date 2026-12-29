import { useEffect, useState } from 'react';
import type { RegistryConfig } from '../core/npmrc.js';
import { fetchDetails } from '../core/registry.js';
import type { PackageDetails } from '../core/types.js';

const DEBOUNCE_MS = 150;

export interface DetailsState {
  details?: PackageDetails;
  error?: string;
}

/** Details of the package under the cursor; undefined while loading. */
export function useDetails(registry: RegistryConfig, name?: string, installed?: string | null): DetailsState | undefined {
  const [loaded, setLoaded] = useState<Record<string, DetailsState>>({});
  const key = `${name}@${installed}`;
  const isLoaded = loaded[key]?.details !== undefined;

  useEffect(() => {
    if (!name || isLoaded) return;
    const controller = new AbortController();
    const save = (state: DetailsState) => {
      if (!controller.signal.aborted) setLoaded((prev) => ({ ...prev, [key]: state }));
    };
    const timer = setTimeout(() => {
      fetchDetails(registry, name, installed, controller.signal).then(
        (details) => save({ details }),
        (e: Error) => save({ error: e.message }),
      );
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [registry, name, installed, key, isLoaded]);

  return loaded[key];
}
