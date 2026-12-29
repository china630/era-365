/** Snapshot of `traefik/dynamic/dynamic.yml` router rules — regenerate when routes change. */
export const TRAEFIK_BASE_RULES: Record<string, string> = {
  "http-to-https":
    "HostRegexp(`{host:.+}`) && !PathPrefix(`/.well-known/acme-challenge/`)",
  "site-apex": "Host(`era-365.online`)",
  "site-www": "Host(`www.era-365.online`)",
  "tablet-apps":
    "Host(`app.era-365.online`) && PathPrefix(`/tablet-apps`)",
  "orchestrator-app": "Host(`app.era-365.online`)",
  "orchestrator-platform": "Host(`platform.era-365.online`)",
  "orchestrator-api": "Host(`api.era-365.online`)",
  "finance-web": "Host(`finance-core.era-365.online`)",
  "finance-api": "Host(`finance-api.era-365.online`)",
  "data-hub": "Host(`data.era-365.online`)",
  "hotel-pms":
    "Host(`hotel-pms.era-365.online`) || HostRegexp(`^[0-9]{6}\\\\.hotel-pms\\\\.era-365\\\\.online$`)",
  "fnb-pos":
    "Host(`fnb-pos.era-365.online`) || HostRegexp(`^[0-9]{6}\\\\.fnb-pos\\\\.era-365\\\\.online$`)",
  "retail-pos":
    "Host(`retail-pos.era-365.online`) || HostRegexp(`^[0-9]{6}\\\\.retail-pos\\\\.era-365\\\\.online$`)",
  "logistics":
    "Host(`logistics.era-365.online`) || HostRegexp(`^[0-9]{6}\\\\.logistics\\\\.era-365\\\\.online$`)",
  "construction":
    "Host(`construction.era-365.online`) || HostRegexp(`^[0-9]{6}\\\\.construction\\\\.era-365\\\\.online$`)",
  "crm":
    "Host(`crm.era-365.online`) || HostRegexp(`^[0-9]{6}\\\\.crm\\\\.era-365\\\\.online$`)",
  "auto-service":
    "Host(`auto-service.era-365.online`) || HostRegexp(`^[0-9]{6}\\\\.auto-service\\\\.era-365\\\\.online$`)",
  "wholesale":
    "Host(`wholesale.era-365.online`) || HostRegexp(`^[0-9]{6}\\\\.wholesale\\\\.era-365\\\\.online$`)",
  clinic:
    "Host(`clinic.era-365.online`) || HostRegexp(`^[0-9]{6}\\\\.clinic\\\\.era-365\\\\.online$`)",
  bank:
    "Host(`bank.era-365.online`) || HostRegexp(`^[0-9]{6}\\\\.bank\\\\.era-365\\\\.online$`)",
  dbo:
    "Host(`dbo.era-365.online`) || HostRegexp(`^[0-9]{6}\\\\.dbo\\\\.era-365\\\\.online$`)",
};