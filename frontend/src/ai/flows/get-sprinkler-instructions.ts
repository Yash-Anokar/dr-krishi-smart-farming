'use server';

/**
 * @fileOverview Provides smart sprinkler instructions based on a plant's diagnosis.
 *
 * - getSprinklerInstructions - A function that returns smart sprinkler instructions.
 * - SprinklerInstructionsInput - The input type for the getSprinklerInstructions function.
 * - SprinklerInstructionsOutput - The return type for the getSprinklerInstructions function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const SprinklerInstructionsInputSchema = z.object({
  diagnosis: z.string().describe('The diagnosis of the plant disease.'),
  language: z.string().optional().describe('The language for the instructions. E.g., "English", "Hindi".'),
  context: z.string().optional().describe('Verified readings from the on-farm CNN model and soil sensors (JSON-like text).'),
});
export type SprinklerInstructionsInput = z.infer<typeof SprinklerInstructionsInputSchema>;

const SprinklerInstructionsOutputSchema = z.object({
  wateringFrequency: z.string().describe('How often to water the plants (e.g., "Daily", "Twice a week").'),
  wateringDuration: z.number().describe('The duration of each watering session in minutes.'),
  timeOfDay: z.string().describe('The best time of day to water (e.g., "Early Morning", "Late Afternoon").'),
  notes: z.string().describe('Additional instructions or notes for the sprinkler system.'),
});
export type SprinklerInstructionsOutput = z.infer<typeof SprinklerInstructionsOutputSchema>;

export async function getSprinklerInstructions(input: SprinklerInstructionsInput): Promise<SprinklerInstructionsOutput> {
  return getSprinklerInstructionsFlow(input);
}

const prompt = ai.definePrompt({
  name: 'getSprinklerInstructionsPrompt',
  input: {schema: SprinklerInstructionsInputSchema},
  output: {schema: SprinklerInstructionsOutputSchema},
  prompt: `{{#if context}}
Verified data from the farm's own on-site models and soil sensors (treat as reliable; use it to make the answer specific):
{{{context}}}
{{/if}}

You are an agricultural expert. Based on the diagnosis: {{{diagnosis}}}, provide structured instructions for a smart sprinkler system. Include details on watering frequency, duration (in minutes), and time of day.

Provide the instructions in the following language: {{{language}}}. If no language is provided, respond in English.
`,
});

const getSprinklerInstructionsFlow = ai.defineFlow(
  {
    name: 'getSprinklerInstructionsFlow',
    inputSchema: SprinklerInstructionsInputSchema,
    outputSchema: SprinklerInstructionsOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
