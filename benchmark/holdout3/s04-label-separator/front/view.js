import axiosInstance from "../../../http.js";

export async function view() {
  const COLORS = { IN_PROGRESS: "orange", DONE: "vert" };
  const { data } = await axiosInstance.get("/api/task");
  const { state } = data.task;
  return [COLORS[state]];
}
