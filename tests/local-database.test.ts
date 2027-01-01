import { describe, expect, it } from "vitest";
import { assertLocalDatabase } from "./local-database";

describe("assertLocalDatabase", () => {
  it.each([
    "postgresql://u:p@localhost:5432/db",
    "postgresql://u:p@127.0.0.1/db?schema=public",
    "postgresql://u:p@[::1]:5432/db",
  ])("allows %s", (url) => {
    expect(() => assertLocalDatabase(url)).not.toThrow();
  });

  it.each([
    "postgresql://u:p@db.example.invalid:5432/db",
    "postgresql://u:p@localhost.example.invalid/db",
    "postgresql://localhost:p@db.example.invalid/db",
    "postgresql://u:p@localhost,db.example.invalid/db",
    "postgresql://u:p@localhost/db?host=db.example.invalid",
    "postgresql://u:p@10.0.0.5/db",
    "not a url",
    "",
    undefined,
  ])("refuses %s", (url) => {
    expect(() => assertLocalDatabase(url)).toThrow(/refused to run/);
  });

  it("does not print the password", () => {
    expect(() => assertLocalDatabase("postgresql://u:hunter2@db.example.invalid/db")).toThrow(/^(?!.*hunter2)/);
  });
});
