// YAML ingestion layer — parses single and multi-document K8s manifests.
// Uses the `yaml` package (local, no network). Non-K8s docs are skipped gracefully.

import { parseAllDocuments } from 'yaml';
import type { IngestionResult, ParsedResource } from './types';

/**
 * Parse a YAML string (may contain multiple documents separated by `---`)
 * into a normalized list of K8s resources.
 *
 * - Non-K8s docs (missing apiVersion/kind/metadata.name) are skipped silently.
 * - Malformed YAML yields a structured error per doc, never throws to the caller.
 */
export function ingestYaml(input: string): IngestionResult {
  if (!input || input.trim() === '') {
    return { resources: [], errors: [{ docIndex: 1, message: 'Empty input' }] };
  }

  const result: IngestionResult = { resources: [], errors: [] };

  let docs: ReturnType<typeof parseAllDocuments>;
  try {
    docs = parseAllDocuments(input, { prettyErrors: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { resources: [], errors: [{ docIndex: 1, message: `Fatal parse error: ${msg}` }] };
  }

  docs.forEach((doc, i) => {
    const docIndex = i + 1;

    // Collect YAML parse errors
    if (doc.errors && doc.errors.length > 0) {
      result.errors.push({
        docIndex,
        message: doc.errors.map((e) => e.message).join('; '),
      });
      return; // skip this doc
    }

    // Convert to plain JS object
    let obj: unknown;
    try {
      obj = doc.toJS();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      result.errors.push({ docIndex, message: `Failed to convert doc: ${msg}` });
      return;
    }

    // Skip null/undefined docs (empty --- separators)
    if (obj === null || obj === undefined) {
      return;
    }

    // Only process plain objects
    if (typeof obj !== 'object' || Array.isArray(obj)) {
      result.errors.push({ docIndex, message: 'Doc is not a YAML mapping — skipped' });
      return;
    }

    const record = obj as Record<string, unknown>;

    // Must look like a K8s resource: kind + metadata.name
    const kind = record['kind'];
    const metadata = record['metadata'];
    if (
      typeof kind !== 'string' ||
      !kind ||
      typeof metadata !== 'object' ||
      metadata === null ||
      typeof (metadata as Record<string, unknown>)['name'] !== 'string'
    ) {
      // Silently skip — not a K8s resource (could be a ConfigMap value-only doc, etc.)
      return;
    }

    const name = (metadata as Record<string, unknown>)['name'] as string;

    result.resources.push({
      kind,
      name,
      raw: record as Record<string, unknown>,
    } as ParsedResource);
  });

  return result;
}
