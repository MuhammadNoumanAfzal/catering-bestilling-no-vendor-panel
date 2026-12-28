import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Clock3, Star, XCircle } from "lucide-react";
import { executeProtectedGraphqlRequest } from "../../../app/api/protectedGraphqlClient";

const VENDOR_STATS_QUERY = `
  query VendorPerformanceStats {
    vendorPerformanceStats {
      windowDays
      totalOrders
      acceptanceRate
      cancellationRate
      onTimeRate
      averageRating
      reviewCount
    }
  }
`;

export default function VendorPerformanceStatsCard() {
  const { i18n } = useTranslation();
  const isNo = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "nb");
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let active = true;
    executeProtectedGraphqlRequest(VENDOR_STATS_QUERY, {})
      .then((data) => {
        if (active && data?.vendorPerformanceStats) {
          setStats(data.vendorPerformanceStats);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!stats) return null;

  const cards = [
    {
      key: "acceptance",
      label: isNo ? "Akseptrate (90 dager)" : "Acceptance rate (90 days)",
      value: `${Number(stats.acceptanceRate ?? 100).toFixed(1)}%`,
      icon: CheckCircle2,
      tone: "text-[#1c7a42] bg-[#eefaf2]",
    },
    {
      key: "cancellation",
      label: isNo ? "Kanselleringsrate (90 dager)" : "Cancellation rate (90 days)",
      value: `${Number(stats.cancellationRate ?? 0).toFixed(1)}%`,
      icon: XCircle,
      tone: "text-[#b4432a] bg-[#fff1ee]",
    },
    {
      key: "ontime",
      label: isNo ? "Punktlighet (90 dager)" : "On-time rate (90 days)",
      value: `${Number(stats.onTimeRate ?? 100).toFixed(1)}%`,
      icon: Clock3,
      tone: "text-[#2c5d99] bg-[#eef4ff]",
    },
    {
      key: "rating",
      label: isNo ? "Snittvurdering (90 dager)" : "Average rating (90 days)",
      value: `${Number(stats.averageRating ?? 0).toFixed(1)} / 5`,
      icon: Star,
      tone: "text-[#b9770e] bg-[#fff8e7]",
    },
  ];

  return (
    <section className="rounded-2xl border border-[#eae1d8] bg-white p-4 shadow-[0_1px_3px_rgba(24,18,15,0.04)]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="m-0 text-[16px] font-bold text-[#18120f]">
          {isNo ? "Leverandørstatistikk — siste 90 dager" : "Vendor performance — last 90 days"}
        </h2>
        <span className="text-xs text-[#7a6b60]">
          {stats.totalOrders} {isNo ? "bestillinger" : "orders"}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.key} className="rounded-xl border border-[#f0e8e0] bg-[#fffcfa] p-3">
              <div className="flex items-center gap-2">
                <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${item.tone}`}>
                  <Icon size={15} />
                </span>
                <span className="text-xs font-medium text-[#6f6157]">{item.label}</span>
              </div>
              <p className="mt-2 text-[20px] font-bold tabular-nums text-[#18120f]">{item.value}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
