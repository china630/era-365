import type { Metadata } from "next";
import LocaleNotFound from "./[locale]/not-found";

export const metadata: Metadata = {
  title: "404 | ERA 365",
  robots: { index: false, follow: true },
};

export default LocaleNotFound;
