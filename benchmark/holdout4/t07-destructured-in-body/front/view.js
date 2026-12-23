import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

function Contact(props) {
  const { name, phone = "non renseigné" } = props;
  return `${name} ${phone}`;
}

export async function view() {
  const { data } = await axiosInstance.get("/api/contact");
  return [_jsx(Contact, { name: data.contact.name, phone: data.contact.phone })];
}
