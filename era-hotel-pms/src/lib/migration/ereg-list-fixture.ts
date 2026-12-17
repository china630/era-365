/** Fixture HTML for the portal list and the Ətraflı rejection line. Not a live session. */

import type { EregListFetch, EregPortalListClient } from "@/lib/migration/ereg-list-html";

export const FIXTURE_INDEX_HTML = `
<table id="applications">
  <thead>
    <tr>
      <th>Nömrə</th>
      <th>Status</th>
      <th>Tarixlər</th>
      <th>Sənəd</th>
      <th>Ad</th>
      <th>Soyad</th>
      <th>Ünvan</th>
      <th>Etibarlıdır</th>
      <th>Ünvandan çıxartma tarixi</th>
      <th>Bildiriş</th>
    </tr>
  </thead>
  <tbody>
    <tr data-id="REG-1" data-app="APP-100">
      <td>APP-100</td>
      <td>İmtina edilib</td>
      <td>01-12-2026</td>
      <td>P1234567</td>
      <td>ANNA</td>
      <td>ERIKSSON</td>
      <td>Hotel</td>
      <td></td>
      <td></td>
      <td></td>
    </tr>
    <tr data-id="REG-2" data-app="APP-200">
      <td>APP-200</td>
      <td>Yeni</td>
      <td>02-12-2026</td>
      <td>X998877</td>
      <td>ALI</td>
      <td>YILMAZ</td>
      <td>Hotel</td>
      <td>Etibarlıdır (+12)</td>
      <td></td>
      <td></td>
    </tr>
    <tr data-app="APP-300">
      <td>APP-300</td>
      <td>Aktiv</td>
      <td></td>
      <td></td>
      <td></td>
      <td>GEORGADZE</td>
      <td></td>
      <td>15.03.2027 (+40)</td>
      <td>04-12-2026</td>
      <td></td>
    </tr>
  </tbody>
</table>
<select name="pageSize">
  <option>10</option>
  <option selected>20</option>
  <option>50</option>
  <option>100</option>
</select>
`;

export const FIXTURE_DETAIL_HTML = `
<div class="status">Status</div>
<div>İmtina edilib</div>
<div>Bildiriş: sənəd şəkli oxunmur</div>
`;

export const FIXTURE_LOGIN_HTML = `
<form action="/Security/SignIn" method="post">
  <input name="Username" />
  <input name="Password" type="password" />
</form>
`;

export function fixturePortalListClient(options?: {
  indexHtml?: string;
  detailHtml?: string;
  index?: EregListFetch;
}): EregPortalListClient & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async fetchIndex() {
      calls.push("GET /Main/Index");
      if (options?.index) return options.index;
      return { ok: true, html: options?.indexHtml ?? FIXTURE_INDEX_HTML };
    },
    async fetchDetail(appNumber: string) {
      calls.push(`GET /Main/Details?appNumber=${appNumber}`);
      return { ok: true, html: options?.detailHtml ?? FIXTURE_DETAIL_HTML };
    },
  };
}
