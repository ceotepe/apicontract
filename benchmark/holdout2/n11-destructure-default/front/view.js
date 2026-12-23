import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/tasks");
  const { tasks, pending = 0 } = data;
  return [tasks.length, pending];
}
