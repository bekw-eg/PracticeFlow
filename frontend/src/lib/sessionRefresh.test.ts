import axios from "axios";
import { afterEach, expect, it, vi } from "vitest";
import { api, restoreAccessToken } from "./api";
import { tokenStorage } from "./tokenStorage";

afterEach(() => {
  tokenStorage.clear();
  vi.restoreAllMocks();
});

it.each([null, undefined, {}, { access_token: " " }, { access_token: 42 }])(
  "rejects malformed refresh payload %j without storing it",
  async (data) => {
    vi.spyOn(axios, "post").mockResolvedValue({ data });
    await expect(restoreAccessToken()).rejects.toThrow("Invalid session refresh response");
    expect(tokenStorage.getAccessToken()).toBeNull();
  },
);

it("bounds both HTTP clients and stores a valid refresh", async () => {
  expect(api.defaults.timeout).toBe(30_000);
  const post = vi.spyOn(axios, "post").mockResolvedValue({ data: { access_token: "valid" } });
  await expect(restoreAccessToken()).resolves.toBe("valid");
  expect(post).toHaveBeenCalledWith(expect.stringContaining("/auth/refresh"), undefined,
    { withCredentials: true, timeout: 10_000 });
  expect(tokenStorage.getAccessToken()).toBe("valid");
});
