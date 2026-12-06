#!/usr/bin/env node
/**
 * Imports the staged exercise video library.
 * Default is dry-run. Add --apply only after a fresh DB + media backup.
 */
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { createRequire } = require("node:module");
const backendRequire = createRequire("/app/apps/backend/package.json");
const { PrismaClient } = backendRequire("@prisma/client");
const { PrismaPg } = backendRequire("@prisma/adapter-pg");
const { Pool } = backendRequire("pg");
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const ROOT = "/app/apps/backend/exercise-video-import";
const MEDIA_DIR = process.env.EXERCISE_MEDIA_DIR || "/app/apps/backend/uploads/exercises";
const APPLY = process.argv.includes("--apply");

const viNames = {
  "dumbbell-bench-press": "Đẩy ngực tạ đơn trên ghế",
  "incline-bench-press": "Đẩy ngực trên với tạ đòn",
  "exercise-ball-dumbbell-bench-press": "Đẩy ngực tạ đơn trên bóng tập",
  "chest-dip": "Chống xà kép tập ngực",
  "military-press": "Đẩy vai qua đầu",
  "dumbbell-lateral-raise": "Nâng tạ đơn sang ngang",
  "bent-over-low-pulley-rear-delt-fly": "Dang tay sau với cáp",
  "close-grip-bench-press": "Đẩy ngực hẹp tay",
  "ez-bar-skullcrusher": "Duỗi tay sau với thanh EZ",
  "weighted-tricep-dips": "Chống xà kép có tạ",
  "standing-barbell-curl": "Cuốn tay trước với tạ đòn",
  "incline-dumbbell-curl": "Cuốn tay trước tạ đơn trên ghế dốc",
  "dumbbell-hammer-preacher-curl": "Cuốn búa trên ghế preacher",
  "seated-barbell-wrist-curl": "Gập cổ tay với tạ đòn khi ngồi",
  "reverse-grip-barbell-curl": "Cuốn tạ EZ tay ngược",
  "plate-pinch-carry": "Xách đĩa tạ bằng ngón tay",
  "barbell-shrug": "Nhún vai với tạ đòn",
  "dumbbell-shrug": "Nhún vai với tạ đơn",
  "barbell-upright-row": "Kéo tạ đòn thẳng đứng",
  "seated-cable-row": "Kéo cáp ngang khi ngồi",
  "machine-t-bar-row": "Kéo tạ T-bar tựa ngực",
  "bent-over-row": "Kéo tạ đòn cúi người",
  "lat-pull-down": "Kéo xô với máy cáp",
  "wide-grip-pull-up": "Hít xà rộng tay",
  "straight-arm-lat-pull-down": "Kéo xô tay thẳng",
  "superman": "Nâng tay chân kiểu Superman",
  "sit-up": "Gập bụng Sit-up",
  "lying-floor-leg-raise": "Nâng chân khi nằm",
  "weighted-crunch": "Gập bụng với đĩa tạ",
  "tall-kneeling-cable-lift": "Kéo cáp chéo từ tư thế quỳ",
  "tall-kneeling-cable-chop": "Chặt cáp từ tư thế quỳ",
  "split-stance-cable-lift": "Kéo cáp chéo chân trước chân sau",
  "barbell-hip-thrust": "Đẩy hông với tạ đòn",
  "hyperextension": "Duỗi lưng trên ghế",
  "good-mornings": "Gập hông Good Morning",
  "barbell-back-squat": "Squat với tạ đòn đặt sau vai",
  "leg-press": "Đạp chân với máy Leg Press",
  "machine-hack-squat": "Squat với máy Hack Squat",
  "exercise-ball-wall-squat": "Squat dựa tường với bóng",
  "stiff-leg-deadlift": "Deadlift chân gần thẳng",
  "seated-leg-curl": "Cuốn đùi sau khi ngồi",
  "exercise-ball-leg-curl": "Cuốn đùi sau với bóng",
  "nordic-hamstring-curl": "Cuốn đùi sau Nordic",
  "standing-machine-calf-raise": "Nhón bắp chân khi đứng",
  "seated-calf-raise": "Nhón bắp chân khi ngồi",
  "45-degree-leg-press-calf-raise": "Nhón bắp chân trên máy Leg Press",
  "hip-adduction-machine": "Khép đùi với máy",
  "alternating-lateral-lunge-with-overhead-reach": "Chùng chân ngang kết hợp vươn tay",
  "deep-squat-prying": "Squat sâu kết hợp mở hông",
  "cable-hip-abduction": "Đá chân sang ngang với cáp",
  "cradle-walk": "Đi bộ ôm gối mở hông",
  "fire-hydrant-circles": "Xoay chân tư thế Fire Hydrant",
  "kneeling-posterior-hip-capsule-mobilization": "Vận động khớp hông tư thế quỳ",
  "it-band-foam-rolling": "Lăn cơ dải chậu chày bằng foam roller",
  "plantar-fascia-lacrosse-ball": "Lăn cân gan chân bằng bóng",
  "palmar-fascia-lacrosse-ball": "Lăn cân gan tay bằng bóng",
  "neck-tiger-tail": "Lăn thư giãn cơ cổ"
};

