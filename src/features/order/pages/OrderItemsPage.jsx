import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Package, Printer } from "lucide-react";
import VendorPageLoadingState from "../../../components/shared/VendorPageLoadingState";
import { formatMoney } from "../../../utils/formatMoney.js";
import { getVendorOrderDetailWithResolvedId } from "../api/orderApi";
import { mapVendorOrderDetail } from "../api/orderMappers";
import { groupOrderDetailAddons } from "../utils/orderDetailAddons.js";
import { uniqueMenuItems } from "../utils/menuItems.js";
import { getOrderOptions } from "../utils/orderOptions.js";
import { printVendorOrder } from "../utils/printOrder";

export default function OrderItemsPage() {
  const { orderId } = useParams();
  const { t, i18n } = useTranslation();
  const nb = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "");
  const text = (en, no) => nb ? no : en;
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getVendorOrderDetailWithResolvedId(orderId).then(({ result, orderId: resolvedId }) => {
      if (!active) return;
      if (!(result?.vendorOrder || result?.order)) throw new Error(text("Order not found.", "Fant ikke bestillingen."));
      setOrder(mapVendorOrderDetail(result, resolvedId));
    }).catch((err) => { if (active) setError(err.message || text("Unable to load the order.", "Kunne ikke laste bestillingen.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [orderId, nb]);

  const backLink = `/orders/${encodeURIComponent(orderId)}`;
  if (loading) return <VendorPageLoadingState variant="detail" />;
  if (error || !order) return <section className="rounded-2xl border border-red-200 bg-white p-6"><p role="alert" className="text-red-700">{error || text("Order not found.", "Fant ikke bestillingen.")}</p><Link className="mt-4 inline-block font-semibold text-[#b65d2f]" to={backLink}>{text("Back to order", "Tilbake til bestillingen")}</Link></section>;

  const rawItems = Array.isArray(order.raw?.items) ? order.raw.items : [];
  const carts = Array.isArray(order.raw?.orderCarts) ? order.raw.orderCarts : [];
  const items = rawItems.length ? rawItems.map((item, index) => ({
    id: item.id || `item-${index}`, name: item.productName || item.name, description: item.description || item.product?.description,
    image: item.product?.coverImage?.fileUrl || item.coverImage?.fileUrl || item.imageUrl,
    quantity: item.quantity, guests: item.personCount, price: item.lineTotal ?? item.price,
    dishes: uniqueMenuItems(item.product?.menuItems), addons: groupOrderDetailAddons(item.selectedAddons), ...getOrderOptions(item.selectedOptions), note: item.specialInstructions,
  })) : carts.map((cart, index) => ({
    id: cart.id || `cart-${index}`, name: cart.item?.name, description: cart.item?.description, image: cart.item?.coverImage?.fileUrl,
    quantity: cart.quantity, guests: cart.personCount, price: cart.totalPriceWithTax ?? cart.priceWithTax,
    dishes: uniqueMenuItems(cart.item?.menuItems), addons: [], replacements: [], options: [],
  }));
  const total = order.raw?.grandTotal ?? order.raw?.pricing?.grandTotal;

  return <section className="mx-auto max-w-6xl space-y-5 pb-8">
    <Link to={backLink} className="inline-flex items-center gap-2 text-sm font-semibold text-[#b65d2f] hover:underline"><ArrowLeft size={16}/>{text("Back to order", "Tilbake til bestillingen")}</Link>
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#eadfd5] bg-white p-5 sm:p-7">
      <div><p className="text-xs font-bold uppercase tracking-wider text-[#bc663a]">{text("Order", "Bestilling")} #{orderId}</p><h1 className="mt-1 text-2xl font-bold text-[#211813] sm:text-3xl">{text("Menu items", "Meny og retter")}</h1><p className="mt-2 text-sm text-[#75665b]">{text("Review the items included in this order.", "Se gjennom varene i denne bestillingen.")}</p></div>
      <div className="flex flex-wrap items-center gap-3">{total != null && <div className="rounded-xl bg-[#fff5ed] px-4 py-2"><p className="text-xs text-[#80685a]">{text("Order total", "Bestilling totalt")}</p><p className="font-bold text-[#bd5c2d]">{formatMoney(total)}</p></div>}<button type="button" onClick={() => printVendorOrder(order)} className="inline-flex items-center gap-2 rounded-lg border border-[#dfcdbf] px-4 py-3 text-sm font-semibold text-[#5d4637] hover:bg-[#fff7f1]"><Printer size={16}/>{text("Print order", "Skriv ut bestilling")}</button></div>
    </header>
    {!items.length && <p className="rounded-xl border border-[#eadfd5] bg-white p-6 text-[#75665b]">{text("No item details are available for this order.", "Ingen vareinformasjon er tilgjengelig for denne bestillingen.")}</p>}
    <div className="space-y-4">{items.map((item) => <article key={item.id} className="overflow-hidden rounded-2xl border border-[#eadfd5] bg-white shadow-sm">
      <div className="flex flex-wrap items-start gap-4 p-5 sm:p-6">{item.image ? <img src={item.image} alt="" className="h-20 w-24 rounded-xl object-cover sm:h-24 sm:w-32"/> : <div className="flex h-20 w-24 items-center justify-center rounded-xl bg-[#fff1e8] text-[#bf6738] sm:h-24 sm:w-32"><Package size={28}/></div>}
        <div className="min-w-0 flex-1"><h2 className="break-words text-xl font-bold text-[#211813]">{item.name || t("orders.detail.item", { defaultValue: "Item" })}</h2><div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-[#705c4e]">{Number(item.quantity) > 0 && <span className="rounded-full bg-[#f7f1ec] px-3 py-1.5">{text("Quantity", "Antall")}: {item.quantity}</span>}{Number(item.guests) > 0 && <span className="rounded-full bg-[#f7f1ec] px-3 py-1.5">{item.guests} {text("guests", "gjester")}</span>}</div></div>{item.price != null && item.price !== "" && <p className="font-bold text-[#bf5e2f]">{formatMoney(item.price)}</p>}</div>
      {(item.description || item.dishes.length > 0 || item.addons.length > 0 || item.note || item.options.length > 0 || item.replacements.length > 0) && <div className="space-y-5 border-t border-[#f0e7df] px-5 py-5 sm:px-6">
        {item.description && <div><h3 className="text-sm font-bold text-[#3b2c24]">{text("Description", "Beskrivelse")}</h3><p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-[#66594f]">{item.description}</p></div>}
        {item.dishes.length > 0 && <div><h3 className="text-sm font-bold text-[#3b2c24]">{text("Included dishes", "Inkluderte retter")}</h3><ul className="mt-2 grid gap-2 sm:grid-cols-2">{item.dishes.map((dish, index) => <li key={dish.id || index} className="rounded-lg bg-[#faf7f4] px-3 py-2 text-sm text-[#55483e]"><span className="font-semibold">{dish.title || dish.name}</span>{dish.description && <p className="mt-1 whitespace-pre-line text-xs leading-5 text-[#827368]">{dish.description}</p>}</li>)}</ul></div>}
        {item.replacements.length > 0 && <div><h3 className="text-sm font-bold text-[#3b2c24]">{text("Dish replacements", "Erstattede retter")}</h3><ul className="mt-2 grid gap-2 sm:grid-cols-2">{item.replacements.map((change, index) => <li key={index} className="min-w-0 rounded-xl border border-[#eddfd4] bg-[#fffaf6] p-3 text-sm"><p className="break-words text-[#78685c]"><span className="font-semibold">{text("Replaced", "Erstattet")}:</span> {change.removed}</p><p className="mt-1 break-words font-semibold text-[#a84f27]">{text("With", "Med")}: {change.replacement}</p>{typeof change.menu === "string" && change.menu && <p className="mt-1 break-words text-xs text-[#78685c]">{text("From menu", "Fra meny")}: {change.menu}</p>}{Number(change.quantity) > 1 && <p className="mt-1 text-xs text-[#78685c]">{text("Quantity", "Antall")}: {change.quantity}</p>}</li>)}</ul></div>}
        {item.options.length > 0 && <div><h3 className="text-sm font-bold text-[#3b2c24]">{text("Selected options", "Valgte alternativer")}</h3><ul className="mt-2 space-y-1 text-sm text-[#66594f]">{item.options.map((option) => <li key={option.label} className="break-words">{option.label}: {option.value}</li>)}</ul></div>}
        {item.addons.length > 0 && <div><h3 className="text-sm font-bold text-[#3b2c24]">{text("Add-ons", "Tillegg")}</h3><ul className="mt-2 space-y-2">{item.addons.map((addon) => <li key={addon.key} className="flex justify-between gap-4 rounded-lg bg-[#faf7f4] px-3 py-2 text-sm"><span>{addon.name} · {text("Qty", "Antall")} {addon.quantity ?? 1}{addon.entries > 1 ? ` × ${addon.entries}` : ""}</span>{(addon.totalPrice != null || addon.unitPrice != null) && <span>{formatMoney(addon.totalPrice ?? addon.unitPrice)}</span>}</li>)}</ul></div>}
        {item.note && <div className="rounded-lg bg-[#fffaeb] p-3 text-sm text-[#79551a]"><strong>{text("Item note", "Merknad")}: </strong>{item.note}</div>}
      </div>}
    </article>)}</div>
  </section>;
}
