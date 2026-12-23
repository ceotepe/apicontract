import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/search");
  const rows = data?.rows ?? [];
  return [rows[0]?.id];
}