const muscleVi = {
  chest: "Ngực", shoulders: "Vai", triceps: "Tay sau", biceps: "Tay trước",
  forearm: "Cẳng tay", traps: "Cơ thang", upperBack: "Lưng trên", lats: "Lưng xô",
  lowerBack: "Lưng dưới", abs: "Cơ bụng", obliques: "Cơ liên sườn", glutes: "Cơ mông",
  quads: "Đùi trước", hamstrings: "Đùi sau", calves: "Bắp chân", adductors: "Cơ khép đùi",
  abductors: "Cơ dạng hông", hipFlexors: "Cơ gấp hông", itBand: "Dải chậu chày",
  plantar: "Cân gan chân", palmar: "Cân gan tay", neck: "Cơ cổ"
};
const equipmentVi = {
  dumbbell: "Tạ đơn", bench: "Ghế tập", ball: "Bóng tập", dipBars: "Xà kép",
  barbell: "Tạ đòn", cable: "Máy cáp", ezBar: "Thanh EZ", plate: "Đĩa tạ",
  machine: "Máy tập", pullupBar: "Xà đơn", bodyweight: "Trọng lượng cơ thể",
  roller: "Con lăn", lacrosse: "Bóng massage", kettlebell: "Tạ ấm"
};
const jointVi = {
  shoulder: "vai", wrist: "cổ tay", knee: "đầu gối", lowBack: "lưng dưới",
  hip: "hông", elbow: "khuỷu tay", ankle: "cổ chân"
};
const aliases = {
  "military-press": "Overhead Shoulder Press",
  "dumbbell-lateral-raise": "Lateral Raise",
  "barbell-upright-row": "Upright Row",
  "wide-grip-pull-up": "Pull Up",
  "barbell-hip-thrust": "Hip Thrust",
  "standing-machine-calf-raise": "Standing Calf Raise",
  "dumbbell-bench-press": "Dumbbell Chest Press"
};

