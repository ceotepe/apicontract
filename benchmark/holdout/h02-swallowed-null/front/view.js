import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  let name;
  try {
    const { data } = await axiosInstance.get(`/api/sales/${id}`);
    name = data.sale.customer.name;
  } catch (error) {
    // affiché dans une notification
  }
  return [name];
}
