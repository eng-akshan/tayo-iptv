import { RoleName } from "@prisma/client";
export interface JwtUser {
  sub: string;
  email: string;
  roles: RoleName[];
  type: "access";
}
