import axios from "axios";

// react-scripts runs Jest in CommonJS mode. Use Axios's browser build with a local adapter.
jest.mock("axios", () => require("../../node_modules/axios/dist/browser/axios.cjs"));
import { setAuthTokens, getIdToken } from "./authToken";

const transport = jest.fn();
const create = jest.spyOn(axios, "create");
const { postApi } = require("./index");
const client = create.mock.results[0].value;
create.mockRestore();
client.defaults.adapter = transport;

const token = "header." + window.btoa(JSON.stringify({ email: "admin@example.test" })) + ".signature";
const rejectStatus = status => config => Promise.reject({
  config, isAxiosError: true, response: { status },
});

beforeEach(() => {
  transport.mockReset();
  setAuthTokens({ idToken: token, refreshToken: "disposable" });
});

test.each([
  ["CORE_SERVICE", "/calculate/core"],
  ["CORE_SERVICE", "/calculate/2windings/circular"],
  ["CORE_SERVICE", "/calculate/fabrication"],
  ["CORE_SERVICE", "/files/lom"],
  ["MULTI_WDG_SERVICE", "/api/multiWdgCalculator/"],
])("%s forwards the current token to %s and retries once", async (service, path) => {
  const headers = [];
  transport.mockImplementation(config => {
    headers.push(config.headers.Authorization);
    if (headers.length === 1) return rejectStatus(401)(config);
    if (headers.length === 2) return Promise.resolve({data:{ id_token: "fresh", refresh_token: "next" }});
    return Promise.resolve({data:{result: 123}});
  });
  const result = await postApi(path, {example:1}, {}, {}, service);
  expect(result.data.result).toBe(123);
  expect(headers).toEqual(["Bearer " + token, expect.stringMatching(/^Basic /), "Bearer fresh"]);
  expect(transport.mock.calls[1][0].url).toMatch(/auth\/signInWithRefreshToken$/);
  expect(transport.mock.calls[2][0].data).toBe(JSON.stringify({example:1}));
});

test.each([403,503])("product HTTP %i preserves the session", async status => {
  const check = jest.fn();
  window.addEventListener("access-denied", check);
  try {
    transport.mockImplementation(rejectStatus(status));
    await expect(postApi("/calculate/core", {})).rejects.toMatchObject({response:{status}});
    expect(check).toHaveBeenCalledTimes(status === 403 ? 1 : 0);
    expect(getIdToken()).toBe(token);
    expect(transport).toHaveBeenCalledTimes(1);
  } finally {
    window.removeEventListener("access-denied", check);
  }
});

test("an unavailable refresh service preserves the session", async () => {
  transport.mockImplementationOnce(rejectStatus(401)).mockImplementationOnce(rejectStatus(503));
  await expect(postApi("/calculate/core", {})).rejects.toMatchObject({response:{status:503}});
  expect(getIdToken()).toBe(token);
});
