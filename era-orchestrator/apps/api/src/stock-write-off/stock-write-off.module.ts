import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { StockWriteOffPolicyController } from "./stock-write-off-policy.controller";
import { StockWriteOffPolicyService } from "./stock-write-off-policy.service";

@Module({
  imports: [PrismaModule],
  controllers: [StockWriteOffPolicyController],
  providers: [StockWriteOffPolicyService],
  exports: [StockWriteOffPolicyService],
})
export class StockWriteOffModule {}