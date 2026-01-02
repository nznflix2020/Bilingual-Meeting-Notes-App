
import { GoogleGenAI, Type } from "@google/genai";

export const generateMeetingMinutes = async (transcription: string) => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `
      Analyze the following bilingual meeting transcription. 
      The speakers are using English (various dialects) and Saudi Arabic (Najdi/Hijazi).

      RAW TRANSCRIPTION DATA:
      ${transcription}

      YOUR REQUIRED STEPS:
      1. PHONETIC REPAIR: Review the raw text for half-spoken or truncated words. Use context to complete meaningful words.
      2. SPEAKER DIARIZATION: Identify the various voices in the conversation. Label them consistently as "Speaker 1", "Speaker 2", "Speaker 3", etc.
      3. TIMESTAMPS: For each speaker turn, estimate the relative time offset from the start of the meeting in MM:SS format based on the flow of conversation.
      4. SPEAKER RECONSTRUCTION: Group consecutive speech segments from the same person into long, coherent paragraphs. Eliminate fragmented one-word lines.
      5. TRANSLATION: Ensure every Arabic portion is translated into professional English in the transcript.
      6. GENERATION: Produce a JSON object:
         - "summary": Executive summary in English.
         - "minutes": Chronological key points in English.
         - "actionItems": Tasks and owners in English.
         - "diarizedTranscript": Array of { "speaker": string, "role": string, "text": string, "timeOffset": string } where speaker is "Speaker 1", "Speaker 2", etc.
      
      OUTPUT FORMAT:
      Return valid JSON only.
    `,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          minutes: { type: Type.ARRAY, items: { type: Type.STRING } },
          actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
          diarizedTranscript: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                speaker: { type: Type.STRING },
                role: { type: Type.STRING },
                text: { type: Type.STRING },
                timeOffset: { type: Type.STRING }
              }
            }
          }
        },
        required: ["summary", "minutes", "actionItems", "diarizedTranscript"]
      }
    }
  });

  return JSON.parse(response.text || "{}");
};
