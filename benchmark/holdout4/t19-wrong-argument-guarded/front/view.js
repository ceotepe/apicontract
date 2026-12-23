import axiosInstance from "../../../http.js";

const line = (author, lang = "fr") => [author, lang];

export async function view() {
  const { data } = await axiosInstance.get("/api/book");
  return line(data.book.author);
}
