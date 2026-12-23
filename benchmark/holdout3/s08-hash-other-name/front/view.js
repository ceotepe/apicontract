import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/member");
  return [data.member.name];
}
