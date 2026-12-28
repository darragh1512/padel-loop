// The day and time printed large on a shared link's picture. Pure, with no
// imports from the app, so the unit tests can run it directly.

function dublinKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** ["TONIGHT", "19:30", "FRI 11 DEC"]. "Tonight" only for today after 5 pm;
 *  "Today" earlier; "Tomorrow"; otherwise the weekday. */
export function shareBand(iso: string, now: Date): [string, string, string] {
  const d = new Date(iso);
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IE", { timeZone: "Europe/Dublin", ...o }).format(d);
  const time = f({ hour: "2-digit", minute: "2-digit", hour12: false });
  const date = `${f({ weekday: "short" })} ${f({ day: "numeric" })} ${f({ month: "short" })}`.toUpperCase();
  const today = dublinKey(d) === dublinKey(now);
  const tomorrow = dublinKey(d) === dublinKey(new Date(now.getTime() + 86_400_000));
  const hour = Number(time.slice(0, 2));
  const day = today ? (hour >= 17 ? "TONIGHT" : "TODAY") : tomorrow ? "TOMORROW" : f({ weekday: "short" }).toUpperCase();
  return [day, time, date];
}
