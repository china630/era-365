import fs from "fs";
import path from "path";

const panelPath = path.join(__dirname, "../src/components/TablesAdminPanel.tsx");
const modalFooterPath = path.join(
  __dirname,
  "../../packages/satellite-kit/src/ui/modal-shell.tsx",
);

describe("TablesAdminPanel save disabled while request in flight", () => {
  it("wires saving state into create/edit and bulk modal footers", () => {
    const panel = fs.readFileSync(panelPath, "utf8");
    const busyProps = panel.match(/busy=\{saving\}/g) ?? [];
    expect(busyProps.length).toBeGreaterThanOrEqual(2);
    expect(panel).toMatch(/setSaving\(true\)/);
    expect(panel).toMatch(/finally\s*\{[^}]*setSaving\(false\)/s);
  });

  it("ModalFooter disables submit while busy", () => {
    const footer = fs.readFileSync(modalFooterPath, "utf8");
    expect(footer).toMatch(/disabled=\{!!busy \|\| !!submitDisabled\}/);
  });
});