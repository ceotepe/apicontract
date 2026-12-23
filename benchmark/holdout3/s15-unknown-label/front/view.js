import axiosInstance from "../../../http.js";

export async function view() {
  const LABELS = { soldes: "Soldes" };
  const { data } = await axiosInstance.get("/api/tag");
  return [LABELS[data.tag.code] ?? data.tag.code];
}
