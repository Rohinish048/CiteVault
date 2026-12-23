import "server-only";
import { prisma } from "@/lib/prisma";

export interface DocumentSummaryResult {
  tldr: string;
  keyConcepts: string[];
  mainTakeaways: string[];
  actionItems?: string[];
  rawMarkdown: string;
}

export interface Flashcard {
  question: string;
  answer: string;
  hint?: string;
  sourceSection?: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface StudyNotesResult {
  title: string;
  notesMarkdown: string;
}

const GROQ_MODEL = "openai/gpt-oss-120b";

async function callGroq(
  systemPrompt: string,
  userPrompt: string,
  options: { jsonMode?: boolean; temperature?: number; maxTokens?: number } = {}
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is missing in environment variables.");
  }

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: options.temperature ?? 0.2,
      max_tokens: options.maxTokens ?? 4096,
      ...(options.jsonMode ? { response_format: { type: "json_object" } } : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq API error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content || "";
}

function parseJsonSafely<T>(raw: string, fallback: T): T {
  const cleaned = raw.replace(/```json\s*|```\s*/gi, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

/**
 * Fetches and assembles document text from database chunks.
 */
async function getDocumentFullText(documentId: string, workspaceId: string): Promise<string> {
  const document = await prisma.document.findFirst({
    where: { id: documentId, workspaceId },
    include: {
      chunks: {
        orderBy: { chunkIndex: "asc" },
      },
    },
  });

  if (!document || document.chunks.length === 0) {
    throw new Error("Document has no processed content to analyze.");
  }

  const uniquePassages: string[] = [];
  const seen = new Set<string>();

  for (const chunk of document.chunks) {
    const text = chunk.parentContent || chunk.content;
    const key = text.slice(0, 80);
    if (!seen.has(key)) {
      seen.add(key);
      uniquePassages.push(text);
    }
  }

  const combined = uniquePassages.join("\n\n");
  return combined.slice(0, 24000);
}

/**
 * Generates an executive structured summary of a document and saves it to Document.summary.
 */
export async function generateDocumentSummary(
  documentId: string,
  workspaceId: string
): Promise<DocumentSummaryResult> {
  const text = await getDocumentFullText(documentId, workspaceId);

  const systemPrompt = `You are CiteVault's Senior Knowledge Distillation Engine.
Analyze the provided document text and generate an executive summary.

Respond strictly with a valid JSON object:
- "tldr": a concise 2-3 sentence executive summary
- "keyConcepts": array of 4-8 central concepts, technologies, or entities
- "mainTakeaways": array of 4-7 critical conclusions or architectural principles
- "actionItems": array of 2-5 actionable next steps or recommendations if applicable`;

  const rawText = await callGroq(
    systemPrompt,
    `DOCUMENT EXCERPTS:\n${text}`,
    { jsonMode: true, temperature: 0.2, maxTokens: 4096 }
  );

  const parsed = parseJsonSafely<{
    tldr?: string;
    keyConcepts?: string[];
    mainTakeaways?: string[];
    actionItems?: string[];
  }>(rawText || "{}", {});

  const tldr = parsed.tldr || "Summary generation in progress.";
  const keyConcepts = parsed.keyConcepts || [];
  const mainTakeaways = parsed.mainTakeaways || [];
  const actionItems = parsed.actionItems || [];

  const rawMarkdown = `### Executive Summary (TL;DR)\n${tldr}\n\n### Key Concepts\n${keyConcepts.map((k) => `- **${k}**`).join("\n")}\n\n### Key Takeaways\n${mainTakeaways.map((t) => `- ${t}`).join("\n")}`;

  await prisma.document.update({
    where: { id: documentId },
    data: { summary: rawMarkdown },
  });

  return {
    tldr,
    keyConcepts,
    mainTakeaways,
    actionItems,
    rawMarkdown,
  };
}

/**
 * Generates interactive study notes from document content.
 */
export async function generateStudyNotes(
  documentId: string,
  workspaceId: string
): Promise<StudyNotesResult> {
  const text = await getDocumentFullText(documentId, workspaceId);

  const systemPrompt = `You are an elite Academic and Engineering Study Guide Creator.
Transform the provided document into comprehensive, structured study notes.

Structure:
# [Document Title / Topic] Study Guide
## 1. Core Overview
## 2. Fundamental Principles & Architecture
## 3. Key Terminology & Definitions
## 4. Deep Dive Concepts & Code/Formulas (if applicable)
## 5. Review & Self-Check Questions`;

  const notesMarkdown =
    (await callGroq(systemPrompt, `DOCUMENT CONTENT:\n${text}`, {
      temperature: 0.2,
      maxTokens: 4096,
    })) || "Failed to generate study notes.";

  return {
    title: "Study Notes",
    notesMarkdown,
  };
}

/**
 * Generates flashcards and quiz questions from a document.
 */
export async function generateFlashcardsAndQuiz(
  documentId: string,
  workspaceId: string
): Promise<{ flashcards: Flashcard[]; quiz: QuizQuestion[] }> {
  const text = await getDocumentFullText(documentId, workspaceId);

  const systemPrompt = `You are CiteVault's Knowledge Testing Engine.
Generate active-recall study flashcards and multiple-choice quiz questions based strictly on the document text.

Respond strictly with a valid JSON object:
- "flashcards": array of 5-8 objects: { "question": string, "answer": string, "hint": string }
- "quiz": array of 4-6 objects: { "question": string, "options": string[] (length 4), "correctIndex": number (0-3), "explanation": string }`;

  const rawText = await callGroq(
    systemPrompt,
    `DOCUMENT CONTENT:\n${text}`,
    { jsonMode: true, temperature: 0.25, maxTokens: 4096 }
  );

  const parsed = parseJsonSafely<{
    flashcards?: Flashcard[];
    quiz?: QuizQuestion[];
  }>(rawText || "{}", { flashcards: [], quiz: [] });

  return {
    flashcards: parsed.flashcards || [],
    quiz: parsed.quiz || [],
  };
}