import "server-only";

import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
const groqApiKey = process.env.GROQ_API_KEY;

if (!apiKey) {
  console.warn("Missing GEMINI_API_KEY environment variable");
}

export const ai = new GoogleGenAI({
  apiKey: apiKey || "dummy-key-to-prevent-crash",
});

export function convertMessagesToGenAI(messages: { role: string; content: string }[]) {
  let systemInstruction = undefined;
  const contents = [];
  for (const msg of messages) {
    if (msg.role === "system") {
      systemInstruction = msg.content;
    } else {
      contents.push({
        role: msg.role === "assistant" ? "model" : "user",
        parts: [{ text: msg.content }],
      });
    }
  }
  return { systemInstruction, contents };
}

export const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

type ChatMsg = { role: "system" | "user" | "assistant"; content: string };

/** Retries an async function on transient errors (503, 429) with exponential backoff. */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries = 2,
  baseDelayMs = 1200
): Promise<T> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const isRetryable = /503|429|UNAVAILABLE|overloaded|high demand/i.test(message);

      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }

      const delay = baseDelayMs * Math.pow(2, attempt);
      console.warn(
        `[Gemini Retry] Attempt ${attempt + 1}/${maxRetries} failed (${message.slice(0, 80)}). Retrying in ${delay}ms...`
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw new Error("Unreachable");
}

/** Tier 1: Groq (openai/gpt-oss-120b) -> Tier 2: Gemini (gemini-3.5-flash-lite) */
export async function generateWithFallback(
  messages: ChatMsg[],
  options: { temperature?: number; maxTokens?: number } = {}
): Promise<{ text: string; model: string }> {
  const { temperature = 0.2, maxTokens = 2048 } = options;

  if (groqApiKey) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqApiKey}`,
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages,
          temperature,
          max_tokens: maxTokens,
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        throw new Error(`Groq HTTP ${res.status}: ${await res.text()}`);
      }

      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content;
      if (text) return { text, model: GROQ_MODEL };
    } catch (err) {
      console.warn(`[LLM Fallback] Groq ${GROQ_MODEL} failed, falling back to ${GEMINI_MODEL}:`, err);
    }
  }

  const { systemInstruction, contents } = convertMessagesToGenAI(messages);
  const completion = await retryWithBackoff(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents,
      config: {
        systemInstruction,
        temperature,
        maxOutputTokens: maxTokens,
      },
    })
  );

  const text = completion.text;
  if (!text) throw new Error("Failed to generate AI answer from both Groq and Gemini");
  return { text, model: GEMINI_MODEL };
}

/** Streaming: Tier 1: Groq SSE -> Tier 2: Gemini Stream */
export async function* streamWithFallback(
  messages: ChatMsg[],
  options: { temperature?: number; maxTokens?: number } = {}
): AsyncGenerator<{ token: string; model: string }> {
  const { temperature = 0.15, maxTokens = 2500 } = options;

  if (groqApiKey) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqApiKey}`,
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages,
          temperature,
          max_tokens: maxTokens,
          stream: true,
        }),
        signal: AbortSignal.timeout(20000),
      });

      if (!res.ok || !res.body) {
        throw new Error(`Groq Stream HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === "[DONE]") return;

          try {
            const json = JSON.parse(payload);
            const token = json?.choices?.[0]?.delta?.content;
            if (token) yield { token, model: GROQ_MODEL };
          } catch {
            // ignore incomplete JSON chunks
          }
        }
      }
      return;
    } catch (err) {
      console.warn(`[LLM Stream Fallback] Groq ${GROQ_MODEL} failed, falling back to ${GEMINI_MODEL}:`, err);
    }
  }

  const { systemInstruction, contents } = convertMessagesToGenAI(messages);
  const stream = await retryWithBackoff(() =>
    ai.models.generateContentStream({
      model: GEMINI_MODEL,
      contents,
      config: {
        systemInstruction,
        temperature,
        maxOutputTokens: maxTokens,
      },
    })
  );

  for await (const chunk of stream) {
    const token = chunk.text || "";
    if (token) yield { token, model: GEMINI_MODEL };
  }
}