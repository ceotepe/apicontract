import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

function toCell(variant) {
  return { sku: variant.sku, options: variant.options };
}
function Options({ options }) {
  const list = options ?? [];
  return list.length ? list.join() : "sans option";
}
function Cell({ sku, options }) {
  return [sku, _jsx(Options, { options })];
}

export async function view() {
  const { data } = await axiosInstance.get("/api/variant");
  return _jsx(Cell, { ...toCell(data.variant) });
}
