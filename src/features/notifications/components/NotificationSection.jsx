import { useTranslation } from "react-i18next";
import { translateNotificationText } from "../notificationTranslations";
import NotificationItem from "./NotificationItem";

export default function NotificationSection({ label, items, onOpen, onArchive, archivingId, startIndex = 0 }) {
  const { t } = useTranslation();
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-[#9a8f84]">{translateNotificationText(label)}</h2>
        <span className="text-xs text-[#b0a49a]">
          {items.length}
        </span>
      </div>

      <div className="flex flex-col gap-3">
        {items.map((notification, index) => (
          <div key={notification.id}>
          <NotificationItem
            notification={notification}
            onOpen={onOpen}
            sequenceNumber={startIndex + index + 1}
          />
          <div className="mt-1 flex justify-end"><button type="button" disabled={Boolean(archivingId)} onClick={() => onArchive(notification)} className="rounded-full border border-[#eadfd6] px-3 py-1 text-xs text-[#75675c] disabled:opacity-50">{t(notification.isArchived ? "notifications.restoreAction" : "notifications.archiveAction")}</button></div>
          </div>
        ))}
      </div>
    </section>
  );
}
