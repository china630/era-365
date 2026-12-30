import { Body, Controller, Post } from "@nestjs/common";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import { SatelliteEventsService } from "./satellite-events.service";

@ServiceAuth("satelliteEventOnly")
@Controller("api/v1/satellite-events")
export class SatelliteEventsController {
  constructor(private readonly events: SatelliteEventsService) {}

  @Post()
  ingest(@Body() body: unknown) {
    return this.events.enqueue(body);
  }
}