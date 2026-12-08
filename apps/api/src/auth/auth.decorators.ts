import { SetMetadata } from "@nestjs/common";
import { RoleName } from "@prisma/client";
export const IS_PUBLIC = "isPublic";
export const Public = () => SetMetadata(IS_PUBLIC, true);
export const ROLES = "roles";
export const Roles = (...roles: RoleName[]) => SetMetadata(ROLES, roles);
