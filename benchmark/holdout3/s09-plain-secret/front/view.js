import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/settings");
  return [data.settings.lang];
}
