'use server';

import { diagnosePlantHealth } from '@/ai/flows/diagnose-plant-health';
import { getSprinklerInstructions, SprinklerInstructionsOutput } from '@/ai/flows/get-sprinkler-instructions';
import { suggestFertilizers, SuggestFertilizersOutput } from '@/ai/flows/suggest-fertilizers';
import { suggestRemedies } from '@/ai/flows/suggest-remedies';
import { classifyLeaf, latestSensors, type MlDiagnosis, type SensorReading } from '@/lib/ml-backend';
import { localAdvice } from '@/lib/local-advice';
import { z } from 'zod';

const diagnosisSchema = z.object({
  photoDataUri: z.string().startsWith('data:image/', { message: 'Invalid image format.' }),
  language: z.string(),
});

export type SensorSnapshot = {
  nitrogen: number | null;
  phosphorus: number | null;
  potassium: number | null;
  moisture: number | null;
  fertilizerAction: string | null;
  fertilizerAdvice: string | null;
  ageSec: number;
};

export type DiagnosisResult = {
  diagnosis: string;
  potentialCauses: string;
  remedies: string;
  fertilizers: SuggestFertilizersOutput;
  sprinklerInstructions: SprinklerInstructionsOutput;
  /** Result of the on-farm CNN (null when the ML backend is not running). */
  ml: MlDiagnosis | null;
  /** Latest soil-sensor snapshot used to tailor the advice (null when no recent reading). */
  sensors: SensorSnapshot | null;
  /** 'local' = CNN + soil model only (confident); 'genkit' = Gemini was used. */
  source: 'local' | 'genkit';
  /** Non-fatal problems, e.g. Gemini unavailable and a fallback was used. */
  warnings: string[];
};

export type FormState = {
  status: 'idle' | 'success' | 'error';
  message: string;
  data?: DiagnosisResult | null;
};

const SENSOR_MAX_AGE_SEC = 15 * 60;
/** CNN confidence (%) at or above which Gemini/Genkit is NOT used. Override with CNN_CONFIDENCE_THRESHOLD. */
const CNN_CONFIDENCE_THRESHOLD = Number(process.env.CNN_CONFIDENCE_THRESHOLD ?? 65);

function summariseSensors(r: SensorReading | undefined): SensorSnapshot | null {
  if (!r || r.age_sec > SENSOR_MAX_AGE_SEC) return null;
  return {
    nitrogen: r.nitrogen,
    phosphorus: r.phosphorus,
    potassium: r.potassium,
    moisture: r.moisture,
    fertilizerAction: r.recommendation?.action ?? null,
    fertilizerAdvice: r.recommendation?.advice ?? null,
    ageSec: Math.round(r.age_sec),
  };
}

function buildContext(ml: MlDiagnosis | null, s: SensorSnapshot | null): string | undefined {
  const lines: string[] = [];
  if (ml) {
    lines.push(
      `Leaf classifier result: ${ml.label} (${ml.confidence.toFixed(1)}% confidence${ml.low_confidence ? ', LOW confidence' : ''}).`
    );
    lines.push(`Runner-up classes: ${ml.top3.slice(1).map((t) => `${t.label} ${t.confidence.toFixed(1)}%`).join('; ')}.`);
  }
  if (s) {
    lines.push(
      `Live soil sensors (${s.ageSec}s old): Nitrogen ${s.nitrogen ?? 'n/a'} mg/kg, Phosphorus ${s.phosphorus ?? 'n/a'} mg/kg, ` +
        `Potassium ${s.potassium ?? 'n/a'} mg/kg, soil moisture ${s.moisture ?? 'n/a'}%.`
    );
    if (s.fertilizerAction) {
      lines.push(`Soil-nutrient ML model recommends: ${s.fertilizerAction.replace(/_/g, ' ')} — ${s.fertilizerAdvice}`);
    }
  }
  return lines.length ? lines.join('\n') : undefined;
}

/** Run one AI call; on failure record a warning and return the fallback. */
async function attempt<T>(label: string, warnings: string[], fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    let out: T;
    try {
      out = await fn();
    } catch (first) {
      // Gemini often answers 503 "high demand" for a moment: one short retry
      if (!/50[0-9]|overloaded|high demand/i.test(String(first))) throw first;
      await new Promise((r) => setTimeout(r, 1500));
      out = await fn();
    }
    if (out == null) throw new Error('empty response');
    return out;
  } catch (e) {
    console.error(`[AI] ${label} failed:`, e);
    warnings.push(`${label}: ${e instanceof Error ? e.message : 'failed'}`);
    return fallback;
  }
}

