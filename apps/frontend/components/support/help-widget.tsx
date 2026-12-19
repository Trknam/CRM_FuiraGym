"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpen, CircleHelp, MessageCircle, Send, X, Search, CheckCircle2, Phone, ArrowUpRight } from "lucide-react";
import { useAuth } from "@/components/auth/auth-context";

type Conversation = { id: string; subject: string; category: string; status: string; member?: { fullName: string; memberCode: string }; assignedTo?: { fullName: string } | null; messages?: { body: string; createdAt: string; senderId: string }[] };
type Message = { id: string; body: string; createdAt: string; sender: { id: string; fullName: string; role: string } };
type CenterContact = { name: string; phone: string | null; email: string | null };

const faqs = [
  { category: "Gói tập & thanh toán", question: "Làm thế nào để đăng ký gói tập?", answer: "Mở mục Gói tập, chọn gói muốn đăng ký và gửi yêu cầu tư vấn. Nhân viên sẽ trao đổi với bạn trong khung chat hỗ trợ." },
  { category: "Gói tập & thanh toán", question: "Tôi kiểm tra lịch sử thanh toán ở đâu?", answer: "Trong khu vực hội viên, mở mục Lịch sử thanh toán để xem các giao dịch và trạng thái thanh toán." },
  { category: "Tài khoản", question: "Tôi muốn cập nhật thông tin cá nhân?", answer: "Mở Hồ sơ cá nhân trong khu vực hội viên. Một số thông tin cần nhân viên xác minh trước khi thay đổi." },
  { category: "Lịch tập & PT", question: "Làm sao xem lịch tập với huấn luyện viên?", answer: "Mở mục Lịch tập để xem các buổi đã được nhân viên hoặc huấn luyện viên sắp xếp." },
  { category: "Check-in", question: "Tôi không quét được mã QR?", answer: "Kiểm tra quyền camera và thử lại. Nếu vẫn lỗi, gửi tin nhắn hỗ trợ kèm mô tả thiết bị và thời điểm gặp lỗi." },
];
const statusLabels: Record<string, string> = { OPEN: "Mới", WAITING: "Chờ phản hồi", IN_PROGRESS: "Đang xử lý", RESOLVED: "Đã giải quyết", CLOSED: "Đã đóng" };