const ymoveAliases = {
  "barbell-bench-press-122b71": "Bench Press",
  "barbell-deadlift": "Deadlift",
  "dumbbell-lateral-raise-27a4de": "Lateral Raise",
  "hammer-curls": "Hammer Curl",
  "dumbbell-goblet-squat-202e4f": "Goblet Squat",
  "goblet-squat-with-kettlebell": "Goblet Squat",
  "cable-crossover-mid-b24dfe": "Cable Chest Fly",
  "cable-woodchop-high-to-low-842bc7": "Cable Wood Chop",
  "seated-cable-row-close-v-bar-bccf4f": "Seated Cable Row",
  "seated-machine-chest-press": "Machine Chest Press",
  "cable-rope-face-pull": "Face Pull",
  "cable-tricep-pushdown": "Cable Triceps Pushdown"
};
const ymoveNewInfo = {
  "single-arm-dumbbell-row-legs-apart": {
    viName: "Kéo tạ đơn một tay, chân mở rộng", level: "Intermediate", muscle: "Back", equipment: "Dumbbell",
    description: "Bài kéo tạ đơn một tay tập trung vào cơ lưng, thực hiện với tư thế chân mở rộng để giữ thăng bằng.",
    instructions: "Đứng chân mở rộng, gập hông và giữ lưng trung lập. Kéo tạ về phía hông, siết cơ lưng rồi hạ tạ chậm.",
    safetyNotes: "Giữ lưng trung lập, không xoay thân để lấy đà; dừng nếu đau lưng hoặc vai."
  },
  "kettlebell-push-press": {
    viName: "Đẩy tạ ấm qua đầu", level: "Intermediate", muscle: "Shoulders", equipment: "Kettlebell",
    description: "Bài đẩy tạ ấm qua đầu, kết hợp lực chân và vai.",
    instructions: "Giữ tạ ở vị trí rack, hơi chùng gối rồi duỗi chân kết hợp đẩy tạ qua đầu. Hạ tạ về vai có kiểm soát.",
    safetyNotes: "Giữ core chắc, không ưỡn lưng quá mức; dừng nếu đau vai hoặc lưng dưới."
  },
  "kettlebell-romanian-deadlift": {
    viName: "Romanian Deadlift với tạ ấm", level: "Intermediate", muscle: "Hamstrings", equipment: "Kettlebell",
    description: "Bài gập hông với tạ ấm, tập trung vào đùi sau và cơ mông.",
    instructions: "Cầm tạ trước đùi, đẩy hông ra sau và giữ gối hơi chùng. Hạ tạ dọc chân đến khi cảm nhận căng đùi sau, sau đó đẩy hông về trước để đứng thẳng.",
    safetyNotes: "Giữ cột sống trung lập, không biến động tác thành squat; dừng nếu đau lưng dưới."
  },
  "lying-cable-leg-curl": {
    viName: "Cuốn đùi sau nằm với cáp", level: "Beginner", muscle: "Hamstrings", equipment: "Cable",
    description: "Bài cuốn gối với cáp ở tư thế nằm, tập trung vào nhóm cơ đùi sau.",
    instructions: "Nằm sấp, cố định thân người và gập gối kéo cổ chân về phía mông. Duỗi gối từ từ, không để tạ kéo giật chân.",
    safetyNotes: "Chọn tải nhẹ để kiểm soát biên độ; dừng nếu đau đầu gối."
  },
  "cable-bicep-curl-rope-23790c": {
    viName: "Cuốn tay trước với dây cáp", level: "Beginner", muscle: "Biceps", equipment: "Cable",
    description: "Bài cuốn tay trước sử dụng tay cầm dây cáp.",
    instructions: "Đứng thẳng, giữ khuỷu tay gần thân. Gập khuỷu kéo dây lên, siết tay trước rồi hạ chậm về vị trí ban đầu.",
    safetyNotes: "Không đung đưa thân người hoặc dùng quán tính; dừng nếu đau khuỷu tay."
  },
  "overhead-cable-rope-extension": {
    viName: "Duỗi tay sau qua đầu với dây cáp", level: "Beginner", muscle: "Triceps", equipment: "Cable",
    description: "Bài duỗi khuỷu qua đầu với dây cáp, tập trung vào cơ tay sau.",
    instructions: "Đứng quay lưng với máy, giữ dây phía sau đầu và cố định khuỷu tay. Duỗi khuỷu để đưa tay lên rồi gập lại có kiểm soát.",
    safetyNotes: "Giữ vai ổn định và chọn tải phù hợp; dừng nếu đau khuỷu tay hoặc vai."
  },
  "glute-kickback-machine": {
    viName: "Đá mông với máy", level: "Beginner", muscle: "Glutes", equipment: "Machine",
    description: "Bài đá chân ra sau với máy, tập trung vào cơ mông.",
    instructions: "Tựa thân ổn định, đặt chân đúng vị trí và đẩy chân ra sau bằng cơ mông. Giữ hông không xoay, trở về chậm.",
    safetyNotes: "Không ưỡn lưng để tạo đà; dừng nếu đau hông hoặc lưng dưới."
  }
};

