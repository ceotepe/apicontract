import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const { data } = await axiosInstance.put(`/api/customers/${id}`, { firstName: "Ama" });
  return [data.customer.first_name];
}
