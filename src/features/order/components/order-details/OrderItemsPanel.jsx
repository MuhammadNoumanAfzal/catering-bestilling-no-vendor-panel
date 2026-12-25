import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  ChevronDown,
  Package,
  Plus,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { formatMoney } from "../../../../utils/formatMoney.js";
import DetailPanel from "./DetailPanel";
import { uniqueMenuItems } from "../../utils/menuItems.js";

function formatAddonPrice(value, t) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0
    ? formatMoney(amount)
    : t("orders.detail.included", { defaultValue: "Included" });
}

function FormattedDescription({ text }) {
  const blocks = String(text || "")
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className="space-y-3">
      {blocks.map((block, idx) => {
        const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
        const firstLine = lines[0] || "";
        const isCourseHeader =
          lines.length > 1 &&
          firstLine.length <= 32 &&
          firstLine === firstLine.toUpperCase() &&
          /[A-ZÆØÅ]/.test(firstLine);

        if (isCourseHeader) {
          return (
            <div
              key={idx}
              className="rounded-[10px] border border-[#efe5dc] bg-[#faf7f4] px-3.5 py-2.5"
            >
              <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#cf6e38]">
                {firstLine}
              </p>
              <p className="mt-1 whitespace-pre-line break-words text-[13px] leading-6 text-[#1f1711]">
                {lines.slice(1).join("\n")}
              </p>
            </div>
          );
        }

        return (
          <p
            key={idx}
            className="whitespace-pre-line break-words text-[13px] leading-6 text-[#2b231d]"
          >
            {block}
          </p>
        );
      })}
    </div>
  );
}

