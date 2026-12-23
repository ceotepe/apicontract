import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/order");
  return data.orders.map((o) => o.id);
}
