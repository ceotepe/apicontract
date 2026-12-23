import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/invoices");
  return data.map((i) => i.total);
}
