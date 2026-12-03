export type WorkoutRuleInput = {
  goal: string;
  level: string;
  equipment: string;
  limitations: string;
  preferences: string;
};

type ExerciseLike = {
  id: string;
  name: string;
  muscle: string;
  equipment: string | null;
  level: string;
  description: string | null;
  isActive: boolean;
};

type LimitationRule = {
  id: string;
  label: string;
  keys: string[];
  blocked: string[];
};

// Các rule này là lớp an toàn trước AI. Nhiều vị trí có thể cùng lúc kích hoạt nhiều rule.
// Không dùng để chẩn đoán y khoa; mục tiêu là loại các bài có nguy cơ liên quan đến vùng đau.
const LIMITATION_RULES: LimitationRule[] = [
  {
    id: "lower-back",
    label: "lưng",
    keys: ["dau lung", "lung", "that lung", "lumbar", "lower back", "back pain"],
    blocked: ["deadlift", "romanian deadlift", "dumbbell rdl", "good morning", "back squat", "barbell back squat", "barbell squat", "gập lưng", "gap lung", "nâng tạ từ sàn", "nang ta tu san"],
  },
  {
    id: "knee",
    label: "gối",
    keys: ["dau goi", "goi", "knee", "knee pain"],
    blocked: ["squat", "leg press", "leg extension", "lunge", "jump", "running", "chay", "step up", "bulgarian split squat", "duoi goi", "đá chân", "da chan", "nhảy hộp", "nhay hop"],
  },
  {
    id: "foot-ankle",
    label: "bàn chân / cổ chân",
    keys: ["dau chan", "ban chan", "dau ban chan", "co chan", "ankle", "foot", "foot pain", "ankle pain"],
    blocked: ["running", "chay", "jump", "nhay", "calf raise", "walking lunge", "lunge", "step up", "bulgarian split squat", "treadmill", "nhảy dây", "nhay day", "đạp xe đứng", "dap xe dung"],
  },
  {
    id: "shoulder",
    label: "vai",
    keys: ["dau vai", "vai", "shoulder", "shoulder pain"],
    blocked: ["overhead press", "shoulder press", "upright row", "lateral raise", "reverse fly", "behind neck", "pull up", "đẩy tạ qua đầu", "day ta qua dau", "dang tạ ngang", "dang ta ngang"],
  },
  {
    id: "wrist",
    label: "cổ tay",
    keys: ["dau co tay", "co tay", "wrist", "wrist pain"],
    blocked: ["bench press", "push up", "barbell curl", "biceps curl", "hammer curl", "front squat", "plank", "chống đẩy", "chong day", "cuốn cổ tay", "cuon co tay"],
  },
  {
    id: "elbow",
    label: "khuỷu tay",
    keys: ["dau khuyu tay", "khuyu tay", "elbow", "elbow pain"],
    blocked: ["triceps extension", "skull crusher", "pushdown", "biceps curl", "barbell curl", "hammer curl", "close grip bench", "duoi tay sau", "duỗi tay sau", "cuon tay truoc", "cuốn tay trước"],
  },
  {
    id: "hip",
    label: "hông",
    keys: ["dau hong", "hong", "hip", "hip pain"],
    blocked: ["deep squat", "squat", "lunge", "hip thrust", "step up", "bulgarian split squat", "đẩy hông", "day hong", "đá chân", "da chan"],
  },
  {
    id: "neck",
    label: "cổ",
    keys: ["dau co", "co", "cervical", "neck", "neck pain"],
    blocked: ["behind neck", "barbell back squat", "shrug", "upright row", "heavy deadlift", "gánh tạ đòn", "ganh ta don"],
  },
];