const commons = [
  {
    key: "burpee", name: "Burpee", muscle: "Toàn thân / Cardio", equipment: "Trọng lượng cơ thể",
    level: "Beginner", file: "Burpee.webm", sourceUrl: "https://commons.wikimedia.org/wiki/File:Burpee.webm",
    licenseName: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    attribution: "Taco fleur, Wikimedia Commons, CC BY-SA 4.0",
    description: "Bài tập toàn thân kết hợp squat, plank và bật nhảy.",
    instructions: "Đứng thẳng, hạ người vào tư thế squat và đặt hai tay xuống sàn. Đưa chân ra sau vào tư thế plank, thu chân về rồi đứng bật lên có kiểm soát.",
    safetyNotes: "Tiếp đất nhẹ, giữ lưng ổn định; dừng nếu đau cổ tay, vai hoặc đầu gối."
  },
  {
    key: "crossfit-burpee", name: "CrossFit Burpee", muscle: "Toàn thân / Cardio", equipment: "Trọng lượng cơ thể",
    level: "Advanced", file: "CrossFit_Burpee.webm", sourceUrl: "https://commons.wikimedia.org/wiki/File:CrossFit_Burpee.webm",
    licenseName: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    attribution: "Taco fleur, Wikimedia Commons, CC BY-SA 4.0",
    description: "Biến thể burpee có chống đẩy và bật nhảy.",
    instructions: "Hạ người, đặt hai tay xuống sàn và đưa chân ra sau. Hạ ngực chạm sàn, đẩy người lên, thu chân về và bật nhảy; tiếp đất nhẹ.",
    safetyNotes: "Chỉ thực hiện khi đủ thể lực; kiểm soát lưng, vai và cổ tay, dừng nếu đau."
  },
  {
    key: "sprawl", name: "Sprawl", muscle: "Toàn thân / Cardio", equipment: "Trọng lượng cơ thể",
    level: "Intermediate", file: "Sprawl_Exercise.webm", sourceUrl: "https://commons.wikimedia.org/wiki/File:Sprawl_Exercise.webm",
    licenseName: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    attribution: "Taco fleur, Wikimedia Commons, CC BY-SA 4.0",
    description: "Động tác hạ người nhanh về tư thế plank rồi trở lại tư thế đứng.",
    instructions: "Từ tư thế đứng, hạ hai tay xuống sàn, đưa chân ra sau vào tư thế plank rồi thu chân về vị trí đứng. Giữ core chắc và kiểm soát lưng.",
    safetyNotes: "Thực hiện trong biên độ kiểm soát, tránh võng lưng; dừng nếu đau cổ tay, vai hoặc đầu gối."
  },
  {
    key: "kettlebell-farmer-walk", name: "Kettlebell Farmer Walk", muscle: "Cẳng tay / Cơ thang / Core", equipment: "Tạ ấm",
    level: "Beginner", file: "Kettlebell_Farmer_Walks.webm", sourceUrl: "https://commons.wikimedia.org/wiki/File:Kettlebell_Farmer_Walks.webm",
    licenseName: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    attribution: "Taco fleur, Wikimedia Commons, CC BY-SA 4.0",
    description: "Bài tập xách tạ khi đi bộ, tập trung vào lực nắm, cơ thang và core.",
    instructions: "Cầm hai kettlebell ở hai bên thân, đứng thẳng, siết core và bước đi đều. Giữ vai cân bằng, không nghiêng người.",
    safetyNotes: "Chọn mức tạ có thể giữ chắc, không nghiêng thân hoặc gù lưng; dừng nếu đau vai hay lưng dưới."
  },
  {
    key: "incline-press", name: "Incline Press", muscle: "Ngực trên / Vai trước / Tay sau", equipment: "Tạ đòn / Ghế dốc",
    level: "Intermediate", file: "Incline_press_-_exercise_demonstration_video.webm",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Incline_press_-_exercise_demonstration_video.webm",
    licenseName: "CC BY 3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0/",
    attribution: "FitnessScape, Wikimedia Commons, CC BY 3.0",
    description: "Đẩy tạ trên ghế dốc, tập trung vào ngực trên và vai trước.",
    instructions: "Nằm trên ghế dốc, giữ thanh tạ rộng hơn vai, hạ thanh về vùng ngực trên rồi đẩy lên có kiểm soát. Không khóa cứng khuỷu tay.",
    safetyNotes: "Dùng mức tạ phù hợp và có người hỗ trợ khi cần; dừng nếu đau vai hoặc cổ tay."
  }
];

