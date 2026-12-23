import axiosInstance from "../../../http.js";

export async function view() {
  const card = ({ name, logo = "defaut.png" }) => [name, logo];
  const { data } = await axiosInstance.get("/api/agency");
  return card({ name: data.agency.name, logo: data.agency.logo });
}
