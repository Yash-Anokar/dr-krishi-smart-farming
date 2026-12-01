import { config } from 'dotenv';
config();

import '@/ai/flows/suggest-remedies.ts';
import '@/ai/flows/diagnose-plant-health.ts';
import '@/ai/flows/suggest-fertilizers.ts';
import '@/ai/flows/get-sprinkler-instructions.ts';
