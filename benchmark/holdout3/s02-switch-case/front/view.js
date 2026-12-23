import axiosInstance from "../../../http.js";

export async function view() {
  const label = (role) => { switch (role) { case "admin": return "Administrateur"; case "seller": return "Vendeur"; default: return undefined; } };
  const { data } = await axiosInstance.get("/api/me");
  return [label(data.user.role)];
}
