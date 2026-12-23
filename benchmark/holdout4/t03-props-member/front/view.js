import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

function Note(props) {
  return props.note ?? "rien à signaler";
}

export async function view() {
  const { data } = await axiosInstance.get("/api/order");
  return [data.order.ref, _jsx(Note, { note: data.order.note })];
}
