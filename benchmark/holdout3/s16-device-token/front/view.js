import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/kiosks");
  return data.kiosks.map((k) => `${k.name} ${k.token}`);
}
