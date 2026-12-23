import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/account");
  return [data.account.name];
}