export function HelpWidget() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"home" | "faq" | "chat">("home");
  const [query, setQuery] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("GENERAL");
  const [newMessage, setNewMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [centerContact, setCenterContact] = useState<CenterContact | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    fetch("/api/support/contact", { credentials: "include", cache: "no-store" })
      .then(async (response) => { if (!response.ok) throw new Error("Không thể tải hotline trung tâm."); return response.json(); })
      .then((payload) => { if (active) setCenterContact(payload.data ?? null); })
      .catch(() => { if (active) setCenterContact(null); });
    return () => { active = false; };
  }, [user?.id]);

  const loadConversations = useCallback(async () => {
    const response = await fetch("/api/support/conversations", { credentials: "include", cache: "no-store" });
    if (!response.ok) throw new Error("Không thể tải danh sách hội thoại.");
    const payload = await response.json();
    setConversations(payload.data ?? []);
  }, []);

  const loadMessages = useCallback(async (id: string) => {
    const response = await fetch(`/api/support/conversations/${encodeURIComponent(id)}/messages`, { credentials: "include", cache: "no-store" });
    if (!response.ok) throw new Error("Không thể tải tin nhắn.");
    const payload = await response.json();
    setMessages(payload.data ?? []);
  }, []);

  useEffect(() => {
    if (!open || tab !== "chat") return;
    let active = true;
    const refresh = async () => { try { await loadConversations(); if (selected) await loadMessages(selected); } catch (e) { if (active) setError(e instanceof Error ? e.message : "Lỗi tải chat."); } };
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 4000);
    return () => { active = false; window.clearInterval(timer); };
  }, [open, tab, selected, loadConversations, loadMessages]);

  async function createConversation(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/support/conversations", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject, category, message: newMessage }) });
      const payload = await response.json(); if (!response.ok) throw new Error(payload.message ?? "Không thể gửi yêu cầu.");
      setSubject(""); setNewMessage(""); await loadConversations(); setSelected(payload.data.id);
    } catch (e) { setError(e instanceof Error ? e.message : "Không thể gửi yêu cầu."); }
    finally { setBusy(false); }
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault(); if (!selected || !draft.trim()) return; setBusy(true); setError("");
    try {
      const response = await fetch(`/api/support/conversations/${encodeURIComponent(selected)}/messages`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: draft }) });
      const payload = await response.json(); if (!response.ok) throw new Error(payload.message ?? "Không thể gửi tin nhắn.");
      setDraft(""); await loadMessages(selected); await loadConversations();
    } catch (e) { setError(e instanceof Error ? e.message : "Không thể gửi tin nhắn."); }
    finally { setBusy(false); }
  }

  async function updateConversation(data: Record<string, unknown>) {
    if (!selected) return; setBusy(true);
    try { const response = await fetch(`/api/support/conversations/${encodeURIComponent(selected)}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }); const payload = await response.json(); if (!response.ok) throw new Error(payload.message); await loadConversations(); }
    catch (e) { setError(e instanceof Error ? e.message : "Không thể cập nhật hội thoại."); }
    finally { setBusy(false); }
  }

  if (!user?.id) return null;
  const isMember = user.role === "MEMBER";
  const filteredFaqs = faqs.filter((item) => `${item.question} ${item.answer} ${item.category}`.toLowerCase().includes(query.toLowerCase()));
  const activeConversation = conversations.find((item) => item.id === selected);

  return <>
    <button type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? "Đóng trung tâm trợ giúp" : "Mở trung tâm trợ giúp"} aria-expanded={open} className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-3 z-[70] flex h-11 w-11 items-center justify-center rounded-full bg-[#1769e0] text-white shadow-lg transition hover:bg-[#1259c4] md:bottom-4 md:right-6 md:h-12 md:w-auto md:gap-2 md:rounded-xl md:px-4 md:text-sm md:font-semibold">
      {open ? <X size={19} /> : <CircleHelp size={20} />}<span className="hidden md:inline">{open ? "Đóng" : "Trợ giúp"}</span>
    </button>
    {open && <section aria-label="Trung tâm trợ giúp" className="support-panel-enter fixed bottom-[calc(5rem+env(safe-area-inset-bottom)+.75rem)] right-2 z-[70] flex h-[min(68dvh,560px)] w-[calc(100vw-1rem)] max-w-[380px] flex-col overflow-hidden rounded-2xl border border-[#e5eaf2] bg-white shadow-2xl md:bottom-20 md:right-6 md:h-[min(680px,calc(100dvh-7rem))] md:w-[min(420px,calc(100vw-3rem))]">
      <header className="shrink-0 bg-[#1769e0] p-3 text-white sm:p-4"><div className="flex items-center justify-between"><div><p className="text-[11px] text-blue-100">FuiraGym · Support</p><h2 className="text-base font-bold sm:text-lg">Trung tâm hỗ trợ</h2></div><button onClick={() => setOpen(false)} aria-label="Đóng" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/15"><X size={19}/></button></div><p className="mt-1 text-[11px] text-blue-100 sm:text-xs">Tìm hướng dẫn hoặc nhắn tin với đội ngũ hỗ trợ.</p></header>
      <nav className="grid grid-cols-3 border-b border-slate-200 text-sm"><button onClick={() => setTab("home")} className={`p-3 ${tab === "home" ? "border-b-2 border-blue-600 font-semibold text-blue-700" : "text-slate-500"}`}>Trang chủ</button><button onClick={() => setTab("faq")} className={`p-3 ${tab === "faq" ? "border-b-2 border-blue-600 font-semibold text-blue-700" : "text-slate-500"}`}>FAQ</button><button onClick={() => setTab("chat")} className={`p-3 ${tab === "chat" ? "border-b-2 border-blue-600 font-semibold text-blue-700" : "text-slate-500"}`}>Web Chat</button></nav>
      {error && <p role="alert" className="mx-4 mt-3 rounded-lg bg-red-50 p-2 text-xs text-red-700">{error}</p>}
      {tab === "home" && <div className="flex-1 space-y-3 overflow-y-auto p-3 sm:p-4"><h3 className="text-lg font-bold text-slate-900">Bạn cần hỗ trợ gì?</h3><button onClick={() => setTab("faq")} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left hover:bg-slate-50"><BookOpen className="shrink-0 text-blue-600"/><span><b className="block text-sm">Tìm câu trả lời</b><small className="text-slate-500">Hướng dẫn và câu hỏi thường gặp</small></span></button><button onClick={() => setTab("chat")} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left hover:bg-slate-50"><MessageCircle className="shrink-0 text-blue-600"/><span><b className="block text-sm">{isMember ? "Trò chuyện với Staff" : "Hộp thư hỗ trợ"}</b><small className="text-slate-500">Gửi tin nhắn và theo dõi phản hồi trên web</small></span></button><div className="rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-900">Tin nhắn được lưu trong hệ thống. Nếu nhân viên chưa trực tuyến, họ sẽ phản hồi khi tiếp nhận yêu cầu.</div><div className="rounded-xl border border-slate-200 p-3"><div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Phone size={16} className="text-blue-600"/> Hotline {centerContact?.name ? `· ${centerContact.name}` : "phòng gym"}</div>{centerContact?.phone ? <a href={`tel:${centerContact.phone.replace(/[^\d+]/g, "")}`} className="mt-2 inline-flex items-center gap-1 text-base font-bold text-blue-700">{centerContact.phone}<ArrowUpRight size={14}/></a> : <p className="mt-2 text-xs text-slate-500">Trung tâm chưa cập nhật số hotline.</p>}{centerContact?.email && <p className="mt-1 break-all text-xs text-slate-500">{centerContact.email}</p>}</div></div>}
      {tab === "faq" && <div className="flex-1 overflow-y-auto p-4"><label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3"><Search size={16} className="text-slate-400"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm nội dung hỗ trợ..." className="h-10 w-full text-sm outline-none"/></label><div className="mt-3 space-y-3">{filteredFaqs.map((item) => <details key={item.question} className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-semibold text-slate-800">{item.question}</summary><p className="mt-2 text-sm leading-6 text-slate-600">{item.answer}</p><small className="mt-2 block text-xs text-slate-400">{item.category}</small></details>)}{!filteredFaqs.length && <p className="py-6 text-center text-sm text-slate-500">Không tìm thấy câu trả lời phù hợp.</p>}</div></div>}
      {tab === "chat" && <div className="flex min-h-0 flex-1 flex-col">
        {!selected ? <div className="flex-1 overflow-y-auto p-4"><h3 className="font-semibold text-slate-900">{isMember ? "Bắt đầu yêu cầu hỗ trợ" : "Hội thoại cần xử lý"}</h3>{isMember && <form onSubmit={createConversation} className="mt-3 space-y-2 rounded-xl border border-slate-200 p-3"><input required maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Tiêu đề cần hỗ trợ" className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"/><select value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"><option value="GENERAL">Hỗ trợ chung</option><option value="PACKAGE">Gói tập</option><option value="PAYMENT">Thanh toán</option><option value="MEMBERSHIP">Hội viên</option><option value="TRAINING">Lịch tập / PT</option><option value="ACCOUNT">Tài khoản</option></select><textarea required maxLength={4000} rows={3} value={newMessage} onChange={(e) => setNewMessage(e.target.value)} placeholder="Mô tả vấn đề của bạn..." className="w-full rounded-lg border border-slate-200 p-3 text-sm"/><button disabled={busy} className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-semibold text-white disabled:opacity-50"><Send size={15}/>Gửi yêu cầu hỗ trợ</button></form>}<div className="mt-4 space-y-2">{conversations.map((item) => <button key={item.id} onClick={() => { setSelected(item.id); void loadMessages(item.id); }} className="w-full rounded-xl border border-slate-200 p-3 text-left hover:bg-slate-50"><div className="flex items-center justify-between gap-2"><b className="truncate text-sm">{isMember ? item.subject : item.member?.fullName}</b><span className="shrink-0 rounded-full bg-blue-50 px-2 py-1 text-[10px] text-blue-700">{statusLabels[item.status] ?? item.status}</span></div>{!isMember && <p className="mt-1 text-[11px] font-medium text-slate-500">Mã hội viên: {item.member?.memberCode ?? "—"} · Phụ trách: {item.assignedTo?.fullName ?? "Chưa phân công"}</p>}<p className="mt-1 truncate text-xs text-slate-500">{item.subject} · {item.messages?.[0]?.body ?? "Chưa có tin nhắn"}</p></button>)}{!conversations.length && <p className="py-5 text-center text-xs text-slate-500">Chưa có hội thoại nào.</p>}</div></div> : <><div className="flex items-center justify-between border-b border-slate-100 p-3"><button onClick={() => setSelected("")} className="text-xs font-semibold text-blue-700">← Danh sách</button><div className="text-right"><b className="block max-w-48 truncate text-xs">{activeConversation?.subject}</b><small className="text-slate-500">{statusLabels[activeConversation?.status ?? ""]}</small></div></div><div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3">{messages.map((message) => <div key={message.id} className={`flex ${message.sender.id === user.id ? "justify-end" : "justify-start"}`}><div className={`max-w-[85%] rounded-2xl px-3 py-2 ${message.sender.id === user.id ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-800"}`}><p className="mb-1 text-[10px] opacity-70">{message.sender.fullName}</p><p className="whitespace-pre-wrap break-words text-sm">{message.body}</p><time className="mt-1 block text-right text-[9px] opacity-60">{new Date(message.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</time></div></div>)}</div>{!isMember && <div className="flex gap-2 border-t border-slate-100 p-2"><button disabled={busy} onClick={() => void updateConversation({ assignToMe: true })} className="rounded-lg border px-2 text-xs">Nhận xử lý</button><select value={activeConversation?.status ?? "OPEN"} onChange={(e) => void updateConversation({ status: e.target.value })} className="min-w-0 flex-1 rounded-lg border px-2 text-xs"><option value="OPEN">Mới</option><option value="WAITING">Chờ phản hồi</option><option value="IN_PROGRESS">Đang xử lý</option><option value="RESOLVED">Đã giải quyết</option><option value="CLOSED">Đã đóng</option></select></div>}<form onSubmit={sendMessage} className="flex items-end gap-2 border-t border-slate-200 p-3"><textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={4000} rows={2} placeholder="Nhập tin nhắn..." className="max-h-24 min-h-10 flex-1 resize-none rounded-xl border border-slate-200 p-2 text-sm outline-none focus:border-blue-400"/><button disabled={busy || !draft.trim() || activeConversation?.status === "CLOSED"} aria-label="Gửi tin nhắn" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-blue-600 text-white disabled:opacity-50"><Send size={16}/></button></form></>}
      </div>}
      <footer className="flex shrink-0 items-center justify-between border-t border-slate-100 px-3 py-2 text-[10px] text-slate-400"><span>Hỗ trợ trực tiếp trên FuiraGym</span><span className="flex items-center gap-1"><CheckCircle2 size={11}/> Lưu lịch sử</span></footer>
    </section>}
  </>;
}