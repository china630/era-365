import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  lisPairResponseSchema,
  lisResultSetRequestSchema,
  lisWorklistItemSchema,
} from "./lis-connector";

const here = __dirname;
const fixture = (name: string) =>
  JSON.parse(readFileSync(join(here, "__fixtures__", "lis", name), "utf8"));

describe("lis-connector contract fixtures", () => {
  it("pair-response.json matches schema", () => {
    expect(lisPairResponseSchema.parse(fixture("pair-response.json"))).toBeDefined();
  });

  it("worklist-item.json matches schema", () => {
    expect(lisWorklistItemSchema.parse(fixture("worklist-item.json"))).toBeDefined();
  });

  it("result-set-request.json matches schema", () => {
    expect(lisResultSetRequestSchema.parse(fixture("result-set-request.json"))).toBeDefined();
  });
});