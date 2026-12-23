import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/item");
  return [data.item.name === "Riz" ? "Produit phare" : data.item.name];
}
