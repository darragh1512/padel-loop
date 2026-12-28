// Friendly or Competitive, for leagues and ladders. Before the database change
// adds the column, every one reads as Competitive, as they always have.
export function readPlayType(value: unknown): "friendly" | "competitive" {
  return value === "friendly" ? "friendly" : "competitive";
}
