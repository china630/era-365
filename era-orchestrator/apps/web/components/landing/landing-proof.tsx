import type { Locale } from "@era/i18n-common";
import { getLandingHomeV3Copy } from "../../lib/i18n/landing-home-v3-copy";

export function LandingProof({ locale }: { locale: Locale }) {
  const copy = getLandingHomeV3Copy(locale);

  return (
    <section className="px-4 py-12 md:py-16">
      <div className="mx-auto max-w-6xl">
        <h2 className="m-0 text-2xl font-bold text-[#34495E] md:text-3xl">{copy.proof.title}</h2>
        <ul className="mt-8 m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {copy.proof.clients.map((client) => (
            <li key={client.href}>
              <a
                href={client.href}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-2xl border border-[#D5DADF] bg-white p-5 no-underline transition-colors hover:border-[#2980B9]/45"
              >
                <p className="m-0 text-base font-semibold text-[#34495E]">{client.name}</p>
                <p className="mt-1 m-0 text-sm text-[#2980B9]">{client.siteLabel}</p>
                <p className="mt-2 m-0 text-sm leading-relaxed text-[#5A6A75]">
                  {client.location}
                  <span aria-hidden="true"> · </span>
                  {client.sector}
                </p>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
