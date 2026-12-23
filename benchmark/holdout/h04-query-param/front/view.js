import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/stock", { params: { agency: 3 } });
  return [data.filter.agencyId];
}
