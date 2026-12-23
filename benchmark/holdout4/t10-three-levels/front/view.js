import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

const Logo = ({ logo }) => (logo ? `<${logo}>` : "initiales");
const Header = ({ name, logo }) => [name, _jsx(Logo, { logo })];
const Page = ({ name, logo }) => _jsx(Header, { name, logo });

export async function view() {
  const { data } = await axiosInstance.get("/api/shop");
  return _jsx(Page, { name: data.shop.name, logo: data.shop.logo });
}
