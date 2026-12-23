import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const { data } = await axiosInstance.get(`/api/contacts/${id}`);
  return [data.contact.phone2 || "—"];
}
