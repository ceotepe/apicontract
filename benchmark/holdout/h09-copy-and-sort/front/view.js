import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/users");
  const sorted = [...data.users].sort((a, b) => a.id - b.id).map((u) => ({ ...u }));
  const copy = JSON.parse(JSON.stringify(data));
  return [sorted[0].name, copy.users.length, Object.keys(data.users[0]).join()];
}
