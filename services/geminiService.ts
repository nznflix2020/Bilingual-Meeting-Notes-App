import { GoogleGenAI, Type } from "@google/genai";

export const generateMeetingMinutes = async (transcription: string) => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `
      Analyze this meeting transcription. 
      The speakers are using English and potentially Arabic, Hindi, or Urdu dialects.
      
      CRITICAL REQUIREMENT: 
      All final output sections (Summary, Minutes, Action Items) MUST BE IN ENGLISH.
      Ensure accents are normalized and speech patterns are accurately converted to professional text.

      TRANSCRIPTION:
      ${transcription}

      TASKS:
      1. Correct speech-to-text artifacts and punctuation.
      2. Refine speaker diarization. Distinguish between similar-sounding voices.
      3. For each speaker, create a brief "voiceProfile" (e.g., "Deep-voiced, fast speaker", "Higher pitch, deliberate pace").
      4. Assign a "confidence" score (0.0 to 1.0) for the speaker identification of each turn.
      5. Translate ALL non-English segments into professional English.
      6. Summarize the meeting accurately in professional ENGLISH with actionable takeaways.

      OUTPUT AS JSON:
      - "summary": A concise overview in English.
      - "minutes": Bulleted list of highlights in English.
      - "actionItems": Tasks with owners in English.
      - "diarizedTranscript": Array of { "speaker": string, "role": string, "text": string, "timeOffset": string, "confidence": number, "voiceProfile": string }. (Text should be the English translation where applicable).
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