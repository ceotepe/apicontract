import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/orders", { params: { page: 2 } });
  return [data.page, data.count, ...data.items.map((o) => o.total)];
}
