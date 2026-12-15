import { Bell } from "lucide-react";
import { notificationMessage, translateNotificationText, formatNotificationTime } from "../notificationTranslations";
import { useTranslation } from "react-i18next";

export default function NotificationItem({ notification, onOpen, sequenceNumber = null }) {
  const { t } = useTranslation();
  const unread = !notification.isRead;
  return <button type="button" onClick={() => onOpen(notification)} className={`grid w-full gap-3 rounded-[22px] border px-4 py-4 text-left transition hover:border-[#cf6e38] sm:grid-cols-[auto_1fr_auto] sm:items-start ${unread ? "border-[#f0b79e] bg-[linear-gradient(180deg,#fffaf6_0%,#fff3eb_100%)] shadow-[0_8px_24px_rgba(44,29,19,0.05)]" : "border-[#ece3db] bg-white"}`}>
    <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${unread ? "bg-[#ffe8dc] text-[#cf5c2f]" : "bg-[#f6f1eb] text-[#8d7e70]"}`}><Bell size={20} /></span>
    <span className="min-w-0"><span className="block truncate text-sm font-semibold text-[#1f1f1f] sm:text-[15px]">{sequenceNumber ? `${sequenceNumber}. ` : ""}{translateNotificationText(notification.title)}</span><span className="mt-1 block text-sm leading-6 text-[#6a625c]">{notificationMessage(notification)}</span></span>
    <span className="flex items-center justify-between gap-3 sm:flex-col sm:items-end"><span className="text-xs font-medium text-[#978d84]">{formatNotificationTime(notification.time)}</span><span className="rounded-full bg-[#fff2eb] px-2.5 py-1 text-[11px] font-semibold text-[#cf6e38]">{translateNotificationText(notification.actionLabel)}</span>{unread ? <span className="h-2.5 w-2.5 rounded-full bg-[#cf5c2f]" /> : <span className="rounded-full bg-[#f3eee8] px-2.5 py-1 text-[11px] font-semibold text-[#80766d]">{t("notifications.read", { defaultValue: "Read" })}</span>}</span>
  </button>;
}
