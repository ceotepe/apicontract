// Imite un cache qui relit toute la réponse pour la comparer (SWR). « deps » : vu comme une dépendance.
export const hash = (v) => (v && typeof v === "object" ? Object.keys(v).map((k) => hash(v[k])).join() : String(v));
