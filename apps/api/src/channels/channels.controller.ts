import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import { OutputProtocol, RoleName } from "@prisma/client";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { Roles } from "../auth/auth.decorators";
import { ChannelsService } from "./channels.service";
class FailoverDto {
  @IsOptional() @IsBoolean() failoverEnabled?: boolean;
  @IsOptional() @IsInt() @Min(5) @Max(600) failoverAfterSec?: number;
  @IsOptional() @IsInt() @Min(30) @Max(3600) failoverCooldownSec?: number;
  @IsOptional() @IsBoolean() autoReturnPrimary?: boolean;
  @IsOptional() @IsInt() @Min(15) @Max(3600) primaryRecoverySec?: number;
  @IsOptional() @IsBoolean() freezeDetection?: boolean;
  @IsOptional() @IsBoolean() silenceDetection?: boolean;
}
class ChannelDto extends FailoverDto {
  @IsString() @MinLength(2) name!: string;
  @IsInt() @Min(1) @Max(99999) number!: number;
  @IsOptional() @IsUrl({ require_tld: false }) logoUrl?: string;
  @IsOptional() @IsString() epgId?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsUUID() profileId!: string;
  @IsOptional() @IsUUID() serverId?: string;
  @IsOptional() @IsEnum(OutputProtocol) outputProtocol?: OutputProtocol;
  @IsOptional() @IsString() @MinLength(7) outputUrl?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @IsUUID("4", { each: true })
  sourceIds!: string[];
}
class UpdateChannelDto extends FailoverDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsInt() @Min(1) @Max(99999) number?: number;
  @IsOptional() @IsUrl({ require_tld: false }) logoUrl?: string | null;
  @IsOptional() @IsString() epgId?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() profileId?: string;
  @IsOptional() @IsUUID() serverId?: string;
  @IsOptional() @IsEnum(OutputProtocol) outputProtocol?: OutputProtocol;
  @IsOptional() @IsString() @MinLength(7) outputUrl?: string;
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @IsUUID("4", { each: true })
  sourceIds?: string[];
}
class BulkChannelDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID("4", { each: true })
  channelIds!: string[];
}
class CategoryDto {
  @IsString() @MinLength(2) @MaxLength(40) name!: string;
}
@Controller("channels")
export class ChannelsController {
  constructor(private service: ChannelsService) {}
  @Get() list() {
    return this.service.list();
  }
  @Get("categories") categories() {
    return this.service.categories();
  }
  @Roles(RoleName.OPERATOR) @Post("categories") createCategory(
    @Body() dto: CategoryDto,
  ) {
    return this.service.createCategory(dto.name);
  }
  @Roles(RoleName.ADMIN) @Delete("categories/:id") removeCategory(
    @Param("id") id: string,
  ) {
    return this.service.removeCategory(id);
  }
  @Roles(RoleName.OPERATOR) @Post("bulk/:action") bulk(
    @Param("action") action: string,
    @Body() dto: BulkChannelDto,
    @Req() req: any,
  ) {
    return this.service.bulk(dto.channelIds, action, req.user?.sub);
  }
  @Get(":id") get(@Param("id") id: string) {
    return this.service.get(id);
  }
  @Roles(RoleName.OPERATOR) @Post() create(@Body() dto: ChannelDto) {
    return this.service.create(dto);
  }
  @Roles(RoleName.OPERATOR) @Patch(":id") update(
    @Param("id") id: string,
    @Body() dto: UpdateChannelDto,
  ) {
    return this.service.update(id, dto);
  }
  @Roles(RoleName.OPERATOR) @Post(":id/start") start(
    @Param("id") id: string,
    @Req() req: any,
  ) {
    return this.service.action(id, "start", req.user?.sub);
  }
  @Roles(RoleName.OPERATOR) @Post(":id/stop") stop(
    @Param("id") id: string,
    @Req() req: any,
  ) {
    return this.service.action(id, "stop", req.user?.sub);
  }
  @Roles(RoleName.OPERATOR) @Post(":id/restart") restart(
    @Param("id") id: string,
    @Req() req: any,
  ) {
    return this.service.action(id, "restart", req.user?.sub);
  }
  @Get(":id/metrics") metrics(@Param("id") id: string) {
    return this.service.metrics(id);
  }
  @Roles(RoleName.ADMIN) @Delete(":id") remove(@Param("id") id: string) {
    return this.service.remove(id);
  }
}
