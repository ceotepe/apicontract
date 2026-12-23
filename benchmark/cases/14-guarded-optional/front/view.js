import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const { data } = await axiosInstance.get(`/api/products/${id}`);
  return [data.product.name, data.product.promo?.label ?? ""];
}
