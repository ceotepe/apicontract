import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const { data } = await axiosInstance.get(`/api/sales/${id}`);
  return [data.sale.customer.name];
}
