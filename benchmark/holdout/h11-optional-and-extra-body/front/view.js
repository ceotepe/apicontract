import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const { data } = await axiosInstance.put(`/api/products/${id}`, { name: "Riz", updatedAt: "2026-01-01" });
  return [data.product.name];
}
