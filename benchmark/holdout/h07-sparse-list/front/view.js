import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/suppliers");
  return data.suppliers.map((s) => s.phone ?? "—");
}
