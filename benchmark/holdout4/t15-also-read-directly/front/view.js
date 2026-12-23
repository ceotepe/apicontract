import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

const Owner = ({ owner }) => owner || "personne";

export async function view() {
  const { data } = await axiosInstance.get("/api/task");
  return [_jsx(Owner, { owner: data.task.owner }), data.task.owner];
}
