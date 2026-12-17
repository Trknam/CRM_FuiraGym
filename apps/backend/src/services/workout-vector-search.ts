import { createHash, randomUUID } from "node:crypto";
import { prisma } from "../db/prisma";

type ExerciseForEmbedding = {
  id: string;
  name: string;
  muscle: string;
  equipment: string | null;
  level: string;
  description: string | null;
};

type VectorHit = { id: string; similarity: number };

const EMBEDDING_HOST = (process.env.WORKOUT_EMBEDDING_HOST ?? "http://host.docker.internal:11434").replace(/\/$/, "");
const EMBEDDING_MODEL = process.env.WORKOUT_EMBEDDING_MODEL ?? "embeddinggemma:300m-qat-q4_0";
const EMBEDDING_DIMENSIONS = 768;
const configuredTimeout = Number(process.env.WORKOUT_EMBEDDING_TIMEOUT_MS ?? 1500);
const EMBEDDING_TIMEOUT_MS = Number.isFinite(configuredTimeout) ? Math.max(1000, configuredTimeout) : 1500;

let vectorStoreReady: Promise<void> | undefined;

function contentFor(exercise: ExerciseForEmbedding) {
  return [
    `Tên bài tập: ${exercise.name}`,
    `Nhóm cơ: ${exercise.muscle}`,
    `Thiết bị: ${exercise.equipment ?? "Không yêu cầu"}`,
    `Trình độ: ${exercise.level}`,
    `Mô tả: ${exercise.description ?? ""}`,
  ].join("\n");
}

function contentHash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function vectorLiteral(vector: number[]) {
  if (vector.length !== EMBEDDING_DIMENSIONS || vector.some((value) => !Number.isFinite(value))) {
    throw new Error("VECTOR_INVALID_DIMENSION");
  }
  return `[${vector.join(",")}]`;
}

async function embed(input: string | string[]) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), EMBEDDING_TIMEOUT_MS);
  try {
    const response = await fetch(`${EMBEDDING_HOST}/api/embed`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: EMBEDDING_MODEL, input }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`EMBEDDING_HTTP_${response.status}`);
    const payload = await response.json() as { embeddings?: number[][] };
    if (!Array.isArray(payload.embeddings)) throw new Error("VECTOR_INVALID_RESPONSE");
    return payload.embeddings;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new Error("VECTOR_TIMEOUT");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function ensureVectorStore() {
  if (!vectorStoreReady) {
    vectorStoreReady = (async () => {
      await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector`);
      // Bảng riêng 768 chiều tránh ép kiểu hoặc làm mất các embedding 1024 chiều cũ.
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "ExerciseEmbeddingVector" (
          "id" text PRIMARY KEY,
          "exerciseId" text NOT NULL UNIQUE REFERENCES "Exercise"("id") ON DELETE CASCADE,
          "model" text NOT NULL,
          "contentHash" text NOT NULL,
          "embedding" vector(768) NOT NULL,
          "createdAt" timestamptz NOT NULL DEFAULT NOW(),
          "updatedAt" timestamptz NOT NULL DEFAULT NOW()
        )
      `);
      await prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "ExerciseEmbeddingVector_embedding_hnsw_idx"
        ON "ExerciseEmbeddingVector" USING hnsw ("embedding" vector_cosine_ops)
      `);
    })().catch((error) => {
      vectorStoreReady = undefined;
      throw error;
    });
  }
  await vectorStoreReady;
}

async function upsertEmbeddings(exercises: ExerciseForEmbedding[]) {
  const stored = await prisma.$queryRaw<Array<{ exerciseId: string; contentHash: string }>>`
    SELECT "exerciseId", "contentHash"
    FROM "ExerciseEmbeddingVector"
    WHERE "model" = ${EMBEDDING_MODEL}
  `;
  const hashes = new Map(stored.map((row) => [row.exerciseId, row.contentHash]));
  const missing = exercises.filter((exercise) => hashes.get(exercise.id) !== contentHash(contentFor(exercise)));

  for (let offset = 0; offset < missing.length; offset += 48) {
    const batch = missing.slice(offset, offset + 48);
    const vectors = await embed(batch.map(contentFor));
    if (vectors.length !== batch.length) throw new Error("VECTOR_INVALID_RESPONSE");

    for (let index = 0; index < batch.length; index += 1) {
      const exercise = batch[index];
      const vector = vectorLiteral(vectors[index]);
      await prisma.$executeRaw`
        INSERT INTO "ExerciseEmbeddingVector"
          ("id", "exerciseId", "model", "contentHash", "embedding", "createdAt", "updatedAt")
        VALUES
          (${randomUUID()}, ${exercise.id}, ${EMBEDDING_MODEL}, ${contentHash(contentFor(exercise))}, ${vector}::vector, NOW(), NOW())
        ON CONFLICT ("exerciseId") DO UPDATE SET
          "model" = EXCLUDED."model",
          "contentHash" = EXCLUDED."contentHash",
          "embedding" = EXCLUDED."embedding",
          "updatedAt" = NOW()
      `;
    }
  }
}

export async function rankExercisesByVector(
  exercises: ExerciseForEmbedding[],
  query: string,
  limit = 32,
): Promise<VectorHit[]> {
  if (!exercises.length || !query.trim()) return [];
  // Kiểm tra embedding service trước khi tạo extension/bảng/index trong PostgreSQL.
  // Khi Ollama đang tắt, request sẽ rơi về Rule Engine nhanh mà không chạy DDL vô ích.
  const [queryEmbedding] = await embed(query);
  await ensureVectorStore();
  await upsertEmbeddings(exercises);
  const vector = vectorLiteral(queryEmbedding ?? []);
  const ids = exercises.map((exercise) => exercise.id);

  return prisma.$queryRaw<VectorHit[]> `
    SELECT "exerciseId" AS id,
           (1 - ("embedding" <=> ${vector}::vector))::float8 AS similarity
    FROM "ExerciseEmbeddingVector"
    WHERE "model" = ${EMBEDDING_MODEL}
      AND "exerciseId" = ANY(${ids}::text[])
    ORDER BY "embedding" <=> ${vector}::vector
    LIMIT ${Math.max(1, Math.min(100, Math.floor(limit)))}
  `;
}

export function buildWorkoutSemanticQuery(input: {
  goal: string;
  level: string;
  equipment: string;
  preferences: string;
  limitations: string;
}) {
  return [
    `Mục tiêu tập luyện: ${input.goal}`,
    `Trình độ: ${input.level}`,
    `Thiết bị có sẵn: ${input.equipment}`,
    `Sở thích: ${input.preferences || "Không có"}`,
    `Hạn chế cần tránh (các bài rủi ro đã bị lọc trước khi tìm kiếm): ${input.limitations || "Không có"}`,
    "Tìm bài tập phù hợp nhất về ngữ nghĩa với mục tiêu và bối cảnh trên.",
  ].join("\n");
}

export const workoutVectorConfig = {
  model: EMBEDDING_MODEL,
  dimensions: EMBEDDING_DIMENSIONS,
};
