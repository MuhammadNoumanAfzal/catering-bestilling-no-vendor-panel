import NotificationSection from "../components/NotificationSection";
import NotificationDetailModal from "../components/NotificationDetailModal";
import NotificationsToolbar from "../components/NotificationsToolbar";
import {
  notificationFilterOptions,
  notificationTabs,
} from "../data/notificationsData";
import useNotificationsPageState from "../hooks/useNotificationsPageState";
import { useTranslation } from "react-i18next";

export default function NotificationsPage() {
  const { t } = useTranslation();
  const {
    activeTab,
    customRange,
    filterLabel,
    handleCloseModal,
    handleArchive,
    archivingId,
    handleCustomRangeChange,
    handleLoadMore,
    handleMarkAllRead,
    handleOpenNotification,
    handleSelectFilter,
    isDetailLoading,
    isFilterOpen,
    isLoading,
    isLoadingMore,
    isMarkingAllRead,
    notificationsCount,
    pageInfo,
    sections,
    selectedFilter,
    selectedNotification,
    setActiveTab,
    setIsFilterOpen,
    totalCount,
    unreadCount,
  } = useNotificationsPageState();

  return (
    <section className="w-full space-y-6">
      <header>
        <div className="flex items-start justify-between gap-4 max-[760px]:flex-col">
          <div>
            <h1 className="type-h2 m-0 text-[#1c1510]">{t("notifications.title", { defaultValue: "Notifications" })}</h1>
            <p className="type-para mt-1 max-w-2xl text-[#8b7f74]">
              {t("notifications.subtitle", { defaultValue: "Track important operational updates and customer activity in real time." })}
            </p>
          </div>

        </div>
      </header>

      <section className="rounded-[24px] border border-[#ddd4cb] bg-[linear-gradient(180deg,#fffdfb_0%,#ffffff_100%)] p-4 shadow-[0_18px_40px_rgba(28,28,28,0.07)] md:rounded-[28px] md:p-6">
      <NotificationsToolbar
        activeTab={activeTab}
        customRange={customRange}
        filterLabel={filterLabel}
        filterOptions={notificationFilterOptions}
        isFilterOpen={isFilterOpen}
        isMarkingAllRead={isMarkingAllRead}
        onCustomRangeChange={handleCustomRangeChange}
        onFilterToggle={() => setIsFilterOpen((currentValue) => !currentValue)}
        onMarkAllRead={handleMarkAllRead}
        onSelectFilter={handleSelectFilter}
        onTabChange={setActiveTab}
        selectedFilter={selectedFilter}
        setIsFilterOpen={setIsFilterOpen}
        tabs={notificationTabs}
        unreadCount={unreadCount}
      />

      <div className="mt-4 flex flex-col gap-4">
        {isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="rounded-[18px] border border-[#eadfd6] bg-white p-4 shadow-[0_8px_24px_rgba(45,31,20,0.04)]"
              >
                <div className="h-5 w-32 animate-pulse rounded bg-[#eadfd6]" />
                <div className="mt-3 space-y-3">
                  <div className="h-20 animate-pulse rounded bg-[#f4ede7]" />
                  <div className="h-20 animate-pulse rounded bg-[#f4ede7]" />
                </div>
              </div>
            ))}
          </div>
        ) : sections.length ? (
          sections.map((section, sectionIndex) => {
            const startIndex = sections
              .slice(0, sectionIndex)
              .reduce((total, currentSection) => total + currentSection.items.length, 0);

            return (
              <NotificationSection
                key={section.id}
                onArchive={handleArchive}
                archivingId={archivingId}
                items={section.items}
                label={section.label}
                onOpen={handleOpenNotification}
                startIndex={startIndex}
              />
            );
          })
        ) : (
          <div className="rounded-[20px] border border-dashed border-[#ded3ca] bg-[linear-gradient(180deg,#fffdfb_0%,#ffffff_100%)] px-6 py-12 text-center shadow-[0_10px_24px_rgba(45,31,20,0.03)]">
            <h2 className="text-[20px] font-semibold text-[#241c17]">
              {t("notifications.noNotifications", { defaultValue: "No notifications yet" })}
            </h2>
            <p className="mt-2 text-[14px] text-[#7e7268]">
              {t("notifications.noNotificationsDescription", { defaultValue: "Try another filter or check back when new order and review activity comes in." })}
            </p>
          </div>
        )}
      </div>

      {pageInfo.hasNextPage ? (
        <div className="mt-5 flex justify-center">
          <button
            className="type-subpara rounded-[9px] border border-[#ddcfc4] bg-white px-4 py-[10px] text-[#332821] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isLoadingMore}
            onClick={handleLoadMore}
            type="button"
          >
            {isLoadingMore ? t("notifications.loading", { defaultValue: "Loading…" }) : t("notifications.loadMore", { defaultValue: "Load More" })}
          </button>
        </div>
      ) : null}
      </section>

      <NotificationDetailModal
        isLoading={isDetailLoading}
        notification={selectedNotification}
        onClose={handleCloseModal}
      />
    </section>
  );
}
