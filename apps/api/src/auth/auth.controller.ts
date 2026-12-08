import { Body, Controller, Post, Req } from "@nestjs/common";
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from "class-validator";
import { Public } from "./auth.decorators";
import { AuthService } from "./auth.service";
import { Throttle } from "@nestjs/throttler";
class LoginDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(8) password!: string;
  @IsOptional() @Matches(/^\d{6}$/) mfaCode?: string;
}
class RefreshDto {
  @IsString() @MinLength(32) refreshToken!: string;
}
class ChangePasswordDto {
  @IsString() @MinLength(8) currentPassword!: string;
  @IsString() @MinLength(14) newPassword!: string;
}
class MfaSetupDto {
  @IsString() @MinLength(8) currentPassword!: string;
}
class MfaCodeDto {
  @Matches(/^\d{6}$/) code!: string;
}
class MfaDisableDto extends MfaCodeDto {
  @IsString() @MinLength(8) currentPassword!: string;
}

@Controller("auth")
export class AuthController {
  constructor(private auth: AuthService) {}
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post("login")
  login(@Req() req: any, @Body() dto: LoginDto) {
    return this.auth.login(dto.email, dto.password, dto.mfaCode, req.ip);
  }
  @Public() @Post("refresh") refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }
  @Public() @Post("logout") async logout(@Body() dto: RefreshDto) {
    await this.auth.logout(dto.refreshToken);
    return { ok: true };
  }
  @Post("change-password") changePassword(
    @Req() req: any,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.auth.changePassword(
      req.user.sub,
      dto.currentPassword,
      dto.newPassword,
    );
  }
  @Post("mfa/setup") setupMfa(@Req() req: any, @Body() dto: MfaSetupDto) {
    return this.auth.beginMfa(req.user.sub, dto.currentPassword);
  }
  @Post("mfa/confirm") confirmMfa(@Req() req: any, @Body() dto: MfaCodeDto) {
    return this.auth.confirmMfa(req.user.sub, dto.code);
  }
  @Post("mfa/disable") disableMfa(@Req() req: any, @Body() dto: MfaDisableDto) {
    return this.auth.disableMfa(req.user.sub, dto.currentPassword, dto.code);
  }
}
