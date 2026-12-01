'use server';

/**
 * @fileOverview A plant health diagnosis AI agent.
 *
 * - diagnosePlantHealth - A function that handles the plant health diagnosis process.
 * - DiagnosePlantHealthInput - The input type for the diagnosePlantHealth function.
 * - DiagnosePlantHealthOutput - The return type for the diagnosePlantHealth function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const DiagnosePlantHealthInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "A photo of a diseased plant, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'"
    ),
  language: z.string().optional().describe('The language for the diagnosis and suggestions. E.g., "English", "Hindi".'),
  context: z.string().optional().describe('Verified readings from the on-farm CNN model and soil sensors (JSON-like text).'),
});
export type DiagnosePlantHealthInput = z.infer<typeof DiagnosePlantHealthInputSchema>;

const DiagnosePlantHealthOutputSchema = z.object({
  diagnosis: z.string().describe('The AI-powered diagnosis of the plant\'s ailment.'),
  potentialCauses: z.string().describe('Potential causes of the ailment.'),
});
export type DiagnosePlantHealthOutput = z.infer<typeof DiagnosePlantHealthOutputSchema>;

export async function diagnosePlantHealth(input: DiagnosePlantHealthInput): Promise<DiagnosePlantHealthOutput> {
  return diagnosePlantHealthFlow(input);
}

const prompt = ai.definePrompt({
  name: 'diagnosePlantHealthPrompt',
  input: {schema: DiagnosePlantHealthInputSchema},
  output: {schema: DiagnosePlantHealthOutputSchema},
  prompt: `{{#if context}}
A trained leaf-disease classifier and the farm's soil sensors report the following. Use the classifier result as a strong hint, but confirm it against the image and say so if the image disagrees:
{{{context}}}
{{/if}}

You are an expert in plant pathology. A farmer has provided an image of a diseased plant. Your task is to provide a detailed diagnosis of the plant's ailment and suggest potential causes.

Analyze the following image:
{{media url=photoDataUri}}

Respond in the following language: {{{language}}}. If no language is provided, respond in English.
Respond with the diagnosis and potential causes.
`,
});

const diagnosePlantHealthFlow = ai.defineFlow(
  {
    name: 'diagnosePlantHealthFlow',
    inputSchema: DiagnosePlantHealthInputSchema,
    outputSchema: DiagnosePlantHealthOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
