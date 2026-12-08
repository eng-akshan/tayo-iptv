import { Body, Controller, Get, Post } from "@nestjs/common";
import { RoleName } from "@prisma/client";
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from "class-validator";
import { Roles } from "./auth/auth.decorators";
import { PrismaService } from "./core/prisma.service";
class ProfileDto {
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsBoolean() copyVideo?: boolean;
  @IsOptional() @IsBoolean() copyAudio?: boolean;
  @IsOptional() @IsString() videoCodec?: string;
  @IsOptional() @IsString() audioCodec?: string;
  @IsOptional() @IsInt() @Min(100) @Max(100000) videoBitrateKbps?: number;
  @IsOptional() @IsInt() @Min(32) @Max(1024) audioBitrateKbps?: number;
  @IsOptional() @IsInt() @Min(1) @Max(20) segmentSeconds?: number;
  @IsOptional() @IsInt() @Min(3) @Max(30) playlistSize?: number;
}
@Controller("profiles")
export class ProfilesController {
  constructor(private prisma: PrismaService) {}
  @Get() list() {
    return this.prisma.streamProfile.findMany({ orderBy: { name: "asc" } });
  }
  @Roles(RoleName.OPERATOR) @Post() create(@Body() dto: ProfileDto) {
    return this.prisma.streamProfile.create({ data: dto });
  }
}
