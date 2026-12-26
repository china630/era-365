import type { Locale } from "@era/i18n-common";
import { getPartnersClientsCopy } from "../../lib/i18n/partners-clients-copy";

export function PartnersClientsSection({ locale }: { locale: Locale }) {
  const copy = getPartnersClientsCopy(locale);
  return (
    <section className="mb-10" aria-labelledby="partners-clients-heading">
      <h2 id="partners-clients-heading" className="m-0 text-2xl font-bold text-[#34495E] md:text-3xl">
        {copy.title}
      </h2>
      <p className="mt-2 m-0 max-w-3xl text-base text-[#5A6A75]">{copy.lead}</p>
      <ul className="mt-8 m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
        {copy.clients.map((client) => (
          <li key={client.href}>
            <a
              href={client.href}
              target="_blank"
              rel="noopener noreferrer"
              className="block h-full rounded-2xl border border-[#D5DADF] bg-white p-5 no-underline transition-colors hover:border-[#2980B9]/45"
            >
              <p className="m-0 text-base font-semibold text-[#34495E]">{client.name}</p>
              <p className="mt-1 m-0 text-sm text-[#2980B9]">{client.siteLabel}</p>
              <p className="mt-2 m-0 text-sm leading-relaxed text-[#5A6A75]">{client.description}</p>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}