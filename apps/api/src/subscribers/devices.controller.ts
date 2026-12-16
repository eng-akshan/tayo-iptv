import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { RoleName } from "@prisma/client";
import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { Public, Roles } from "../auth/auth.decorators";
import { PlaybackAuthService } from "./playback-auth.service";
import { Throttle } from "@nestjs/throttler";

class ActivationRequest {
  @IsString() @MinLength(2) name!: string;
  @IsIn(["ANDROID_TV", "ANDROID", "IOS", "SMART_TV", "WEB", "STB"])
  type!: string;
}
class CodeDto {
  @IsString()
  @Matches(/^\d{8}$/, { message: "code must contain exactly 8 digits" })
  code!: string;
}
class DeviceTokenDto {
  @IsString() @MinLength(32) deviceToken!: string;
}
class CustomerLoginDto {
  @IsString() username!: string;
  @IsString() @MinLength(8) password!: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) deviceName?: string;
  @IsOptional()
  @IsIn(["ANDROID_TV", "ANDROID", "IOS", "SMART_TV", "WEB", "STB"])
  deviceType?: string;
}
@Controller()
export class DevicesController {
  constructor(private auth: PlaybackAuthService) {}
  @Roles(RoleName.OPERATOR) @Get("customers/:id/devices") devices(
    @Param("id") id: string,
  ) {
    return this.auth.devices(id);
  }
  @Roles(RoleName.OPERATOR)
  @Post("customers/:id/devices/activation")
  activation(@Param("id") id: string, @Body() dto: ActivationRequest) {
    return this.auth.createActivation(id, dto.name, dto.type);
  }
  @Roles(RoleName.OPERATOR) @Post("devices/:id/revoke") revoke(
    @Param("id") id: string,
  ) {
    return this.auth.revokeDevice(id);
  }
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("device/activate")
  activate(@Body() dto: CodeDto) {
    return this.auth.activateDevice(dto.code);
  }
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post("customer-auth/device")
  deviceLogin(@Body() dto: DeviceTokenDto) {
    return this.auth.deviceLogin(dto.deviceToken);
  }
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post("customer-auth/device/logout")
  deviceLogout(@Body() dto: DeviceTokenDto) {
    return this.auth.forgetDevice(dto.deviceToken);
  }
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post("customer-auth/login")
  customerLogin(@Body() dto: CustomerLoginDto) {
    return this.auth.customerLogin(
      dto.username,
      dto.password,
      dto.deviceName || "TAYO Player",
      dto.deviceType || "WEB",
    );
  }
}
