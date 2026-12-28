"use client";
import PageError from "./(app)/error";

/** Used when the app itself cannot start, for example while the database is unreachable. */
export default function AppError(props: Parameters<typeof PageError>[0]) {
  return <main className="mx-auto max-w-md px-5"><PageError {...props} /></main>;
}
