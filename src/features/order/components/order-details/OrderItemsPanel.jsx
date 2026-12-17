import { formatMoney } from "../../../../utils/formatMoney.js";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Package, Plus } from "lucide-react";
import DetailPanel from "./DetailPanel";
import OrderDetailModal from "../OrderDetailModal";



function formatAddonPrice(value, t) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? formatMoney(amount) : t("orders.detail.included", { defaultValue: "Included" });
}

export default function OrderItemsPanel({ orderItem, note, addOns, orderId, order }) {
  const { t, i18n } = useTranslation();
  const norwegian = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const rawItems = Array.isArray(order?.raw?.items) ? order.raw.items : [];
  const carts = Array.isArray(order?.raw?.orderCarts) ? order.raw.orderCarts : [];
  const items = rawItems.length ? rawItems.map((item, index) => ({
    id: item.id || index,
    name: item.productName || item.name || t("orders.detail.item", { defaultValue: "Item" }),
    image: item.product?.coverImage?.fileUrl || item.coverImage?.fileUrl || item.imageUrl,
    description: item.description || item.product?.description,
    quantity: item.quantity,
    guests: item.personCount,
    total: item.lineTotal,
    dishes: Array.isArray(item.product?.menuItems) ? item.product.menuItems : (item.product?.menuItems?.edges || []).map(edge => edge?.node).filter(Boolean),
  })) : carts.map((cart, index) => ({
    id: cart.id || index, name: cart.item?.name || cart.item?.title || t("orders.detail.item", { defaultValue: "Item" }),
    image: cart.item?.coverImage?.fileUrl, description: cart.item?.description,
    quantity: cart.quantity, guests: cart.personCount, total: cart.totalPriceWithTax,
    dishes: Array.isArray(cart.item?.menuItems) ? cart.item.menuItems : (cart.item?.menuItems?.edges || []).map(edge => edge?.node).filter(Boolean),
  }));
  if (!items.length && orderItem?.name) items.push({ id: "fallback", name: orderItem.name, image: orderItem.image, description: orderItem.description, dishes: [] });
  const hasSpecialInstructions = Boolean(`${note ?? ""}`.trim());
  const visibleAddOns = Array.isArray(addOns) ? addOns.filter((addon) => addon?.name) : [];

  return (
    <>
      <DetailPanel title={t("orders.detail.menuItems", { defaultValue: "Menu Items" })}>
        <div className="space-y-3">
          {items.map((item) => (
            <article key={item.id} className="rounded-xl border border-[#eadfd5] bg-[#fffdfa] p-3 sm:p-4">
              <div className="flex items-start gap-3 sm:gap-4">
                {item.image ? <img src={item.image} alt="" className="h-16 w-16 shrink-0 rounded-lg border border-[#eee4dc] object-cover sm:h-20 sm:w-20" /> : <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-[#fff1e8] text-[#c96a37] sm:h-20 sm:w-20" aria-hidden="true"><Package size={24} /></div>}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <h3 className="m-0 min-w-0 break-words text-[16px] font-bold leading-snug text-[#211813]">{item.name}</h3>
                    {item.total != null && item.total !== "" && <span className="text-[14px] font-bold text-[#211813]">{formatMoney(item.total)}</span>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-[12px] font-semibold text-[#6f6055]">
                    {Number(item.quantity) > 0 && <span className="rounded-full bg-[#f5eee8] px-2.5 py-1">{t("orders.detail.qty", { defaultValue: "Qty" })} {item.quantity}</span>}
                    {Number(item.guests) > 0 && <span className="rounded-full bg-[#f5eee8] px-2.5 py-1">{item.guests} {norwegian ? "gjester" : "guests"}</span>}
                  </div>
                </div>
              </div>
              {item.dishes.length > 0 && <div className="mt-3 border-t border-[#f0e7df] pt-3"><p className="text-[12px] font-bold uppercase tracking-wide text-[#8a7a6d]">{t("orders.print.includedDishes", { defaultValue: "Included dishes" })}</p><ul className="mt-2 grid list-disc gap-x-6 gap-y-1 pl-4 text-[13px] leading-5 text-[#54483f] sm:grid-cols-2">{item.dishes.map((dish, index) => <li key={dish.id || index}>{dish.title || dish.name}</li>)}</ul></div>}
              {item.description && <details className="mt-3 text-[13px] text-[#6f6055]"><summary className="cursor-pointer font-semibold text-[#b65d2f]">{norwegian ? "Beskrivelse" : "Description"}</summary><p className="mt-2 whitespace-pre-line break-words leading-5">{item.description}</p></details>}
            </article>
          ))}
          {!items.length && <p className="rounded-xl bg-[#faf7f4] p-4 text-sm text-[#786b61]">{t("orders.print.noItems", { defaultValue: "No items available." })}</p>}
          <button className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-[#e2c9b9] bg-white px-3 text-[13px] font-semibold text-[#b65d2f] hover:bg-[#fff6ef]" onClick={() => setIsModalOpen(true)} type="button">{t("orders.viewDetails", { defaultValue: "View Details" })}</button>
        </div>

        {visibleAddOns.length > 0 ? (
          <div className="mt-3">
            <span className="block text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#8a7a6d]">
              {t("orders.detail.addOns", { defaultValue: "Add-ons" })}
            </span>
            <div className="mt-1.5 overflow-hidden rounded-[10px] border border-[#eadfd5] bg-white">
              {visibleAddOns.map((addon) => (
                <div
                  key={addon.id || addon.name}
                  className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-2.5 border-b border-[#f0e7df] px-3 py-2 last:border-b-0"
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
                    <p className="m-0 truncate text-[13px] font-extrabold text-[#211813]">{addon.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] font-semibold leading-[1.35] text-[#7d7066]">
                      {[addon.description, addon.detail, addon.parentItemName ? `${t("orders.detail.for", { defaultValue: "For" })} ${addon.parentItemName}` : ""]
                        .filter(Boolean)
                        .join(" - ")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="m-0 text-[13px] font-extrabold text-[#cf6e38]">
                      {formatAddonPrice(addon.totalPrice, t)}
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-[#8a7a6d]">{t("orders.detail.qty", { defaultValue: "Qty" })} {addon.quantity || 1}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {hasSpecialInstructions ? (
          <>
            <div className="mt-4 text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#8a7a6d]">
              {t("orders.detail.specialInstructions", { defaultValue: "Special instructions" })}
            </div>
            <div className="mt-2 rounded-md border border-[#f2d8c7] bg-[#fff7f1] px-3 py-3 text-[14px] font-semibold leading-[1.5] text-[#7a4f3b]">
              {note}
            </div>
          </>
        ) : null}
      </DetailPanel>

      {isModalOpen ? (
        <OrderDetailModal
          order={order}
          orderDetail={order}
          orderId={orderId}
          onClose={() => setIsModalOpen(false)}
        />
      ) : null}
    </>
  );
}