function norm(value) {
  return String(value || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}
function cap(value) {
  value = String(value || "Beginner");
  return value.charAt(0).toUpperCase() + value.slice(1);
}
function safetyText(joints) {
  const translated = (joints || []).map(function (joint) { return jointVi[joint] || joint; }).join(", ");
  return "Ưu tiên kỹ thuật và kiểm soát chuyển động; dừng nếu xuất hiện đau. " +
    (translated ? "Nhóm khớp cần chú ý theo metadata nguồn: " + translated + "." : "");
}
function validSignature(buffer, extension) {
  if (extension === ".mp4") return buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp";
  if (extension === ".webm") return buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  return false;
}

async function main() {
  const sourceJson = JSON.parse(fs.readFileSync(path.join(ROOT, "exercises.json"), "utf8"));
  const sources = sourceJson.map(function (item) {
    return {
      key: item.slug,
      name: item.name,
      muscle: muscleVi[item.primaryMuscle] || item.primaryMuscle,
      equipment: item.equipment.map(function (v) { return equipmentVi[v] || v; }).join(", "),
      level: cap(item.level),
      joints: item.jointStress || [],
      cues: item.cues || [],
      file: path.join(ROOT, "repdb", item.slug + ".mp4"),
      originalName: item.slug + ".mp4",
      sourceName: "Workout Free Videos (namnq)",
      sourceUrl: "https://github.com/namnq/workout-free-videos/tree/v2.0.0",
      licenseName: "CC0 1.0 Universal",
      licenseUrl: "https://github.com/namnq/workout-free-videos/blob/v2.0.0/LICENSE",
      attribution: "CC0 1.0; không bắt buộc ghi công, lưu nguồn để truy xuất.",
      expectedBytes: item.video.bytes,
      expectedSha256: item.video.sha256,
      description: "Bài tập " + (viNames[item.slug] || item.name) + " tập trung vào nhóm cơ " +
        (muscleVi[item.primaryMuscle] || item.primaryMuscle) + ". Video đính kèm minh họa động tác.",
      instructions: "Hướng dẫn tham khảo từ nguồn (tiếng Anh):\n" + item.cues.join("\n"),
      safetyNotes: safetyText(item.jointStress || []),
      extension: ".mp4"
    };
  });

  commons.forEach(function (item) {
    sources.push({
      key: item.key, name: item.name, muscle: item.muscle, equipment: item.equipment,
      level: item.level, joints: [], cues: [], file: path.join(ROOT, "commons", item.file),
      originalName: item.file, sourceName: "Wikimedia Commons", sourceUrl: item.sourceUrl,
      licenseName: item.licenseName, licenseUrl: item.licenseUrl, attribution: item.attribution,
      description: item.description, instructions: item.instructions, safetyNotes: item.safetyNotes,
      extension: ".webm"
    });
  });

  const ymoveReadme = fs.readFileSync(path.join(ROOT, "ymove", "README.md"), "utf8");
  const ymoveLines = ymoveReadme.split(/\r?\n/);
  for (const line of ymoveLines) {
    const match = line.match(/^\|\s*\[([^\]]+\.mp4)\]\([^)]+\)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|/);
    if (!match) continue;
    const file = match[1].trim();
    const name = match[2].trim();
    const muscle = match[3].trim();
    const equipment = match[4].trim();
    const slug = file.replace(/\.mp4$/i, "");
    const newInfo = ymoveNewInfo[slug] || null;
    sources.push({
      key: slug,
      name: name,
      muscle: newInfo ? newInfo.muscle : muscle,
      equipment: newInfo ? newInfo.equipment : equipment,
      level: newInfo ? newInfo.level : "Intermediate",
      joints: [],
      cues: [],
      file: path.join(ROOT, "ymove", file),
      originalName: file,
      sourceName: "Your Move (YMove)",
      sourceUrl: "https://ymove.app/free-exercise-videos",
      licenseName: "YMove Free Exercise Videos - free commercial use; attribution required; no standalone redistribution",
      licenseUrl: "https://ymove.app/free-exercise-videos",
      attribution: "Exercise video by Your Move",
      description: newInfo ? newInfo.description : "Video minh họa bài tập " + name + " theo hướng dẫn từ Your Move.",
      instructions: newInfo ? newInfo.instructions : "Thực hiện theo video minh họa, giữ tư thế ổn định và kiểm soát toàn bộ biên độ chuyển động.",
      safetyNotes: newInfo ? newInfo.safetyNotes : "Chọn mức tải phù hợp, không dùng quán tính và dừng nếu xuất hiện đau.",
      extension: ".mp4"
    });
  }

  const existing = await prisma.exercise.findMany({
    where: { isActive: true },
    include: { media: { where: { type: "VIDEO" } } }
  });
  const planned = [];
  const skipped = [];
  const videoCounts = new Map(existing.map(function (e) { return [e.id, e.media.length]; }));
  const usedNewNames = new Set(existing.map(function (e) { return norm(e.name); }));
  const importedMediaKeys = new Set(existing.flatMap(function (e) {
    return e.media.map(function (media) { return (media.sourceName || "") + "::" + (media.originalName || ""); });
  }));

  for (const source of sources) {
    const sourceMediaKey = source.sourceName + "::" + source.originalName;
    if (importedMediaKeys.has(sourceMediaKey)) {
      skipped.push({ source: source.name, reason: "ALREADY_IMPORTED" });
      continue;
    }
    let matches = existing.filter(function (e) { return norm(e.name) === norm(source.name); });
    const aliasName = aliases[source.key] || ymoveAliases[source.key];
    if (!matches.length && aliasName) {
      matches = existing.filter(function (e) { return norm(e.name) === norm(aliasName); });
    }
    if (!matches.length) {
      matches = existing.filter(function (e) { return norm(e.name).includes(norm(source.name)); });
    }
    if (matches.length > 1) {
      skipped.push({ source: source.name, reason: "MULTIPLE_EXISTING_MATCHES" });
      continue;
    }

    let target = matches[0] || null;
    let createExercise = false;
    if (!target) {
      const translatedName = viNames[source.key] || (ymoveNewInfo[source.key] && ymoveNewInfo[source.key].viName) || source.name;
      const candidateName = translatedName + " (" + source.name + ")";
      if (usedNewNames.has(norm(candidateName))) {
        skipped.push({ source: source.name, reason: "DUPLICATE_CANDIDATE_NAME" });
        continue;
      }
      target = { id: null, name: candidateName, media: [] };
      createExercise = true;
      usedNewNames.add(norm(candidateName));
    }

    const currentVideos = target.id ? (videoCounts.get(target.id) || 0) : 0;
    if (currentVideos >= 2) {
      skipped.push({ source: source.name, reason: "VIDEO_LIMIT_REACHED", exercise: target.name });
      continue;
    }

    const buffer = await fsp.readFile(source.file);
    if (!validSignature(buffer, source.extension)) {
      skipped.push({ source: source.name, reason: "INVALID_FILE_SIGNATURE" });
      continue;
    }
    const sha = crypto.createHash("sha256").update(buffer).digest("hex");
    if (source.expectedBytes && buffer.length !== source.expectedBytes) {
      skipped.push({ source: source.name, reason: "SIZE_MISMATCH" });
      continue;
    }
    if (source.expectedSha256 && sha !== source.expectedSha256) {
      skipped.push({ source: source.name, reason: "SHA256_MISMATCH" });
      continue;
    }

    planned.push({
      source: source,
      target: target,
      createExercise: createExercise,
      storageKey: crypto.randomUUID() + source.extension,
      fileSize: buffer.length,
      buffer: buffer,
      exerciseData: createExercise ? {
        name: target.name,
        muscle: source.muscle,
        equipment: source.equipment || null,
        level: source.level,
        description: source.description,
        instructions: source.instructions,
        safetyNotes: source.safetyNotes
      } : null,
      sortOrder: currentVideos
    });
    if (target.id) videoCounts.set(target.id, currentVideos + 1);
  }

  const summary = {
    totalSources: sources.length,
    wouldCreateExercises: planned.filter(function (p) { return p.createExercise; }).length,
    wouldAttachToExisting: planned.filter(function (p) { return !p.createExercise; }).length,
    wouldAddVideos: planned.length,
    skipped: skipped
  };
  console.log(JSON.stringify(summary, null, 2));

  if (!APPLY) {
    console.log("DRY RUN: không thay đổi PostgreSQL hoặc Docker volume. Dùng --apply sau khi đã backup.");
    return;
  }

  await fsp.mkdir(MEDIA_DIR, { recursive: true });
  const writtenFiles = [];
  try {
    for (const item of planned) {
      const destination = path.join(MEDIA_DIR, item.storageKey);
      await fsp.writeFile(destination, item.buffer, { flag: "wx" });
      writtenFiles.push(destination);
    }

    const result = await prisma.$transaction(async function (tx) {
      let createdExercises = 0;
      let attachedVideos = 0;
      for (const item of planned) {
        let exerciseId = item.target.id;
        if (item.createExercise) {
          const created = await tx.exercise.create({ data: item.exerciseData, select: { id: true } });
          exerciseId = created.id;
          createdExercises += 1;
        }
        const targetCheck = await tx.exercise.findUnique({ where: { id: exerciseId }, select: { id: true, name: true } });
        if (!targetCheck) throw new Error("Target Exercise missing for media " + item.source.name + " (" + exerciseId + ")");
        await tx.exerciseMedia.create({
          data: {
            exerciseId: exerciseId,
            type: "VIDEO",
            url: "/api/exercises/media/" + item.storageKey,
            storageKey: item.storageKey,
            originalName: item.source.originalName,
            mimeType: item.source.extension === ".mp4" ? "video/mp4" : "video/webm",
            fileSize: item.fileSize,
            sortOrder: item.sortOrder,
            sourceType: "UPLOAD",
            rightsStatus: "DECLARED",
            sourceName: item.source.sourceName,
            sourceUrl: item.source.sourceUrl,
            licenseName: item.source.licenseName,
            licenseUrl: item.source.licenseUrl,
            attribution: item.source.attribution,
            uploadedById: null
          }
        });
        attachedVideos += 1;
      }
      return { createdExercises: createdExercises, attachedVideos: attachedVideos };
    });
    console.log(JSON.stringify({ applied: true, createdExercises: result.createdExercises, attachedVideos: result.attachedVideos, filesWritten: writtenFiles.length }, null, 2));
  } catch (error) {
    await Promise.all(writtenFiles.map(function (file) { return fsp.unlink(file).catch(function () {}); }));
    throw error;
  }
}

main().catch(function (error) {
  console.error(error);
  process.exitCode = 1;
}).finally(async function () {
  await prisma.$disconnect();
});
