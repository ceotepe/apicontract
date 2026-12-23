import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/room");
  return [describe(data.room.name, data.room.floor)];

  function describe(name, floor = "rez-de-chaussée") {
    return `${name}, ${floor}`;
  }
}
