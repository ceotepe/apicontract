import axiosInstance from "../../../http.js";

export async function view() {
  const wanted = "2";
  const { data } = await axiosInstance.get("/api/rows");
  return data.rows.filter((r) => String(r.id) === wanted).map((r) => r.name);
}
