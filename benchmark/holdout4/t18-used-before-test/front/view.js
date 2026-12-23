import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

function Price({ price }) {
  const text = price.toFixed(2);
  if (!price) return "gratuit";
  return text;
}

export async function view() {
  const { data } = await axiosInstance.get("/api/item");
  return [_jsx(Price, { price: data.item.price })];
}