function ItemCard({ item, norwegian, t }) {
  const [showDesc, setShowDesc] = useState(item.dishes.length === 0);

  return (
    <article className="overflow-hidden rounded-[18px] border border-[#eadcd2] bg-white shadow-[0_6px_18px_rgba(55,31,13,0.04)]">
      {/* Top Header */}
      <div className="flex flex-wrap items-start gap-3.5 border-b border-[#f2e8e0] bg-gradient-to-r from-[#fffaf6] to-white p-4">
        {item.image ? (
          <img
            src={item.image}
            alt=""
            className="h-16 w-16 shrink-0 rounded-[12px] border border-[#eee2d9] object-cover sm:h-20 sm:w-20"
          />
        ) : (
          <div
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[12px] border border-[#efc5b1] bg-[#fff1e8] text-[#cf6e38] sm:h-20 sm:w-20"
            aria-hidden="true"
          >
            <Package size={24} />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="m-0 min-w-0 break-words text-[16px] font-extrabold leading-snug text-[#1f1711] sm:text-[17px]">
              {item.name}
            </h3>
            {item.total != null && item.total !== "" && (
              <span className="rounded-[10px] border border-[#efc5b1] bg-[#fff4ec] px-3 py-1 text-[14px] font-extrabold text-[#cf6e38]">
                {formatMoney(item.total)}
              </span>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px] font-bold text-[#54463c]">
            {Number(item.quantity) > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#eadcd2] bg-white px-2.5 py-1">
                {t("orders.detail.qty", { defaultValue: "Qty" })} {item.quantity}
              </span>
            )}
            {Number(item.guests) > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#eadcd2] bg-white px-2.5 py-1">
                <Users size={12} className="text-[#cf6e38]" />
                {item.guests} {norwegian ? "gjester" : "guests"}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Body: Included Dishes & Description */}
      {(item.dishes.length > 0 || item.description) && (
        <div className="space-y-4 p-4">
          {item.dishes.length > 0 && (
            <div>
              <div className="mb-2.5 flex items-center gap-2">
                <UtensilsCrossed size={14} className="text-[#cf6e38]" />
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#1f1711]">
                  {t("orders.print.includedDishes", {
                    defaultValue: "Included dishes",
                  })}
                </p>
                <span className="rounded-full bg-[#fff0e5] px-2 py-0.5 text-[11px] font-extrabold text-[#cf6e38]">
                  {item.dishes.length}
                </span>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {item.dishes.map((dish, index) => (
                  <li
                    key={dish.id || index}
                    className="flex items-start gap-2.5 rounded-[12px] border border-[#f0e5dc] bg-[#fcfaf8] px-3 py-2.5 text-[13px] text-[#1f1711]"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#cf6e38]" />
                    <div className="min-w-0">
                      <span className="font-bold leading-snug">
                        {dish.title || dish.name}
                      </span>
                      {dish.description && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-[#6f645d]">
                          {dish.description}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {item.description && (
            <div className="rounded-[12px] border border-[#f0e5dc] border-l-4 border-l-[#cf6e38] bg-[#fffdfb] px-4 py-3">
              <button
                type="button"
                onClick={() => setShowDesc((prev) => !prev)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md text-left text-[12px] font-extrabold uppercase tracking-wider text-[#1f1711] outline-none transition hover:text-[#cf6e38] focus-visible:ring-2 focus-visible:ring-[#cf6e38]/30"
              >
                <span>{norwegian ? "Beskrivelse" : "Description"}</span>
                <ChevronDown
                  size={15}
                  className={`text-[#cf6e38] transition-transform duration-200 ${
                    showDesc ? "rotate-180" : ""
                  }`}
                />
              </button>
              {showDesc && (
                <div className="mt-2.5 border-t border-[#f2e8e0] pt-3">
                  <FormattedDescription text={item.description} />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export default function OrderItemsPanel({
  orderItem,
  note,
  addOns,
  orderId,
  order,
}) {
  const { t, i18n } = useTranslation();
  const norwegian = /^(nb|no|nn)/i.test(
    i18n.resolvedLanguage || i18n.language || ""
  );
  const rawItems = Array.isArray(order?.raw?.items) ? order.raw.items : [];
  const carts = Array.isArray(order?.raw?.orderCarts)
    ? order.raw.orderCarts
    : [];
  const items = rawItems.length
    ? rawItems.map((item, index) => ({
        id: item.id || index,
        name:
          item.productName ||
          item.name ||
          t("orders.detail.item", { defaultValue: "Item" }),
        image:
          item.product?.coverImage?.fileUrl ||
          item.coverImage?.fileUrl ||
          item.imageUrl,
        description: item.description || item.product?.description,
        quantity: item.quantity,
        guests: item.personCount,
        total: item.lineTotal,
        dishes: uniqueMenuItems(item.product?.menuItems),
      }))
    : carts.map((cart, index) => ({
        id: cart.id || index,
        name:
          cart.item?.name ||
          cart.item?.title ||
          t("orders.detail.item", { defaultValue: "Item" }),
        image: cart.item?.coverImage?.fileUrl,
        description: cart.item?.description,
        quantity: cart.quantity,
        guests: cart.personCount,
        total: cart.totalPriceWithTax,
        dishes: uniqueMenuItems(cart.item?.menuItems),
      }));

  if (!items.length && orderItem?.name) {
    items.push({
      id: "fallback",
      name: orderItem.name,
      image: orderItem.image,
      description: orderItem.description,
      dishes: [],
    });
  }

  const hasSpecialInstructions = Boolean(`${note ?? ""}`.trim());
  const visibleAddOns = Array.isArray(addOns)
    ? addOns.filter((addon) => addon?.name)
    : [];

  return (
    <DetailPanel
      title={t("orders.detail.menuItems", { defaultValue: "Menu Items" })}
    >
      <div className="space-y-4">
        {items.map((item) => (
          <ItemCard
            key={item.id}
            item={item}
            norwegian={norwegian}
            t={t}
          />
        ))}

        {!items.length && (
          <p className="rounded-xl bg-[#faf7f4] p-4 text-sm text-[#786b61]">
            {t("orders.print.noItems", { defaultValue: "No items available." })}
          </p>
        )}

        <div className="flex justify-end">
          <Link
            className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-[#e5c7b3] bg-[#fff6ef] px-4 text-[13px] font-bold text-[#cf6e38] transition hover:border-[#cf6e38] hover:bg-[#cf6e38] hover:text-white"
            to={`/orders/${encodeURIComponent(orderId)}/items`}
          >
            <span>
              {t("orders.viewDetails", { defaultValue: "View Details" })}
            </span>
            <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>

      {visibleAddOns.length > 0 ? (
        <div className="mt-5 border-t border-[#f0e5dc] pt-4">
          <span className="block text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#1f1711]">
            {t("orders.detail.addOns", { defaultValue: "Add-ons" })}
          </span>
          <div className="mt-2 overflow-hidden rounded-[12px] border border-[#eadfd5] bg-white">
            {visibleAddOns.map((addon) => (
              <div
                key={addon.id || addon.name}
                className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 border-b border-[#f0e7df] px-3.5 py-2.5 last:border-b-0"
              >
                {addon.image ? (
                  <div
                    className="h-11 w-11 rounded-[8px] border border-[#eadfd5] bg-[#fffaf6] bg-cover bg-center"
                    style={{ backgroundImage: `url("${addon.image}")` }}
                    aria-hidden="true"
                  />
                ) : (
                  <div className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-[#f1dfd1] bg-[#fff5ee] text-[#cf6e38]">
                    <Plus size={18} strokeWidth={2.2} />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="m-0 truncate text-[13px] font-extrabold text-[#211813]">
                    {addon.name}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] font-semibold leading-[1.35] text-[#6f645d]">
                    {[
                      addon.description,
                      addon.detail,
                      addon.parentItemName
                        ? `${t("orders.detail.for", { defaultValue: "For" })} ${
                            addon.parentItemName
                          }`
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" - ")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="m-0 text-[13px] font-extrabold text-[#cf6e38]">
                    {formatAddonPrice(addon.totalPrice, t)}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#786c63]">
                    {t("orders.detail.qty", { defaultValue: "Qty" })}{" "}
                    {addon.quantity || 1}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {hasSpecialInstructions ? (
        <div className="mt-5 border-t border-[#f0e5dc] pt-4">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#1f1711]">
            {t("orders.detail.specialInstructions", {
              defaultValue: "Special instructions",
            })}
          </div>
          <div className="mt-2 rounded-[12px] border border-[#f2d8c7] bg-[#fff7f1] px-4 py-3 text-[13px] font-semibold leading-[1.6] text-[#5c3d29]">
            {note}
          </div>
        </div>
      ) : null}
    </DetailPanel>
  );
}
