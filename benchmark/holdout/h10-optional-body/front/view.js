import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.post("/api/cart", { productId: 7 });
  return [data.line.productId, data.line.note];
}
