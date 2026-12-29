// @vitest-environment node
import { describe, it, expect, afterEach } from "vitest";
import viteConfig from "../../vite.config";
import type { ConfigEnv, UserConfig, Alias } from "vite";

// The demo mode swaps the Supabase client for fake data. It must never reach
// the production bundle, even if VITE_DEMO=1 leaks into the build environment.
const resolveAliases = (env: ConfigEnv) => {
  const config = (typeof viteConfig === "function" ? viteConfig(env) : viteConfig) as UserConfig;
  return (config.resolve?.alias ?? []) as Alias[];
};
const usesDemoClient = (aliases: Alias[]) =>
  aliases.some((a) => String(a.replacement).includes("demoClient"));

describe("demo mode (VITE_DEMO)", () => {
  const previous = process.env.VITE_DEMO;
  afterEach(() => {
    if (previous === undefined) delete process.env.VITE_DEMO;
    else process.env.VITE_DEMO = previous;
  });

  it("is never active in a production build", () => {
    process.env.VITE_DEMO = "1";
    expect(usesDemoClient(resolveAliases({ command: "build", mode: "production" }))).toBe(false);
  });

  it("is off by default in dev", () => {
    delete process.env.VITE_DEMO;
    expect(usesDemoClient(resolveAliases({ command: "serve", mode: "development" }))).toBe(false);
  });

  it("swaps the Supabase client only when asked, in dev", () => {
    process.env.VITE_DEMO = "1";
    const aliases = resolveAliases({ command: "serve", mode: "development" });
    expect(usesDemoClient(aliases)).toBe(true);
    // The specific alias must come before "@" or it would never match
    expect(aliases.findIndex((a) => String(a.replacement).includes("demoClient"))).toBeLessThan(
      aliases.findIndex((a) => a.find === "@"),
    );
  });
});
