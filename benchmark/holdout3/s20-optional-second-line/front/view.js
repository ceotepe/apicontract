import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/place");
  return [data.place.address2 || "-"];
}
