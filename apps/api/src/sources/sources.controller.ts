import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { RoleName, SourceProtocol } from "@prisma/client";
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
} from "class-validator";
import { Roles } from "../auth/auth.decorators";
import { SourcesService } from "./sources.service";
class SourceDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() @MinLength(6) url!: string;
  @IsEnum(SourceProtocol) protocol!: SourceProtocol;
  @IsOptional() @IsString() networkInterface?: string;
  @IsOptional() @IsInt() @Min(1000) @Max(120000) connectionTimeoutMs?: number;
  @IsOptional() @IsInt() @Min(1000) @Max(300000) retryIntervalMs?: number;
  @IsOptional() @IsBoolean() enabled?: boolean;
}
class UpdateSourceDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() url?: string;
  @IsOptional() @IsEnum(SourceProtocol) protocol?: SourceProtocol;
  @IsOptional() @IsString() networkInterface?: string;
  @IsOptional() @IsInt() @Min(1000) @Max(120000) connectionTimeoutMs?: number;
  @IsOptional() @IsInt() @Min(1000) @Max(300000) retryIntervalMs?: number;
  @IsOptional() @IsBoolean() enabled?: boolean;
}
@Controller("sources")
export class SourcesController {
  constructor(private service: SourcesService) {}
  @Get() list() {
    return this.service.list();
  }
  @Roles(RoleName.OPERATOR) @Post() create(@Body() dto: SourceDto) {
    return this.service.create(dto);
  }
  @Roles(RoleName.OPERATOR) @Patch(":id") update(
    @Param("id") id: string,
    @Body() dto: UpdateSourceDto,
  ) {
    return this.service.update(id, dto);
  }
  @Roles(RoleName.ADMIN) @Delete(":id") remove(@Param("id") id: string) {
    return this.service.remove(id);
  }
}
