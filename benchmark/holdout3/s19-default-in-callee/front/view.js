import axiosInstance from "../../../http.js";

export async function view() {
  const badge = (name, color = "gris") => `${name} ${color}`;
  const { data } = await axiosInstance.get("/api/shop");
  return [badge(data.shop.name, data.shop.color)];
}
