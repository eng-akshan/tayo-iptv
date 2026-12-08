import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { RoleName } from "@prisma/client";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  MinLength,
} from "class-validator";
import { Roles } from "../auth/auth.decorators";
import { PlaybackAuthService } from "./playback-auth.service";
import { SubscribersService } from "./subscribers.service";

class CreateCustomerDto {
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsEmail() email?: string;
  @IsString() @Length(3, 64) username!: string;
  @IsString() @MinLength(14) password!: string;
}
class StateDto {
  @IsBoolean() enabled!: boolean;
}
class PasswordDto {
  @IsString() @MinLength(14) password!: string;
}
class PackageDto {
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() description?: string;
  @IsInt() @Min(1) @Max(3650) durationDays!: number;
  @IsInt() @Min(1) @Max(20) maxConnections!: number;
  @IsInt() @Min(1) @Max(20) deviceLimit!: number;
  @IsNumber() @Min(0) price!: number;
  @IsString() @Length(3, 3) currency!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @IsUUID("4", { each: true })
  channelIds!: string[];
}
class SubscriptionDto {
  @IsUUID() customerId!: string;
  @IsUUID() packageId!: string;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() expiresAt?: string;
}
class RenewDto {
  @IsOptional() @IsInt() @Min(1) @Max(3650) days?: number;
}

@Controller()
export class SubscribersController {
  constructor(
    private service: SubscribersService,
    private playback: PlaybackAuthService,
  ) {}
  @Get("customers") customers() {
    return this.service.customers();
  }
  @Roles(RoleName.OPERATOR) @Post("customers") createCustomer(
    @Body() dto: CreateCustomerDto,
  ) {
    return this.service.createCustomer(dto);
  }
  @Roles(RoleName.OPERATOR) @Patch("customers/:id/state") state(
    @Param("id") id: string,
    @Body() dto: StateDto,
  ) {
    return this.service.setCustomerState(id, dto.enabled);
  }
  @Roles(RoleName.OPERATOR) @Patch("customers/:id/password") password(
    @Param("id") id: string,
    @Body() dto: PasswordDto,
  ) {
    return this.service.resetPassword(id, dto.password);
  }
  @Roles(RoleName.OPERATOR) @Post("customers/:id/playback-access") playbackAccess(
    @Param("id") id: string,
  ) {
    return this.playback.issueForOperator(id);
  }
  @Get("packages") packages() {
    return this.service.packages();
  }
  @Roles(RoleName.OPERATOR) @Post("packages") createPackage(
    @Body() dto: PackageDto,
  ) {
    return this.service.createPackage(dto);
  }
  @Roles(RoleName.OPERATOR) @Patch("packages/:id") updatePackage(
    @Param("id") id: string,
    @Body() dto: PackageDto,
  ) {
    return this.service.updatePackage(id, dto);
  }
  @Get("subscriptions") subscriptions() {
    return this.service.subscriptions();
  }
  @Roles(RoleName.OPERATOR) @Post("subscriptions") createSubscription(
    @Body() dto: SubscriptionDto,
  ) {
    return this.service.createSubscription(
      dto.customerId,
      dto.packageId,
      dto.startsAt ? new Date(dto.startsAt) : undefined,
      dto.expiresAt ? new Date(dto.expiresAt) : undefined,
    );
  }
  @Roles(RoleName.OPERATOR) @Post("subscriptions/:id/renew") renew(
    @Param("id") id: string,
    @Body() dto: RenewDto,
  ) {
    return this.service.renewSubscription(id, dto.days);
  }
  @Roles(RoleName.OPERATOR) @Post("subscriptions/:id/suspend") suspend(
    @Param("id") id: string,
  ) {
    return this.service.suspendSubscription(id);
  }
}
