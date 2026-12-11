import { Bell } from "lucide-react";

export default function NotificationPopover({ items, unreadCount, onSeeAll, norwegian }) {
  return (
    <div className="fixed left-3 right-3 top-[72px] z-50 overflow-hidden rounded-[24px] border border-[#eadfd6] bg-[#fffaf6] shadow-[0_22px_48px_rgba(38,24,16,0.16)] sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+12px)] sm:w-[380px] sm:max-w-[calc(100vw-24px)]">
      <div className="flex items-center justify-between border-b border-[#f0e7df] px-5 py-4">
        <div><p className="text-base font-semibold text-[#1f1f1f]">{norwegian ? "Varsler" : "Notifications"}</p><p className="mt-1 text-xs text-[#8d837a]">{unreadCount} {norwegian ? "uleste varsler" : "unread notifications"}</p></div>
        <button type="button" onClick={onSeeAll} className="rounded-lg px-2 py-2 text-sm font-semibold text-[#c85e2f] hover:bg-[#fff1e8] focus-visible:outline focus-visible:outline-2">{norwegian ? "Se alle" : "See all"}</button>
      </div>
      <div className="max-h-[min(60vh,420px)] space-y-3 overflow-y-auto px-3 py-3">
        {items.length ? items.map((item) => (
          <button key={item.id} type="button" onClick={onSeeAll} className="flex w-full items-start gap-3 rounded-[20px] border border-[#efcdb7] bg-white px-4 py-4 text-left transition hover:border-[#dfb291] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c85e2f]">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] border border-[#f3c4a7] bg-[#fff2e9] text-[#c96532]"><Bell size={20} /></span>
            <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold text-[#272727]">{item.title || (norwegian ? "Varsel" : "Notification")}</span><span className="mt-1 block break-words text-[13px] leading-5 text-[#6f6258]">{item.message}</span>{item.createdAt && !Number.isNaN(new Date(item.createdAt).getTime()) ? <time className="mt-2 block text-xs text-[#9a9189]" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString(norwegian ? "nb-NO" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}</time> : null}</span>
            {!item.isRead ? <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#de6f3a]" /> : null}
          </button>
        )) : <p className="rounded-[20px] border border-dashed border-[#eadfd6] bg-white px-4 py-10 text-center text-sm text-[#8d837a]">{norwegian ? "Ingen varsler ennå." : "No notifications yet."}</p>}
      </div>
    </div>
  );
}
