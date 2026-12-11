import type { DesktopApi, Snapshot } from "./types";

type GoService = {
  Snapshot: () => Promise<Snapshot>;
  ConnectOrg: (code: string) => Promise<void>;
  Login: (login: string, password: string) => Promise<void>;
  EndShift: () => Promise<void>;
  BeginQuit: () => Promise<void>;
  SetLanguage: (lang: string) => Promise<void>;
  SetTechnicalMode: (on: boolean) => Promise<void>;
  SetManualServerURL: (url: string) => Promise<void>;
  PrintTestPage: (name: string, widthMm: number, codePage: string) => Promise<void>;
  RetryOutbox: () => Promise<void>;
};

function service(): GoService {
  const go = (globalThis as { go?: { main?: { Service?: GoService } } }).go?.main?.Service;
  if (!go) throw new Error("bindings_missing");
  return go;
}

export const api: DesktopApi = {
  getSnapshot: () => service().Snapshot(),
  connectOrg: (code) => service().ConnectOrg(code),
  login: (login, password) => service().Login(login, password),
  endShift: () => service().EndShift(),
  beginQuit: () => service().BeginQuit(),
  setLanguage: (lang) => service().SetLanguage(lang),
  setTechnicalMode: (on) => service().SetTechnicalMode(on),
  setManualServerURL: (url) => service().SetManualServerURL(url),
  printTestPage: (name, widthMm, codePage) => service().PrintTestPage(name, widthMm, codePage),
  retryOutbox: () => service().RetryOutbox(),
};
