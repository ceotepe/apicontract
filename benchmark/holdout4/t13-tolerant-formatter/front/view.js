import axiosInstance from "../../../http.js";

const fDate = (value) => (value ? value.slice(0, 10) : undefined);

export async function view() {
  const { data } = await axiosInstance.get("/api/bill");
  return [fDate(data.bill.createdAt)];
}
