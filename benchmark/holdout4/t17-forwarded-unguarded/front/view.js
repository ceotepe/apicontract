import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

const Place = ({ arrival }) => [arrival];
const Trip = ({ arrival }) => _jsx(Place, { arrival });

export async function view() {
  const { data } = await axiosInstance.get("/api/trip");
  return _jsx(Trip, { arrival: data.trip.arrival });
}