export async function runDiagnosis(prevState: FormState, formData: FormData): Promise<FormState> {
  const photoDataUri = formData.get('photoDataUri') as string;
  const language = formData.get('language') as string;

  const validatedFields = diagnosisSchema.safeParse({ photoDataUri, language });
  if (!validatedFields.success) {
    return {
      status: 'error',
      message: validatedFields.error.issues.map((issue) => issue.message).join(', '),
    };
  }

  const langName = ({ hi: 'Hindi', mr: 'Marathi' } as Record<string, string>)[validatedFields.data.language] ?? 'English';
  const warnings: string[] = [];

  try {
    // 1) On-farm models: leaf CNN + latest ESP32 soil reading (both optional)
    const [ml, sensorRes] = await Promise.all([classifyLeaf(validatedFields.data.photoDataUri), latestSensors()]);
    const sensors = summariseSensors(sensorRes?.reading);
    if (!ml) warnings.push('Local disease model unavailable (is ml-backend running?) - using Gemini only.');
    const context = buildContext(ml, sensors);

    // Confident CNN result -> answer from the local models only, no Genkit/Gemini call
    if (ml && ml.confidence >= CNN_CONFIDENCE_THRESHOLD) {
      const adv = localAdvice(ml.crop, ml.condition);
      const has = (n: string) => !!sensors?.fertilizerAction?.includes(n);
      const dry = sensors?.moisture != null && sensors.moisture < 30;
      return {
        status: 'success',
        message: 'Diagnosis complete.',
        data: {
          diagnosis: `${ml.label} (${ml.confidence.toFixed(1)}% confidence)`,
          potentialCauses: adv.cause,
          remedies: adv.remedy,
          fertilizers: {
            notes: sensors?.fertilizerAdvice ?? 'Connect the ESP32 soil sensor to get a soil-based fertilizer recommendation.',
            nitrogen: has('Nitrogen') || has('Balanced') ? 20 : 0,
            phosphorus: has('Phosphorus') || has('Balanced') ? 20 : 0,
            potassium: has('Potassium') || has('Balanced') ? 20 : 0,
            amount: 40,
          },
          sprinklerInstructions: {
            wateringFrequency: dry ? 'Water now, then daily' : 'When topsoil is dry',
            wateringDuration: dry ? 20 : 10,
            timeOfDay: 'Early Morning',
            notes:
              sensors?.moisture != null
                ? `Live soil moisture is ${sensors.moisture}%. Water at the base of the plant, not on the leaves.`
                : 'No live moisture reading. Water at the base of the plant, not on the leaves.',
          },
          ml,
          sensors,
          source: 'local',
          warnings: [],
        },
      };
    }

    // 2) Gemini diagnosis, grounded by the CNN result
    const diagnosisResult = await attempt(
      'Gemini diagnosis',
      warnings,
      () => diagnosePlantHealth({ photoDataUri: validatedFields.data.photoDataUri, language: langName, context }),
      null
    );

    let diagnosis: string;
    let potentialCauses: string;
    if (diagnosisResult?.diagnosis) {
      diagnosis = diagnosisResult.diagnosis;
      potentialCauses = diagnosisResult.potentialCauses;
    } else if (ml) {
      // Gemini down but the local model answered: still give the farmer something useful
      diagnosis = `${ml.label} (${ml.confidence.toFixed(1)}% confidence)`;
      potentialCauses = '';
    } else {
      throw new Error(warnings.filter((w) => w.startsWith('Gemini')).join(' ') || 'No model could analyse the image.');
    }

    // 3) Remedies / fertilizer / sprinkler plans (parallel)
    const [remedyResult, fertilizerResult, sprinklerResult] = await Promise.all([
      attempt(
        'Gemini remedies',
        warnings,
        () => suggestRemedies({ diagnosis, language: langName, context }),
        { remedies: '' }
      ),
      attempt(
        'Gemini fertilizer plan',
        warnings,
        () => suggestFertilizers({ diagnosis, language: langName, context }),
        {
          notes: sensors?.fertilizerAdvice ?? '',
          nitrogen: sensors?.fertilizerAction?.includes('Nitrogen') ? 20 : 0,
          phosphorus: sensors?.fertilizerAction?.includes('Phosphorus') ? 20 : 0,
          potassium: sensors?.fertilizerAction?.includes('Potassium') ? 20 : 0,
          amount: 40,
        } as SuggestFertilizersOutput
      ),
      attempt(
        'Gemini sprinkler plan',
        warnings,
        () => getSprinklerInstructions({ diagnosis, language: langName, context }),
        {
          wateringFrequency: 'Check soil moisture',
          wateringDuration: 15,
          timeOfDay: 'Early Morning',
          notes: '',
        } as SprinklerInstructionsOutput
      ),
    ]);

    return {
      status: 'success',
      message: 'Diagnosis complete.',
      data: {
        diagnosis,
        potentialCauses,
        remedies: remedyResult.remedies,
        fertilizers: fertilizerResult,
        sprinklerInstructions: sprinklerResult,
        ml,
        sensors,
        source: 'genkit',
        warnings,
      },
    };
  } catch (error) {
    console.error('Error during AI diagnosis:', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
    return {
      status: 'error',
      message: `An unexpected error occurred: ${errorMessage}`,
    };
  }
}
