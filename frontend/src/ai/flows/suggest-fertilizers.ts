'use server';

/**
 * @fileOverview Provides fertilizer suggestions for diagnosed plant diseases.
 *
 * - suggestFertilizers - A function that suggests fertilizers.
 * - SuggestFertilizersInput - The input type for the suggestFertilizers function.
 * - SuggestFertilizersOutput - The return type for the suggestFertilizers function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const SuggestFertilizersInputSchema = z.object({
  diagnosis: z.string().describe('The diagnosis of the plant disease.'),
  language: z.string().optional().describe('The language for the fertilizer suggestions. E.g., "English", "Hindi".'),
  context: z.string().optional().describe('Verified readings from the on-farm CNN model and soil sensors (JSON-like text).'),
});
export type SuggestFertilizersInput = z.infer<typeof SuggestFertilizersInputSchema>;

const SuggestFertilizersOutputSchema = z.object({
  notes: z.string().describe('Suggested fertilizers with parameters (e.g., NPK ratio, application method).'),
  nitrogen: z.number().describe('The suggested Nitrogen (N) percentage for the fertilizer.'),
  phosphorus: z.number().describe('The suggested Phosphorus (P) percentage for the fertilizer.'),
  potassium: z.number().describe('The suggested Potassium (K) percentage for the fertilizer.'),
  amount: z.number().describe('The suggested amount of fertilizer to use in grams per square meter.'),
});
export type SuggestFertilizersOutput = z.infer<typeof SuggestFertilizersOutputSchema>;

export async function suggestFertilizers(input: SuggestFertilizersInput): Promise<SuggestFertilizersOutput> {
  return suggestFertilizersFlow(input);
}

const prompt = ai.definePrompt({
  name: 'suggestFertilizersPrompt',
  input: {schema: SuggestFertilizersInputSchema},
  output: {schema: SuggestFertilizersOutputSchema},
  prompt: `{{#if context}}
Verified data from the farm's own on-site models and soil sensors (treat as reliable; use it to make the answer specific):
{{{context}}}
{{/if}}

You are an agricultural expert. Based on the diagnosis: {{{diagnosis}}}, suggest appropriate fertilizers. Include parameters like NPK ratio, application timing, and method.
  Also provide the NPK values as percentages and a suggested amount in grams per square meter.
  Provide the suggestions in the following language: {{{language}}}. If no language is provided, respond in English.
  `,
});

const suggestFertilizersFlow = ai.defineFlow(
  {
    name: 'suggestFertilizersFlow',
    inputSchema: SuggestFertilizersInputSchema,
    outputSchema: SuggestFertilizersOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