function normalized(value: string | null | undefined) {
  return (value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

function includesTerm(haystack: string, term: string) {
  const normalizedHaystack = normalized(haystack);
  const normalizedTerm = normalized(term);
  // Normalize Vietnamese text and punctuation so exercise labels like "Duỗi gối" are
  // caught by the same safety rules as their English equivalents.
  return normalizedHaystack.includes(normalizedTerm);
}

export function parseLimitations(value: string | string[] | null | undefined) {
  const raw = Array.isArray(value) ? value : [value ?? ""];
  return raw
    .flatMap((item) => item.split(/[;,|]+/))
    .map((item) => item.trim())
    .filter(Boolean);
}

function matchesLevel(level: string, requested: string) {
  const e = normalized(level);
  const r = normalized(requested);
  if (r.includes("advanced")) return e.includes("advanced") || e.includes("intermediate");
  if (r.includes("intermediate")) return e.includes("beginner") || e.includes("intermediate");
  return e.includes("beginner") || e.includes("intermediate") || e.includes("all");
}

function matchesEquipment(equipment: string | null, requested: string) {
  const r = normalized(requested);
  const e = normalized(equipment);
  if (!r || r.includes("gym day du") || r.includes("full gym")) return true;
  if (r.includes("khong dung cu") || r.includes("bodyweight")) {
    return !e || e.includes("bodyweight") || e.includes("none") || e.includes("khong");
  }
  return r
    .split(/[,;]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .some((keyword) => e.includes(keyword)) || !e;
}

function matchedLimitationIds(exercise: ExerciseLike, limitations: string | string[]) {
  const texts = parseLimitations(limitations).map(normalized);
  if (!texts.length) return [];
  const haystack = `${exercise.name} ${exercise.muscle} ${exercise.description ?? ""} ${exercise.equipment ?? ""}`;

  return LIMITATION_RULES
    .filter((rule) => {
      const active = texts.some((text) => rule.keys.some((key) => text.includes(normalized(key))));
      return active && rule.blocked.some((key) => includesTerm(haystack, key));
    })
    .map((rule) => rule.id);
}

export function getActiveLimitationRules(limitations: string | string[]) {
  const texts = parseLimitations(limitations).map(normalized);
  return LIMITATION_RULES.filter((rule) => texts.some((text) => rule.keys.some((key) => text.includes(normalized(key)))))
    .map(({ id, label }) => ({ id, label }));
}

function goalScore(exercise: ExerciseLike, goal: string) {
  const haystack = normalized(`${exercise.name} ${exercise.muscle} ${exercise.description ?? ""}`);
  const target = normalized(goal);
  if (target.includes("suc manh")) return /(strength|compound|squat|press|deadlift|row|pull|bench)/.test(haystack) ? 4 : 1;
  if (target.includes("tang co")) return /(chest|back|leg|shoulder|arm|glute|lat|quad|hamstring|muscle)/.test(haystack) ? 4 : 1;
  if (target.includes("giam can") || target.includes("giam mo") || target.includes("the luc")) return /(cardio|cycling|bike|walk|run|row|hiit)/.test(haystack) ? 4 : 2;
  return 2;
}

export function filterWorkoutExercises<T extends ExerciseLike>(exercises: T[], input: WorkoutRuleInput) {
  const eligible = exercises.filter(
    (exercise) =>
      exercise.isActive &&
      matchesLevel(exercise.level, input.level) &&
      matchesEquipment(exercise.equipment, input.equipment) &&
      matchedLimitationIds(exercise, input.limitations).length === 0,
  );

  return eligible.sort((a, b) => goalScore(b, input.goal) - goalScore(a, input.goal));
}

export function buildRuleSummary(input: WorkoutRuleInput, total: number) {
  const activeLimitations = getActiveLimitationRules(input.limitations);
  const warnings: string[] = [];
  if (activeLimitations.length) {
    warnings.push(`Đã áp dụng ${activeLimitations.length} nhóm hạn chế: ${activeLimitations.map((item) => item.label).join(", ")}.`);
  }
  if (input.limitations.trim()) {
    warnings.push("Các bài có nguy cơ liên quan đến hạn chế đã được loại khỏi danh sách AI.");
  }
  return { candidateCount: total, activeLimitations, warnings };
}
