import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

function Seller({ name, level }) {
  return `${name} ${level}`;
}
Seller.defaultProps = { level: "débutant" };

export async function view() {
  const { data } = await axiosInstance.get("/api/seller");
  return [_jsx(Seller, { name: data.seller.name, level: data.seller.level })];
}
