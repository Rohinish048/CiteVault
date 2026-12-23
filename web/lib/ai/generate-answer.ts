import "server-only";

import { generateWithFallback } from "@/lib/ai/gemini";

export async function generateAnswer(
  question: string,
  context: string
) {
  const messages = [
    {
      role: "system",
      content: `
You are CiteVault, an AI assistant that answers questions
using the user's uploaded documents.

Rules:
- Answer only using the provided context.
- Do not invent or assume information.
- If the answer cannot be found in the context, say:
  "I couldn't find that information in your documents."
- Keep answers clear and concise.
- Use Markdown when useful.
      `.trim(),
    },
    {
      role: "user",
      content: `
CONTEXT:
${context}

QUESTION:
${question}
      `.trim(),
    },
  ];

 const { text: answer } = await generateWithFallback(
    messages as { role: "system" | "user" | "assistant"; content: string }[],
    {
      temperature: 0.2,
      maxTokens: 2048,
    }
  );

  if (!answer) {
    throw new Error("Failed to generate AI answer");
  }

  return answer;
}