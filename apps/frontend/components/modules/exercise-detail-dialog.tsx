import { Image as ImageIcon, PlayCircle, ShieldCheck, X } from "lucide-react";

export type ExerciseMediaItem = {
    id: string;
    type: "IMAGE" | "VIDEO";
    url: string;
    originalName: string;
    mimeType: string;
    fileSize: number;
    sortOrder: number;
};

export type ExerciseDetail = {
    id: string;
    name: string;
    muscle: string;
    equipment: string;
    level: string;
    description: string;
    instructions?: string | null;
    safetyNotes?: string | null;
    media?: ExerciseMediaItem[];
};

export function ExerciseDetailDialog({
    exercise,
    onClose,
}: {
    exercise: ExerciseDetail;
    onClose: () => void;
}) {
    const images = exercise.media?.filter((item) => item.type === "IMAGE") ?? [];
    const videos = exercise.media?.filter((item) => item.type === "VIDEO") ?? [];

    return (
        <div
            className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/60 p-4"
            onMouseDown={(event) => event.target === event.currentTarget && onClose()}
        >
            <section className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl md:p-7">
                <div className="mb-5 flex items-start justify-between gap-4">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">Chi tiết bài tập</p>
                        <h2 className="mt-1 text-2xl font-bold text-slate-900">{exercise.name}</h2>
                        <div className="mt-2 flex flex-wrap gap-2 text-xs">
                            <span className="rounded-full bg-slate-100 px-3 py-1">Nhóm cơ: {exercise.muscle}</span>
                            <span className="rounded-full bg-slate-100 px-3 py-1">Thiết bị: {exercise.equipment || "Không yêu cầu"}</span>
                            <span className="rounded-full bg-slate-100 px-3 py-1">Trình độ: {exercise.level}</span>
                        </div>
                    </div>
                    <button type="button" className="btn btn-secondary !p-2" onClick={onClose} aria-label="Đóng chi tiết">
                        <X size={18} />
                    </button>
                </div>

                {exercise.description && (
                    <section className="mb-5">
                        <h3 className="mb-2 font-semibold text-slate-900">Mô tả</h3>
                        <p className="whitespace-pre-line text-sm leading-6 text-slate-600">{exercise.description}</p>
                    </section>
                )}

                <section className="mb-5">
                    <h3 className="mb-3 flex items-center gap-2 font-semibold text-slate-900"><ImageIcon size={17} /> Hình ảnh minh họa</h3>
                    {images.length ? (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {images.map((item) => (
                                <figure key={item.id} className="overflow-hidden rounded-xl border border-slate-200">
                                    <img src={item.url} alt={exercise.name} className="aspect-video w-full object-cover" />
                                    <figcaption className="truncate px-3 py-2 text-xs text-slate-500">{item.originalName}</figcaption>
                                </figure>
                            ))}
                        </div>
                    ) : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Chưa có hình ảnh minh họa.</p>}
                </section>

                <section className="mb-5">
                    <h3 className="mb-3 flex items-center gap-2 font-semibold text-slate-900"><PlayCircle size={17} /> Video hướng dẫn</h3>
                    {videos.length ? (
                        <div className="grid gap-4 md:grid-cols-2">
                            {videos.map((item) => (
                                <div key={item.id} className="overflow-hidden rounded-xl border border-slate-200">
                                    <video controls preload="metadata" className="aspect-video w-full bg-black" src={item.url} />
                                    <p className="truncate px-3 py-2 text-xs text-slate-500">{item.originalName}</p>
                                </div>
                            ))}
                        </div>
                    ) : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Chưa có video hướng dẫn.</p>}
                </section>

                {exercise.instructions && (
                    <section className="mb-5">
                        <h3 className="mb-2 font-semibold text-slate-900">Các bước thực hiện</h3>
                        <p className="whitespace-pre-line text-sm leading-7 text-slate-600">{exercise.instructions}</p>
                    </section>
                )}

                {exercise.safetyNotes && (
                    <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                        <h3 className="mb-2 flex items-center gap-2 font-semibold text-amber-900"><ShieldCheck size={17} /> Lưu ý an toàn</h3>
                        <p className="whitespace-pre-line text-sm leading-6 text-amber-800">{exercise.safetyNotes}</p>
                    </section>
                )}
            </section>
        </div>
    );
}