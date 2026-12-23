import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/orders");
  const orders = data?.orders || [];
  return [orders[0]?.id];
}
