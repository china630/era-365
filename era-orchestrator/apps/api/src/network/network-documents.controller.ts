import { Body, Controller, Post } from "@nestjs/common";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import {
  NetworkDocumentsService,
  type NetworkDocumentDeliverPayload,
} from "./network-documents.service";

/**
 * Finance network-document transport sends CONTROL_PLANE_SERVICE_TOKEN (same as quota / referrals).
 */
@ServiceAuth("financeControlPlane")
@Controller("internal/v1/network-documents")
export class NetworkDocumentsController {
  constructor(private readonly network: NetworkDocumentsService) {}

  @Post("deliver")
  deliver(@Body() body: NetworkDocumentDeliverPayload) {
    return this.network.deliver(body);
  }
}