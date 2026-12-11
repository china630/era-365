import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { SupportService } from "./support.service";

/** Hourly support synthesis in Asia/Baku. Does not deploy. */
@Injectable()
export class SupportHourlyCron {
  private readonly log = new Logger(SupportHourlyCron.name);

  constructor(private readonly support: SupportService) {}

  @Cron("0 * * * *", { timeZone: "Asia/Baku" })
  async run(): Promise<void> {
    try {
      await this.support.generateHourlyReport();
    } catch (err) {
      this.log.error(err instanceof Error ? err.message : "hourly support report failed");
    }
  }
}
