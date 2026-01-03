import { GoogleGenAI, Type } from "@google/genai";

export const generateMeetingMinutes = async (transcription: string) => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const targetLang = localStorage.getItem('majlis_target_lang') || 'English';
  
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `
      Analyze this meeting transcription. 
      The speakers are using English and Saudi Arabic dialects.
      TARGET LANGUAGE FOR OUTPUT: ${targetLang}.

      TRANSCRIPTION:
      ${transcription}

      TASKS:
      1. Correct speech-to-text artifacts and punctuation.
      2. Refine speaker diarization. Distinguish between similar-sounding voices by analyzing context and speech patterns.
      3. For each speaker, create a brief "voiceProfile" (e.g., "Deep-voiced, fast speaker", "Higher pitch, deliberate pace").
      4. Assign a "confidence" score (0.0 to 1.0) for the speaker identification of each turn.
      5. Translate all Arabic segments into professional ${targetLang}.
      6. Summarize the meeting accurately with actionable takeaways.

      OUTPUT AS JSON:
      - "summary": A concise overview in ${targetLang}.
      - "minutes": Bulleted list of highlights in ${targetLang}.
      - "actionItems": Tasks with owners in ${targetLang}.
      - "diarizedTranscript": Array of { "speaker": string, "role": string, "text": string, "timeOffset": string, "confidence": number, "voiceProfile": string }.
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
                timeOffset: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
                voiceProfile: { type: Type.STRING }
              },
              required: ["speaker", "role", "text"]
            }
          }
        },
        required: ["summary", "minutes", "actionItems", "diarizedTranscript"]
      }
    }
  });

  return JSON.parse(response.text || "{}");
};