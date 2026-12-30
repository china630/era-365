import { Controller, Get, Param, ParseUUIDPipe } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ServiceAuth } from "../../common/auth/service-auth.decorator";
import { WorkforceEmploymentsService } from "./workforce-employments.service";

@ApiTags("internal-workforce")
@ServiceAuth("controlPlaneOrSatellite")
@Controller("internal/v1/workforce")
export class WorkforceEmploymentPickerController {
  constructor(private readonly employments: WorkforceEmploymentsService) {}

  @Get("organizations/:organizationId/picker")
  @ApiOperation({
    summary:
      "S2S: active CP employments for a satellite staff picker (display name, org unit, position; no rates)",
  })
  picker(@Param("organizationId", ParseUUIDPipe) organizationId: string) {
    return this.employments.listPicker(organizationId);
  }

  @Get("organizations/:organizationId/leadership-employments")
  @ApiOperation({
    summary:
      "S2S: active employments with position.leadership for buffet management eaters seed",
  })
  async leadership(@Param("organizationId", ParseUUIDPipe) organizationId: string) {
    const all = await this.employments.listPicker(organizationId);
    return { items: all.items.filter((i) => i.leadership) };
  }
}