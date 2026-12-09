"use client";

import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader, type IScannerControls } from "@zxing/browser";
import { Camera, CameraOff, CheckCircle2, Loader2, RefreshCw, ScanLine } from "lucide-react";

type Props = { onDetected: (value: string) => Promise<void> };

export function CheckinQrScanner({ onDetected }: Props) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const controlsRef = useRef<IScannerControls | null>(null);
    const mountedRef = useRef(false);
    const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
    const [deviceId, setDeviceId] = useState("");
    const [scanning, setScanning] = useState(false);
    const [starting, setStarting] = useState(false);
    const [error, setError] = useState("");

    const stop = () => {
        controlsRef.current?.stop();
        controlsRef.current = null;
        setScanning(false);
    };

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            controlsRef.current?.stop();
            controlsRef.current = null;
        };
    }, []);

    async function start(selectedDeviceId = deviceId) {
        if (!videoRef.current || starting) return;
        setStarting(true);
        setError("");
        try {
            if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
                throw new Error("Trình duyệt chỉ cho phép dùng camera trên HTTPS hoặc localhost. Hãy mở website bằng địa chỉ HTTPS.");
            }
            // Request permission first so mobile browsers reveal camera labels;
            // this lets us reliably prefer the rear camera when available.
            const permissionStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
            permissionStream.getTracks().forEach((track) => track.stop());
            if (!mountedRef.current) return;
            const reader = new BrowserMultiFormatReader();
            const available = await BrowserMultiFormatReader.listVideoInputDevices();
            setDevices(available);
            if (!available.length) throw new Error("Thiết bị không tìm thấy camera. Bạn có thể nhập mã hội viên thủ công.");
            const preferred = available.find((item) => /back|rear|environment|sau/i.test(item.label));
            const selected = selectedDeviceId || preferred?.deviceId || available[available.length - 1].deviceId;
            setDeviceId(selected);
            setScanning(true);
            const controls = await reader.decodeFromVideoDevice(selected, videoRef.current, (result) => {
                if (!result) return;
                const value = result.getText().trim();
                stop();
                void onDetected(value);
            });
            if (!mountedRef.current) {
                controls.stop();
                return;
            }
            controlsRef.current = controls;
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Không thể khởi động camera.");
            stop();
        } finally {
            setStarting(false);
        }
    }

    return (
        <section className="card min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] p-4 sm:p-5">
                <div className="flex items-center gap-2">
                    <ScanLine className="text-[var(--primary)]" size={20} />
                    <div>
                        <h2 className="font-bold">Quét QR hội viên</h2>
                        <p className="text-xs text-[var(--muted)]">Dùng camera laptop hoặc camera sau điện thoại</p>
                    </div>
                </div>
                <span className="badge badge-neutral">Staff / Admin</span>
            </div>
            <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(220px,.75fr)]">
                <div className="min-w-0">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-950 sm:aspect-video">
                        <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
                        {!scanning && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/90 px-5 text-center text-white">
                                <CameraOff size={36} className="opacity-80" />
                                <p className="text-sm text-white/75">Bật camera và đưa mã QR hội viên vào khung hình.</p>
                                <button type="button" onClick={() => void start()} disabled={starting} className="btn btn-primary min-h-11">
                                    {starting ? <Loader2 size={17} className="animate-spin" /> : <Camera size={17} />}
                                    {starting ? "Đang mở camera..." : "Bật camera"}
                                </button>
                            </div>
                        )}
                        {scanning && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><div className="h-2/3 w-2/3 rounded-2xl border-2 border-emerald-400 shadow-[0_0_0_999px_rgba(0,0,0,.18)]" /></div>}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        {devices.length > 1 && (
                            <select aria-label="Chọn camera" className="field min-w-0 flex-1" value={deviceId} onChange={(event) => { const next = event.target.value; stop(); setDeviceId(next); void start(next); }}>
                                {devices.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Camera ${index + 1}`}</option>)}
                            </select>
                        )}
                        {scanning && <button type="button" className="btn btn-secondary min-h-11" onClick={stop}><CameraOff size={16} /> Tắt camera</button>}
                        {!scanning && devices.length > 0 && <button type="button" className="btn btn-secondary min-h-11" onClick={() => void start()}><RefreshCw size={16} /> Quét lại</button>}
                    </div>
                    {error && <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
                </div>
                <div className="flex flex-col justify-center gap-3 rounded-2xl bg-[var(--surface-subtle)] p-4">
                    <div className="flex items-center gap-2 font-semibold"><CheckCircle2 size={18} /> Hướng dẫn sử dụng</div>
                    <ol className="list-decimal space-y-2 pl-5 text-sm text-[var(--muted)]">
                        <li>Hội viên mở mã QR trong tài khoản Member.</li>
                        <li>Staff bật camera và hướng mã QR vào khung quét.</li>
                        <li>Hệ thống xác minh gói tập rồi ghi nhận lượt vào.</li>
                    </ol>
                    <p className="text-xs text-[var(--muted)]">Camera trên trình duyệt điện thoại cần quyền truy cập và website HTTPS (localhost được trình duyệt xem là ngữ cảnh an toàn).</p>
                </div>
            </div>
        </section>
    );
}