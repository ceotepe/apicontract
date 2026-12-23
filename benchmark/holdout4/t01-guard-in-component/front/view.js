import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

const Tags = ({ tags }) => (tags || []).join(", ") || "aucun";

export async function view() {
  const { data } = await axiosInstance.get("/api/article");
  const { article } = data;
  return [article.name, _jsx(Tags, { tags: article.tags })];
}
