import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/profile");
  const { name = "Anonyme", bio, score = 0, tags = [], address } = data?.profile || {};
  return [name, bio || "Sans description", address?.city ?? "Ville inconnue", (parseFloat(score) || 0).toFixed(1), tags.length ? tags.join(",") : "aucun", data?.profile?.theme === "dark" ? "Sombre" : "Clair"];
}
