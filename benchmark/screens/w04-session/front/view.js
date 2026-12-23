import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.post("/api/auth/login", { email: "a@test.invalid", password: "essai" });
  const { user, accessToken } = data;
  const menu = user.role === "ADMIN" ? ["Réglages"] : [];
  if (user.agency.features.includes("stock")) menu.push("Stock");
  const session = accessToken ? "connecté" : "déconnecté";
  let list = [];
  try {
    const res = await axiosInstance.get("/api/notifications", { headers: { Authorization: accessToken } });
    list = res.data.notifications.filter((n) => !n.read).map((n) => { switch (n.type) { case "STOCK": return `stock: ${n.title}`; case "MAIL": return `mail: ${n.title}`; default: return "?"; } });
    list.push(`${res.data.unread} non lue`);
  } catch { list = ["indisponible"]; }
  return [`${user.firstName} (${user.agency.name})`, session, ...menu, ...list];
}
