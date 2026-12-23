import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/logs");
  return data.logs.map((l) => l.label);
}
