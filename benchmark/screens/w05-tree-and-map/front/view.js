import axiosInstance from "../../../http.js";

const walk = (nodes, counts, depth = 0) => nodes.flatMap((n) => [`${"-".repeat(depth)}${n.name} (${counts[n.id] || 0})`, ...walk(n.children, counts, depth + 1)]);

export async function view() {
  const [cats, plan] = await Promise.all([axiosInstance.get("/api/categories"), axiosInstance.get("/api/planning")]);
  const days = Object.entries(plan.data).map(([day, slots]) => `${day}: ${slots.map((s) => `${s.start}-${s.end} ${s.agent.name}`).join(", ") || "repos"}`);
  return [...walk(cats.data.categories, cats.data.counts), ...days];
}
