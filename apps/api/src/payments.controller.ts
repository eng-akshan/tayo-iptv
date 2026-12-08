import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import { RoleName } from "@prisma/client";
import { IsIn, IsString, IsUUID, Length } from "class-validator";
import { Public, Roles } from "./auth/auth.decorators";
import { PaymentProvider, PaymentsService } from "./payments.service";
class PaymentDto {
  @IsUUID() subscriptionId!: string;
  @IsIn(["EVC_PLUS", "WAAFIPAY", "EXTERNAL"]) provider!: PaymentProvider;
  @IsString() @Length(8, 128) idempotencyKey!: string;
}
@Controller("payments")
export class PaymentsController {
  constructor(private service: PaymentsService) {}
  @Roles(RoleName.OPERATOR) @Get() list() {
    return this.service.list();
  }
  @Roles(RoleName.OPERATOR) @Post() initiate(@Body() dto: PaymentDto) {
    return this.service.initiate(
      dto.subscriptionId,
      dto.provider,
      dto.idempotencyKey,
    );
  }
  @Public() @Post("webhook/:provider") webhook(
    @Param("provider") provider: PaymentProvider,
    @Req() req: any,
    @Headers("x-tayo-signature") signature = "",
  ) {
    if (!["EVC_PLUS", "WAAFIPAY", "EXTERNAL"].includes(provider))
      throw new BadRequestException("Unsupported provider");
    return this.service.webhook(
      provider,
      req.rawBody || Buffer.from(""),
      signature,
      req.body,
    );
  }
}
