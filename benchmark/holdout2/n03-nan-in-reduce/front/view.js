import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/quotes");
  return [data.lines.reduce((sum, line) => sum + line.qty * line.price, 0)];
}
