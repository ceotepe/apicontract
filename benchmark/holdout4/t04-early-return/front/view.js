import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

function Discount({ discount }) {
  if (!discount) return "plein tarif";
  return `${discount} %`;
}

export async function view() {
  const { data } = await axiosInstance.get("/api/product");
  return [data.product.price, _jsx(Discount, { discount: data.product.discount })];
}
