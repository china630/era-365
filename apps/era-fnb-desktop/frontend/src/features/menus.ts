import type { TopMenuDef } from "@era/desktop-shell/shell/menuConfig";

export function menusFor(phase: string): TopMenuDef[] {
  const login = phase !== "ready";
  const fileItems = login
    ? [{ id: "file.quit", key: "shell.file.quit" }]
    : [
        { id: "file.endShift", key: "shell.file.endShift" },
        { id: "_sep_quit", key: "shell.file", separator: true },
        { id: "file.quit", key: "shell.file.quit" },
      ];
  const menus: TopMenuDef[] = [
    { id: "file", titleKey: "shell.file", accessKey: "f", items: fileItems },
    {
      id: "view",
      titleKey: "shell.view",
      accessKey: "g",
      items: [
        { id: "view.lang.az", key: "shell.lang.az" },
        { id: "view.lang.ru", key: "shell.lang.ru" },
        { id: "view.lang.en", key: "shell.lang.en" },
      ],
    },
  ];
  if (!login) {
    menus.push(
      {
        id: "settings",
        titleKey: "shell.settings",
        accessKey: "p",
        items: [
          { id: "settings.program", key: "shell.settings.program" },
          { id: "settings.connection", key: "shell.settings.connection" },
          { id: "settings.printers", key: "shell.settings.printers" },
        ],
      },
      {
        id: "devices",
        titleKey: "shell.devices",
        accessKey: "c",
        items: [
          { id: "devices.printers", key: "shell.devices.printers" },
          { id: "devices.queue", key: "shell.devices.queue" },
          { id: "devices.journal", key: "shell.devices.journal" },
          { id: "devices.outbox", key: "shell.devices.outbox" },
        ],
      },
    );
  }
  menus.push({
    id: "help",
    titleKey: "shell.help",
    accessKey: "h",
    items: login
      ? [{ id: "help.about", key: "shell.help.about" }]
      : [
          { id: "help.about", key: "shell.help.about" },
          { id: "help.checkUpdate", key: "shell.help.checkUpdate" },
          { id: "help.applyUpdate", key: "shell.help.applyUpdate" },
        ],
  });
  return menus;
}
