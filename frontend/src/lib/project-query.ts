export function projectQuery(
  values: Record<string, string | string[] | undefined>,
) {
  const rawPage = typeof values.page === "string" ? values.page : "1";
  const page = /^\d{1,5}$/.test(rawPage) ? Number(rawPage) : 1;
  const rawCategory =
    typeof values.category === "string" ? values.category : "";
  return {
    page: page >= 1 && page <= 10000 ? page : 1,
    category:
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rawCategory) &&
      rawCategory.length <= 100
        ? rawCategory
        : "",
  };
}
export function projectsHref(locale: string, page: number, category = "") {
  const query = new URLSearchParams();
  if (page > 1) query.set("page", String(page));
  if (category) query.set("category", category);
  return `/${locale}/projects${query.size ? `?${query}` : ""}`;
}
