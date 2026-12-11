import { api as live } from "./bindings/fnb";
import { api as mock } from "./mocks/bindings";

export const api = import.meta.env.VITE_MOCK === "1" ? mock : live;
