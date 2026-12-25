import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Package,
  Printer,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import VendorPageLoadingState from "../../../components/shared/VendorPageLoadingState";
import { formatMoney } from "../../../utils/formatMoney.js";
import { getVendorOrderDetailWithResolvedId } from "../api/orderApi";
import { mapVendorOrderDetail } from "../api/orderMappers";
import { groupOrderDetailAddons } from "../utils/orderDetailAddons.js";
import { uniqueMenuItems } from "../utils/menuItems.js";
import { getOrderOptions } from "../utils/orderOptions.js";
import { printVendorOrder } from "../utils/printOrder";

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
              className="rounded-[12px] border border-[#efe5dc] bg-[#faf7f4] px-4 py-3"
            >
              <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#cf6e38]">
                {firstLine}
              </p>
              <p className="mt-1 whitespace-pre-line break-words text-[14px] leading-6 text-[#1f1711]">
                {lines.slice(1).join("\n")}
              </p>
            </div>
          );
        }

        return (
          <p
            key={idx}
            className="whitespace-pre-line break-words text-[14px] leading-6 text-[#2b231d]"
          >
            {block}
          </p>
        );
      })}
    </div>
  );
}

export default function OrderItemsPage() {
  const { orderId } = useParams();
  const { t, i18n } = useTranslation();
  const nb = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "");
  const text = (en, no) => (nb ? no : en);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getVendorOrderDetailWithResolvedId(orderId)
      .then(({ result, orderId: resolvedId }) => {
        if (!active) return;
        if (!(result?.vendorOrder || result?.order)) {
          throw new Error(text("Order not found.", "Fant ikke bestillingen."));
        }
        setOrder(mapVendorOrderDetail(result, resolvedId));
      })
      .catch((err) => {
        if (active) {
          setError(
            err.message ||
              text("Unable to load the order.", "Kunne ikke laste bestillingen.")
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId, nb]);

  const backLink = `/orders/${encodeURIComponent(orderId)}`;
  if (loading) return <VendorPageLoadingState variant="detail" />;
  if (error || !order) {
    return (
      <section className="rounded-2xl border border-red-200 bg-white p-6">
        <p role="alert" className="text-red-700">
          {error || text("Order not found.", "Fant ikke bestillingen.")}
        </p>
        <Link
          className="mt-4 inline-block cursor-pointer font-semibold text-[#cf6e38]"
          to={backLink}
        >
          {text("Back to order", "Tilbake til bestillingen")}
        </Link>
      </section>
    );
  }

  const rawItems = Array.isArray(order.raw?.items) ? order.raw.items : [];
  const carts = Array.isArray(order.raw?.orderCarts)
    ? order.raw.orderCarts
    : [];
  const items = rawItems.length
    ? rawItems.map((item, index) => ({
        id: item.id || `item-${index}`,
        name: item.productName || item.name,
        description: item.description || item.product?.description,
        image:
          item.product?.coverImage?.fileUrl ||
          item.coverImage?.fileUrl ||
          item.imageUrl,
        quantity: item.quantity,
        guests: item.personCount,
        price: item.lineTotal ?? item.price,
        dishes: uniqueMenuItems(item.product?.menuItems),
        addons: groupOrderDetailAddons(item.selectedAddons),
        ...getOrderOptions(item.selectedOptions),
        note: item.specialInstructions,
      }))
    : carts.map((cart, index) => ({
        id: cart.id || `cart-${index}`,
        name: cart.item?.name,
        description: cart.item?.description,
        image: cart.item?.coverImage?.fileUrl,
        quantity: cart.quantity,
        guests: cart.personCount,
        price: cart.totalPriceWithTax ?? cart.priceWithTax,
        dishes: uniqueMenuItems(cart.item?.menuItems),
        addons: [],
        replacements: [],
        options: [],
      }));
  const total = order.raw?.grandTotal ?? order.raw?.pricing?.grandTotal;

  return (
    <section className="mx-auto max-w-6xl space-y-5 pb-10">
      <Link
        to={backLink}
        className="group inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-[#eadcd2] bg-white px-3.5 py-2 text-[13px] font-bold text-[#54463c] transition hover:border-[#cf6e38] hover:text-[#cf6e38]"
      >
        <ArrowLeft
          size={15}
          className="text-[#cf6e38] transition-transform group-hover:-translate-x-0.5"
        />
        <span>{text("Back to order", "Tilbake til bestillingen")}</span>
      </Link>

      {/* Unified Page Header */}
      <header className="relative overflow-hidden rounded-[20px] border border-[#eadcd2] bg-gradient-to-r from-[#fffaf6] via-white to-[#fffaf6] p-5 shadow-[0_8px_24px_rgba(55,31,13,0.04)] sm:p-6">
        <div className="absolute left-0 right-0 top-0 h-1 bg-gradient-to-r from-[#cf6e38] via-[#df763c] to-[#f4ad7c]" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#cf6e38]">
              {text("Order", "Bestilling")} #{orderId}
            </p>
            <h1 className="mt-1 text-[24px] font-black tracking-[-0.03em] text-[#1f1711] sm:text-[30px]">
              {text("Menu items", "Meny og retter")}
            </h1>
            <p className="mt-1 text-[13px] text-[#6f645d]">
              {text(
                "Review the items included in this order.",
                "Se gjennom varene i denne bestillingen."
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {total != null && (
              <div className="rounded-[14px] border border-[#efc5b1] bg-[#fff4ec] px-4 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#8c6b58]">
                  {text("Order total", "Bestilling totalt")}
                </p>
                <p className="text-[18px] font-black text-[#cf6e38]">
                  {formatMoney(total)}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => printVendorOrder(order)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] border border-[#eadcd2] bg-white px-4 py-2.5 text-[13px] font-bold text-[#1f1711] shadow-xs transition hover:border-[#cf6e38] hover:bg-[#fff9f5] hover:text-[#cf6e38]"
            >
              <Printer size={15} className="text-[#cf6e38]" />
              <span>{text("Print order", "Skriv ut bestilling")}</span>
            </button>
          </div>
        </div>
      </header>

      {!items.length && (
        <p className="rounded-[16px] border border-[#eadcd2] bg-white p-6 text-sm text-[#75665b]">
          {text(
            "No item details are available for this order.",
            "Ingen vareinformasjon er tilgjengelig for denne bestillingen."
          )}
        </p>
      )}

      {/* Unified Item Cards */}
      <div className="space-y-5">
        {items.map((item) => (
          <article
            key={item.id}
            className="overflow-hidden rounded-[20px] border border-[#eadcd2] bg-white shadow-[0_8px_24px_rgba(55,31,13,0.04)]"
          >
            {/* Card Header */}
            <div className="flex flex-wrap items-start gap-4 border-b border-[#f2e8e0] bg-gradient-to-r from-[#fffaf6] to-white p-5 sm:p-6">
              {item.image ? (
                <img
                  src={item.image}
                  alt=""
                  className="h-20 w-24 shrink-0 rounded-[14px] border border-[#eee2d9] object-cover sm:h-24 sm:w-28"
                />
              ) : (
                <div className="flex h-20 w-24 shrink-0 items-center justify-center rounded-[14px] border border-[#efc5b1] bg-[#fff1e8] text-[#cf6e38] sm:h-24 sm:w-28">
                  <Package size={28} />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="break-words text-[20px] font-black tracking-[-0.02em] text-[#1f1711] sm:text-[22px]">
                    {item.name || t("orders.detail.item", { defaultValue: "Item" })}
                  </h2>
                  {item.price != null && item.price !== "" && (
                    <span className="rounded-[12px] border border-[#efc5b1] bg-[#fff4ec] px-3.5 py-1.5 text-[16px] font-black text-[#cf6e38]">
                      {formatMoney(item.price)}
                    </span>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-2 text-[12px] font-bold text-[#54463c]">
                  {Number(item.quantity) > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#eadcd2] bg-white px-3 py-1">
                      {text("Quantity", "Antall")}: {item.quantity}
                    </span>
                  )}
                  {Number(item.guests) > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#eadcd2] bg-white px-3 py-1">
                      <Users size={13} className="text-[#cf6e38]" />
                      {item.guests} {text("guests", "gjester")}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Card Body */}
            {(item.description ||
              item.dishes.length > 0 ||
              item.addons.length > 0 ||
              item.note ||
              item.options.length > 0 ||
              item.replacements.length > 0) && (
              <div className="space-y-6 p-5 sm:p-6">
                {item.description && (
                  <div className="rounded-[14px] border border-[#f0e5dc] border-l-4 border-l-[#cf6e38] bg-[#fffdfb] px-4 py-4">
                    <h3 className="mb-3 text-[12px] font-extrabold uppercase tracking-wider text-[#1f1711]">
                      {text("Description", "Beskrivelse")}
                    </h3>
                    <FormattedDescription text={item.description} />
                  </div>
                )}

                {item.dishes.length > 0 && (
                  <div>
                    <div className="mb-3 flex items-center gap-2">
                      <UtensilsCrossed size={15} className="text-[#cf6e38]" />
                      <h3 className="text-[12px] font-extrabold uppercase tracking-wider text-[#1f1711]">
                        {text("Included dishes", "Inkluderte retter")}
                      </h3>
                      <span className="rounded-full bg-[#fff0e5] px-2.5 py-0.5 text-[11px] font-extrabold text-[#cf6e38]">
                        {item.dishes.length}
                      </span>
                    </div>
                    <ul className="grid gap-2.5 sm:grid-cols-2">
                      {item.dishes.map((dish, index) => (
                        <li
                          key={dish.id || index}
                          className="flex items-start gap-3 rounded-[14px] border border-[#efe4db] bg-[#fcfaf8] p-3.5 transition hover:border-[#dfc7b6] hover:bg-white"
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#fff0e5] text-[11px] font-extrabold text-[#cf6e38]">
                            {index + 1}
                          </span>
                          <div className="min-w-0">
                            <span className="block text-[14px] font-bold text-[#1f1711]">
                              {dish.title || dish.name}
                            </span>
                            {dish.description && (
                              <p className="mt-1 whitespace-pre-line text-[12px] leading-5 text-[#6f645d]">
                                {dish.description}
                              </p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {item.replacements.length > 0 && (
                  <div>
                    <h3 className="text-[12px] font-extrabold uppercase tracking-wider text-[#1f1711]">
                      {text("Dish replacements", "Erstattede retter")}
                    </h3>
                    <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                      {item.replacements.map((change, index) => (
                        <li
                          key={index}
                          className="min-w-0 rounded-[14px] border border-[#eddfd4] bg-[#fffaf6] p-3.5 text-[13px]"
                        >
                          <p className="break-words text-[#6f645d]">
                            <span className="font-bold text-[#1f1711]">
                              {text("Replaced", "Erstattet")}:
                            </span>{" "}
                            {change.removed}
                          </p>
                          <p className="mt-1 break-words font-bold text-[#cf6e38]">
                            {text("With", "Med")}: {change.replacement}
                          </p>
                          {typeof change.menu === "string" && change.menu && (
                            <p className="mt-1 break-words text-[12px] text-[#78685c]">
                              {text("From menu", "Fra meny")}: {change.menu}
                            </p>
                          )}
                          {Number(change.quantity) > 1 && (
                            <p className="mt-1 text-[12px] text-[#78685c]">
                              {text("Quantity", "Antall")}: {change.quantity}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {item.options.length > 0 && (
                  <div>
                    <h3 className="text-[12px] font-extrabold uppercase tracking-wider text-[#1f1711]">
                      {text("Selected options", "Valgte alternativer")}
                    </h3>
                    <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                      {item.options.map((option) => (
                        <li
                          key={option.label}
                          className="rounded-[12px] border border-[#efe4db] bg-[#fcfaf8] px-3.5 py-2.5 text-[13px] text-[#4a3e36]"
                        >
                          <span className="font-bold text-[#1f1711]">
                            {option.label}:
                          </span>{" "}
                          {option.value}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {item.addons.length > 0 && (
                  <div>
                    <h3 className="text-[12px] font-extrabold uppercase tracking-wider text-[#1f1711]">
                      {text("Add-ons", "Tillegg")}
                    </h3>
                    <ul className="mt-2.5 space-y-2">
                      {item.addons.map((addon) => (
                        <li
                          key={addon.key}
                          className="flex items-center justify-between gap-4 rounded-[12px] border border-[#efe4db] bg-[#fcfaf8] px-4 py-2.5 text-[13px]"
                        >
                          <span className="font-semibold text-[#1f1711]">
                            {addon.name} · {text("Qty", "Antall")}{" "}
                            {addon.quantity ?? 1}
                            {addon.entries > 1 ? ` × ${addon.entries}` : ""}
                          </span>
                          {(addon.totalPrice != null ||
                            addon.unitPrice != null) && (
                            <span className="font-extrabold text-[#cf6e38]">
                              {formatMoney(addon.totalPrice ?? addon.unitPrice)}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {item.note && (
                  <div className="rounded-[12px] border border-[#f2d8c7] bg-[#fff7f1] px-4 py-3 text-[13px] text-[#5c3d29]">
                    <strong className="text-[#1f1711]">
                      {text("Item note", "Merknad")}:{" "}
                    </strong>
                    {item.note}
                  </div>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
