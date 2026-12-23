import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/products/3");
  const form = { name: data.product.name, price: Number(data.product.price), unit: data.product.unit };
  const shown = [form.name, form.price.toFixed(0), data.product.category.label, data.product.images[0], data.product.isActive ? "Actif" : "Inactif", data.product.stock > 10 ? "En stock" : "Stock bas"];
  const saved = await axiosInstance.put("/api/products/3", { ...form, price: form.price + 100 });
  return [...shown, `Enregistré : ${saved.data.product.name} ${saved.data.product.price}`, saved.data.product.updatedAt.slice(0, 10)];
}
