import { GoogleGenAI, Type } from '@google/genai';

export interface AiAnalysisPayload {
  reportType:
    | 'comprehensive'
    | 'maintenance_summary'
    | 'expense_summary'
    | 'cost_saving'
    | 'mileage_trend'
    | 'ownership_forecast';
  vehicleSummary: Record<string, unknown>;
}

export interface AiAnalysisResult {
  generatedAt: string;
  model: string;
  headline: string;
  executiveSummary: string;
  sections: Array<{
    title: string;
    highlights: string[];
    actionableNote: string;
  }>;
  disclaimer: string;
}

export async function generateVehicleAiInsights(
  payload: AiAnalysisPayload
): Promise<AiAnalysisResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'Gemini AI is currently unavailable because GEMINI_API_KEY is not configured. All offline analytics and local insights continue to work normally.'
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const prompt = [
    `Generate a structured "${payload.reportType.replace(/_/g, ' ')}" automotive management briefing for the following locally stored vehicle dataset (currency in SAR, distances in km).`,
    'Rules:',
    '1. Base every number strictly on the provided JSON snapshot. Never fabricate service history or manufacturer intervals.',
    '2. Present advisory recommendations for user review only; never claim records were modified.',
    '3. Keep insights crisp, financial-grade, and directly useful for a vehicle owner.',
    'Dataset:',
    JSON.stringify(payload.vehicleSummary),
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are an objective automotive maintenance and financial analyst inside AutoCare. You review locally stored maintenance, mileage, and SAR expense data to produce concise, accurate, read-only briefings.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING },
          executiveSummary: { type: Type.STRING },
          sections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                highlights: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                actionableNote: { type: Type.STRING },
              },
              required: ['title', 'highlights', 'actionableNote'],
            },
          },
        },
        required: ['headline', 'executiveSummary', 'sections'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  const parsed = JSON.parse(rawText) as {
    headline: string;
    executiveSummary: string;
    sections: Array<{ title: string; highlights: string[]; actionableNote: string }>;
  };

  return {
    generatedAt: new Date().toISOString(),
    model: 'gemini-4-hydrogen',
    headline: parsed.headline,
    executiveSummary: parsed.executiveSummary,
    sections: parsed.sections ?? [],
    disclaimer:
      'Advisory AI Review Only — AutoCare AI never modifies your maintenance records, schedules, or financial data automatically.',
  };
}
