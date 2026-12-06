import { Image as ImageIcon, PlayCircle, ShieldCheck, X } from "lucide-react";

export type ExerciseMediaItem = {
    id: string;
    type: "IMAGE" | "VIDEO";
    url: string;
    originalName?: string | null;
    mimeType?: string | null;
    fileSize?: number | null;
    sortOrder: number;
    sourceType?: "UPLOAD" | "EXTERNAL";
    sourceName?: string | null;
    sourceUrl?: string | null;
    licenseName?: string | null;
    licenseUrl?: string | null;
    attribution?: string | null;
    rightsStatus?: "UNVERIFIED" | "DECLARED" | "VERIFIED" | "REJECTED";
    verifiedAt?: string | null;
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
    const isVerified = (item: ExerciseMediaItem) => item.rightsStatus === "DECLARED" || item.rightsStatus === "VERIFIED";
    const rightsMessage = (item: ExerciseMediaItem, label: string) => item.rightsStatus === "REJECTED"
        ? `${label} đã bị Admin từ chối quyền sử dụng.`
        : `${label} đang chờ Admin xác minh quyền sử dụng.`;
    const getVideoEmbedUrl = (rawUrl: string) => {
        try {
            const parsed = new URL(rawUrl);
            if (parsed.protocol !== "https:") return null;
            if (parsed.hostname === "youtu.be") {
                const id = parsed.pathname.split("/").filter(Boolean)[0];
                return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
            }
            if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(parsed.hostname)) {
                const id = parsed.pathname.startsWith("/embed/") ? parsed.pathname.split("/")[2] : parsed.searchParams.get("v");
                return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
            }
            if (parsed.hostname === "player.vimeo.com" && parsed.pathname.startsWith("/video/")) return rawUrl;
            if (parsed.hostname === "vimeo.com") {
                const id = parsed.pathname.split("/").filter(Boolean)[0];
                return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
            }
            return null;
        } catch {
            return null;
        }
    };
    const getDirectVideoUrl = (rawUrl: string) => {
        try {
            const parsed = new URL(rawUrl);
            if (parsed.protocol !== "https:") return null;
            if (parsed.hostname === "commons.wikimedia.org") {
                const filePage = parsed.pathname.match(/^\/wiki\/File:(.+)$/i);
                if (filePage) {
                    const fileName = decodeURIComponent(filePage[1]);
                    if (!/\.(webm|ogv|ogg|mpg|mpeg)$/i.test(fileName)) return null;
                    return `https://commons.wikimedia.org/wiki/Special:Redirect/file/${encodeURIComponent(fileName)}`;
                }
                if (/^\/wiki\/Special:(FilePath|Redirect\/file)\//i.test(parsed.pathname) && /\.(webm|ogv|ogg|mpg|mpeg)(?:$|\/)/i.test(parsed.pathname)) {
                    return rawUrl;
                }
            }
            if (parsed.hostname === "upload.wikimedia.org" && /\.(webm|ogv|ogg|mpg|mpeg)$/i.test(parsed.pathname)) return rawUrl;
            if (/\.(mp4|webm|mov|ogv|ogg|mpg|mpeg)$/i.test(parsed.pathname)) return rawUrl;
            return null;
        } catch {
            return null;
        }
    };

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
                                    {isVerified(item) ? <img src={item.url} alt={exercise.name} loading="lazy" className="aspect-video w-full object-cover" /> : <div className={`flex aspect-video items-center justify-center p-4 text-center text-xs ${item.rightsStatus === "REJECTED" ? "bg-red-50 text-red-700" : "bg-slate-50 text-amber-700"}`}>{rightsMessage(item, "Ảnh")}</div>}
                                    <figcaption className="space-y-1 px-3 py-2 text-xs text-slate-500">
                                        <span className="block truncate">{item.originalName || item.sourceName || "Ảnh minh họa"}</span>
                                        {item.sourceName && <span className="block">Nguồn: {item.sourceName}</span>}
                                        {item.sourceUrl && <a className="block text-indigo-600 underline" href={item.sourceUrl} target="_blank" rel="noopener noreferrer">Mở trang nguồn</a>}
                                        {item.attribution && <span className="block">Ghi công: {item.attribution}</span>}
                                        {item.licenseName && <span className="block">License: {item.licenseName}</span>}
                                        {item.licenseUrl && <a className="block text-indigo-600 underline" href={item.licenseUrl} target="_blank" rel="noopener noreferrer">Xem giấy phép</a>}
                                        {item.rightsStatus && <span className="block">Trạng thái quyền: {item.rightsStatus}</span>}
                                    </figcaption>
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
                                    {isVerified(item) ? (
                                        item.sourceType === "EXTERNAL" && getVideoEmbedUrl(item.url) ? (
                                            <iframe title={`Video hướng dẫn ${exercise.name}`} src={getVideoEmbedUrl(item.url) ?? undefined} className="aspect-video w-full bg-black" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
                                        ) : item.sourceType === "EXTERNAL" ? (
                                            getDirectVideoUrl(item.url) ? <video controls preload="metadata" className="aspect-video w-full bg-black" src={getDirectVideoUrl(item.url) ?? undefined} /> : <div className="flex aspect-video items-center justify-center bg-slate-50 p-4 text-center text-sm text-slate-600">Nguồn video bên ngoài không hỗ trợ nhúng trực tiếp.</div>
                                        ) : (
                                            <video controls preload="metadata" className="aspect-video w-full bg-black" src={item.url} />
                                        )
                                    ) : (
                                        <div className={`flex aspect-video items-center justify-center p-4 text-center text-sm ${item.rightsStatus === "REJECTED" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>{rightsMessage(item, "Video")}</div>
                                    )}
                                    <div className="space-y-1 px-3 py-2 text-xs text-slate-500">
                                        <p className="truncate">{item.originalName || item.sourceName || "Video hướng dẫn"}</p>
                                        {item.sourceName && <p>Nguồn: {item.sourceName}</p>}
                                        {item.sourceUrl && <a className="block text-indigo-600 underline" href={item.sourceUrl} target="_blank" rel="noopener noreferrer">Mở trang nguồn</a>}
                                        {item.attribution && <p>Ghi công: {item.attribution}</p>}
                                        {item.licenseName && <p>License: {item.licenseName}</p>}
                                        {item.licenseUrl && <a className="block text-indigo-600 underline" href={item.licenseUrl} target="_blank" rel="noopener noreferrer">Xem giấy phép</a>}
                                        {item.rightsStatus && <p>Trạng thái quyền: {item.rightsStatus}</p>}
                                        {item.sourceType === "EXTERNAL" && <a className="block text-indigo-600 underline" href={item.url} target="_blank" rel="noopener noreferrer">Mở nguồn gốc</a>}
                                    </div>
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