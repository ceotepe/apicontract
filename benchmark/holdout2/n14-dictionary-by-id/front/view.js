import axiosInstance from "../../../http.js";

export async function view() {
  const productId = 12;
  const { data } = await axiosInstance.get("/api/prices");
  return [data.prices[productId] ?? 0];
}
