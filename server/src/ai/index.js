import { createBudget } from './budget.js';
import { createAiClient } from './gemini.js';

export const ai = createAiClient({
  apiKey: process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
  budget: createBudget({
    rpm: Number(process.env.AI_RPM_LIMIT) || 8,
    daily: Number(process.env.AI_DAILY_LIMIT) || 400,
  }),
});
