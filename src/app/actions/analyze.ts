'use server';

// Server action: run the analysis engine. No network, no LLM.
import { analyze } from '../../lib/analysis';
import type { AnalysisResult } from '../../lib/analysis';

export async function analyzeYaml(yaml: string): Promise<AnalysisResult> {
  return analyze({ yaml });
}
