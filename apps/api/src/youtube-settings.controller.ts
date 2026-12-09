import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Post,
} from "@nestjs/common";
import { RoleName } from "@prisma/client";
import { IsString, MaxLength } from "class-validator";
import { Roles } from "./auth/auth.decorators";
import { YouTubeSettingsService } from "./youtube-settings.service";

class YouTubeCookiesDto {
  @IsString()
  @MaxLength(500_000)
  contents!: string;
}

@Controller("system/youtube-cookies")
@Roles(RoleName.ADMIN)
export class YouTubeSettingsController {
  constructor(private readonly service: YouTubeSettingsService) {}

  @Get()
  status() {
    return this.service.status();
  }

  @Post()
  configure(@Body() dto: YouTubeCookiesDto) {
    if (!dto.contents.trim()) throw new BadRequestException("Cookies file is empty");
    return this.service.configure(dto.contents);
  }

  @Delete()
  remove() {
    return this.service.remove();
  }
}
