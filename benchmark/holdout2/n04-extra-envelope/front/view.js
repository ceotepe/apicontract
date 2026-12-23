import axiosInstance from "../../../http.js";

export async function view() {
  let name;
  try {
    const res = await axiosInstance.get("/api/profile");
    name = res.data.data.user.name;
  } catch {
    name = undefined;
  }
  return [name];
}
