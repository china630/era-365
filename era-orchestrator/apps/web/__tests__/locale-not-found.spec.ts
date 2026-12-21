import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { headers } from "next/headers";
import { getLocale } from "next-intl/server";
import LocaleNotFound from "../app/[locale]/not-found";
import { resolveNotFoundLocale } from "../lib/site/not-found-locale";
import { ERA_SITE_LOCALE_HEADER } from "../lib/site/locale-path";

jest.mock("next/headers", () => ({
  headers: jest.fn(),
}));

jest.mock("next-intl/server", () => ({
  getLocale: jest.fn(),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: function MockLink({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    className?: string;
  }) {
    return createElement("a", { href, ...rest }, children);
  },
}));

jest.mock("@era/satellite-kit/ui", () => ({
  PRIMARY_BUTTON_CLASS: "primary-button",
  SECONDARY_BUTTON_CLASS: "secondary-button",
}));

jest.mock("../components/site/site-public-shell", () => ({
  SitePublicShell: function MockShell({ children }: { children: ReactNode }) {
    return createElement("div", { "data-shell": "public" }, children);
  },
}));

const headersMock = headers as jest.MockedFunction<typeof headers>;
const getLocaleMock = getLocale as jest.MockedFunction<typeof getLocale>;

function headerStore(locale: string | null) {
  return {
    get: (name: string) => (name === ERA_SITE_LOCALE_HEADER ? locale : null),
  };
}

describe("LocaleNotFound", () => {
  beforeEach(() => {
    headersMock.mockReset();
    getLocaleMock.mockReset();
    headersMock.mockRejectedValue(new Error("headers() called outside a request"));
    getLocaleMock.mockRejectedValue(new Error("getLocale() called outside a request"));
  });

  it("renders without params and falls back to az when request context is missing", async () => {
    const tree = await LocaleNotFound();
    const html = renderToStaticMarkup(tree);

    expect(html).toContain("Səhifə tapılmadı");
    expect(html).toContain('data-shell="public"');
    expect(html).toContain('href="/az"');
    expect(html).toContain('href="/az/calculator?mode=pick"');
    expect(html).toContain('href="/az/contact"');
  });

  it("uses the middleware locale header when present", async () => {
    headersMock.mockResolvedValue(headerStore("en") as Awaited<ReturnType<typeof headers>>);

    const tree = await LocaleNotFound();
    const html = renderToStaticMarkup(tree);

    expect(html).toContain("Page not found");
    expect(html).toContain('href="/en"');
    expect(getLocaleMock).not.toHaveBeenCalled();
  });

  it("uses next-intl getLocale when the header is absent", async () => {
    headersMock.mockResolvedValue(headerStore(null) as Awaited<ReturnType<typeof headers>>);
    getLocaleMock.mockResolvedValue("ru");

    await expect(resolveNotFoundLocale()).resolves.toBe("ru");
  });

  it("ignores an unknown header value and still falls back to az", async () => {
    headersMock.mockResolvedValue(headerStore("de") as Awaited<ReturnType<typeof headers>>);
    getLocaleMock.mockRejectedValue(new Error("no intl"));

    await expect(resolveNotFoundLocale()).resolves.toBe("az");
  });
});
